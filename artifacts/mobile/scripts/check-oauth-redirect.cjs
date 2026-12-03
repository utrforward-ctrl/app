// Run the installed Expo URL builders with controlled native constants. These
// builders cannot run in plain Node without React Native platform bindings.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");
const appRequire = Module.createRequire(path.resolve(__dirname, "../package.json"));

function sourcePath(packageName, file) {
  return path.join(path.dirname(appRequire.resolve(`${packageName}/package.json`)), "src", file);
}

function loadSource(file, overrides) {
  const compiled = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
  }).outputText;
  const mod = new Module(file, module);
  mod.filename = file;
  mod.paths = Module._nodeModulePaths(path.dirname(file));
  const originalRequire = mod.require.bind(mod);
  mod.require = name => Object.hasOwn(overrides, name) ? overrides[name] : originalRequire(name);
  mod._compile(compiled, file);
  return mod.exports;
}

global.__DEV__ = true;
const ExecutionEnvironment = { StoreClient: "storeClient", Standalone: "standalone", Bare: "bare" };
const constants = {
  executionEnvironment: ExecutionEnvironment.StoreClient,
  expoConfig: { scheme: "mobile", hostUri: "test.expo.example:443" },
  expoGoConfig: { developer: true },
  linkingUri: "exp://test.expo.example:443",
};
const constantsModule = { __esModule: true, default: constants, ExecutionEnvironment };
const Platform = { OS: "android", select: choices => choices.android ?? choices.default };
const schemes = loadSource(sourcePath("expo-linking", "Schemes.ts"), {
  "expo-constants": constantsModule,
  "expo-modules-core": { Platform },
});
const linking = loadSource(sourcePath("expo-linking", "createURL.ts"), {
  "expo-constants": constantsModule,
  "./Schemes": schemes,
  "./validateURL": loadSource(sourcePath("expo-linking", "validateURL.ts"), {}),
});
const authSession = loadSource(sourcePath("expo-auth-session", "AuthSession.ts"), {
  "expo-constants": constantsModule,
  "expo-modules-core": { Platform },
  "expo-linking": {
    createURL: (...args) => Platform.OS === "web" ? "https://web.example/sign-in" : linking.createURL(...args),
  },
  "expo-web-browser": {},
  "./AuthRequest": {},
  "./Discovery": {},
  "./SessionUrlProvider": { __esModule: true, default: {} },
});
const nativeModules = { SourceCode: { getConstants: () => ({ scriptURL: "https://test.expo.example/entry.bundle" }) } };
const { makeOAuthRedirectUri } = loadSource(path.resolve(__dirname, "../utils/oauthRedirect.ts"), {
  "expo-auth-session": authSession,
  "expo-constants": constantsModule,
  "react-native": { NativeModules: nativeModules, Platform },
});

// Reproduce the old failure using real Expo source, then verify the fix.
assert.equal(authSession.makeRedirectUri({ scheme: "mobile" }), "exp://test.expo.example:443");
assert.equal(makeOAuthRedirectUri(), "exps://test.expo.example:443");

Platform.OS = "ios";
Platform.select = choices => choices.ios ?? choices.default;
assert.equal(makeOAuthRedirectUri(), "exps://test.expo.example:443");

// Legacy SourceCode bindings and a secure linking URI also preserve HTTPS.
nativeModules.SourceCode = { scriptURL: "https://test.expo.example/entry.bundle" };
assert.equal(makeOAuthRedirectUri(), "exps://test.expo.example:443");
nativeModules.SourceCode = {};
constants.linkingUri = "exps://test.expo.example:443";
assert.equal(makeOAuthRedirectUri(), "exps://test.expo.example:443");

// Local HTTP development, standalone custom scheme, and web are unchanged.
constants.linkingUri = "exp://192.168.1.10:8081";
constants.expoConfig.hostUri = "192.168.1.10:8081";
nativeModules.SourceCode = { scriptURL: "http://192.168.1.10:8081/entry.bundle" };
assert.equal(makeOAuthRedirectUri(), "exp://192.168.1.10:8081");
constants.executionEnvironment = ExecutionEnvironment.Standalone;
assert.equal(makeOAuthRedirectUri(), "mobile://");
Platform.OS = "web";
assert.equal(makeOAuthRedirectUri(), "https://web.example/sign-in");

for (const screen of ["sign-in", "sign-up"]) {
  const code = fs.readFileSync(path.resolve(__dirname, `../app/(auth)/${screen}.tsx`), "utf8");
  assert.match(code, /redirectUrl:\s*makeOAuthRedirectUri\(\)/);
}
console.log("OAuth redirect: real Expo builders reproduce exp:// on HTTPS; exps:// fix passes for Android and iOS, HTTP/native/web behavior preserved.");