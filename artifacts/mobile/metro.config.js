const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);

const originalEnhanceMiddleware = config.server.enhanceMiddleware;
config.server.enhanceMiddleware = (middleware, metroServer) => {
  const nextMiddleware = originalEnhanceMiddleware
    ? originalEnhanceMiddleware(middleware, metroServer)
    : middleware;
  return (req, res, next) => {
    if (req.method === "POST" && req.url === "/__mobile_startup") {
      let body = "";
      req.on("data", (chunk) => {
        body += chunk;
        if (body.length > 256) req.destroy();
      });
      req.on("end", () => {
        try {
          const { phase, platform } = JSON.parse(body);
          const phases = [
            "entry", "layout-mounted", "fonts-ready", "font-timeout",
            "splash-hidden", "splash-error", "auth-ready", "auth-timeout",
            "uncaught-error",
            "oauth-start", "oauth-callback", "oauth-session-ready",
            "oauth-incomplete", "oauth-error",
          ];
          if (!phases.includes(phase) || !["android", "ios"].includes(platform)) {
            res.writeHead(400).end();
            return;
          }
          console.log(`[mobile startup] ${platform}: ${phase}`);
          res.writeHead(204).end();
        } catch {
          res.writeHead(400).end();
        }
      });
      return;
    }
    if (req.headers["expo-platform"] === "android" && req.url === "/") {
      console.log("[mobile startup] Android requested the project manifest");
    }
    return nextMiddleware(req, res, next);
  };
};

config.resolver = {
  ...config.resolver,
  resolveRequest: (context, moduleName, platform) => {
    if (platform === "web") {
      return context.resolveRequest(context, moduleName, platform);
    }
    // Stub: prevent @clerk/shared/loadClerkJsScript from loading browser script
    if (moduleName === "@clerk/shared/loadClerkJsScript") {
      return {
        filePath: path.resolve(__dirname, "stubs/loadClerkJsScript.js"),
        type: "sourceFile",
      };
    }
    const resolved = context.resolveRequest(context, moduleName, platform);
    // Clerk's Android-specific specs require custom native modules, unavailable
    // in Expo Go. Its generic specs use optional modules and preserve the normal
    // JavaScript auth flow when the native integration is absent.
    if (
      platform === "android" &&
      resolved.type === "sourceFile" &&
      /[/\\]@clerk[/\\]expo[/\\]dist[/\\]specs[/\\]NativeClerk(?:Module|GoogleSignIn)\.android\.js$/.test(resolved.filePath)
    ) {
      return { ...resolved, filePath: resolved.filePath.replace(/\.android\.js$/, ".js") };
    }
    return resolved;
  },
};

module.exports = config;
