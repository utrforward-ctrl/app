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

// ВРЕМЕННАЯ диагностика (19.12): релизные сборки тоже сообщают фазы запуска на
// сервер, чтобы найти причину белого экрана при свежей установке.
// Убрать после починки входа.
function reportToServer(phase: StartupPhase, detail?: string): void {
  if (Platform.OS === "web") return;
  const body = JSON.stringify({
    phase,
    platform: Platform.OS,
    detail: String(detail || "").slice(0, 180),
  });
  void fetch("https://linghammer.com/api/mobile-debug", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  }).catch(() => {});
  void fetch("https://linghammer.com/api/__probe-report", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body,
  }).catch(() => {});
}

// Metro-этапы только для разработки; релизные отчёты идут на сервер выше.
export function reportStartup(phase: StartupPhase, detail?: string): void {
  reportToServer(phase, detail);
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
  if (Platform.OS === "web") return;
  const errorUtils = (globalThis as unknown as {
    ErrorUtils?: {
      getGlobalHandler(): (error: Error, isFatal?: boolean) => void;
      setGlobalHandler(handler: (error: Error, isFatal?: boolean) => void): void;
    };
  }).ErrorUtils;
  if (!errorUtils) return;
  const original = errorUtils.getGlobalHandler();
  errorUtils.setGlobalHandler((error, isFatal) => {
    reportStartup("uncaught-error", String((error && error.message) || error).slice(0, 180));
    try {
      // Errors before RootLayout mounts must not remain behind its held splash.
      require("expo-splash-screen").hide();
    } catch {
      // Preserve the original error even if the splash module also fails.
    }
    original(error, isFatal);
  });
}
