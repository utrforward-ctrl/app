import { NativeModules, Platform } from "react-native";

type StartupPhase =
  | "entry"
  | "layout-mounted"
  | "fonts-ready"
  | "font-timeout"
  | "splash-hidden"
  | "splash-error"
  | "auth-ready"
  | "auth-timeout"
  | "oauth-start"
  | "oauth-callback"
  | "oauth-session-ready"
  | "oauth-incomplete"
  | "oauth-error"
  | "uncaught-error";

// Development-only stages, without account data, keys, or error payloads.
export function reportStartup(phase: StartupPhase): void {
  if (!__DEV__ || Platform.OS === "web") return;
  const source = NativeModules.SourceCode;
  const scriptURL = source?.getConstants?.().scriptURL ?? source?.scriptURL;
  if (!scriptURL || !/^https?:\/\//.test(scriptURL)) return;
  const origin = new URL(scriptURL).origin;
  void fetch(`${origin}/__mobile_startup`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ phase, platform: Platform.OS }),
  }).catch(() => {
    // Diagnostics must never block the application or replace its error handler.
  });
}

export function installStartupDiagnostics(): void {
  reportStartup("entry");
  if (!__DEV__ || Platform.OS === "web") return;
  const errorUtils = (globalThis as unknown as {
    ErrorUtils?: {
      getGlobalHandler(): (error: Error, isFatal?: boolean) => void;
      setGlobalHandler(handler: (error: Error, isFatal?: boolean) => void): void;
    };
  }).ErrorUtils;
  if (!errorUtils) return;
  const original = errorUtils.getGlobalHandler();
  errorUtils.setGlobalHandler((error, isFatal) => {
    reportStartup("uncaught-error");
    try {
      // Errors before RootLayout mounts must not remain behind its held splash.
      require("expo-splash-screen").hide();
    } catch {
      // Preserve the original error even if the splash module also fails.
    }
    original(error, isFatal);
  });
}