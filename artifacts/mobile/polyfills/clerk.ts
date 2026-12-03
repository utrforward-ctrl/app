// Polyfills for @clerk/clerk-js/headless in React Native / Hermes.
// Import this file at the very top of _layout.tsx (before all other imports).

// React Native 0.86 no longer declares the legacy `global` alias in its types.
const global = globalThis;

// ── localStorage ──────────────────────────────────────────────────────────────
// Clerk uses localStorage to persist the client JWT between app launches.
// In-memory implementation is fine; the real session is kept in expo-secure-store
// via ClerkProvider's tokenCache prop.
if (typeof global.localStorage === "undefined") {
  const _store: Record<string, string> = {};
  (global as unknown as Record<string, unknown>).localStorage = {
    getItem: (key: string) => (_store[key] !== undefined ? _store[key] : null),
    setItem: (key: string, value: string) => {
      _store[key] = String(value);
    },
    removeItem: (key: string) => {
      delete _store[key];
    },
    clear: () => {
      Object.keys(_store).forEach((k) => delete _store[k]);
    },
    key: (i: number) => Object.keys(_store)[i] ?? null,
    get length() {
      return Object.keys(_store).length;
    },
  };
}

// ── document ──────────────────────────────────────────────────────────────────
// Clerk uses document.cookie to store __client JWT.
// We implement a simple in-memory cookie jar.
if (typeof global.document === "undefined") {
  const _cookies: Record<string, string> = {};
  (global as unknown as Record<string, unknown>).document = {
    get cookie() {
      return Object.entries(_cookies)
        .map(([k, v]) => `${k}=${v}`)
        .join("; ");
    },
    set cookie(val: string) {
      const parts = val.split(";");
      const kv = parts[0].trim();
      const eqIdx = kv.indexOf("=");
      if (eqIdx === -1) return;
      const key = kv.substring(0, eqIdx).trim();
      const value = kv.substring(eqIdx + 1).trim();
      const expiresPart = parts.find((p) =>
        p.trim().toLowerCase().startsWith("expires=")
      );
      if (expiresPart) {
        const expDate = new Date(expiresPart.split("=")[1]);
        if (expDate < new Date()) {
          delete _cookies[key];
          return;
        }
      }
      if (value === "" || value === "deleted") {
        delete _cookies[key];
      } else {
        _cookies[key] = value;
      }
    },
    // Clerk calls these during setActive / navigation
    hasFocus: () => true,
    addEventListener: () => {},
    removeEventListener: () => {},
    dispatchEvent: () => true,
    createElement: () => ({ style: {}, setAttribute: () => {} }),
    querySelector: () => null,
    querySelectorAll: () => [],
    getElementById: () => null,
    body: { appendChild: () => {}, removeChild: () => {}, style: {} },
    head: { appendChild: () => {}, removeChild: () => {}, style: {} },
    title: "",
    location: { href: "https://mobile.app/", origin: "https://mobile.app", pathname: "/" },
  };
}

// ── window ────────────────────────────────────────────────────────────────────
// Some Clerk code checks typeof window. Expose global as window if missing.
if (typeof global.window === "undefined") {
  (global as unknown as Record<string, unknown>).window = global;
}

// ── location ──────────────────────────────────────────────────────────────────
// Clerk sets location.href after sign-out for redirect. Use defineProperty so
// the setter is a no-op instead of throwing NotSupportedError.
if (typeof (global as unknown as Record<string, unknown>).location === "undefined") {
  const _locObj: Record<string, unknown> = {
    origin: "https://mobile.app",
    hostname: "mobile.app",
    protocol: "https:",
    search: "",
    pathname: "/",
    hash: "",
    assign: () => {},
    replace: () => {},
    reload: () => {},
  };
  Object.defineProperty(_locObj, "href", {
    get: () => "https://mobile.app/",
    set: () => { /* no-op: Clerk redirect, ignore on native */ },
    configurable: true,
    enumerable: true,
  });
  Object.defineProperty(global, "location", {
    get: () => _locObj,
    set: () => { /* ignore */ },
    configurable: true,
  });
}

// ── CustomEvent ───────────────────────────────────────────────────────────────
// Clerk dispatches CustomEvent during signOut / navigation. Hermes doesn't have it.
if (typeof (global as unknown as Record<string, unknown>).CustomEvent === "undefined") {
  (global as unknown as Record<string, unknown>).CustomEvent = class CustomEvent {
    type: string;
    detail: unknown;
    constructor(type: string, options?: { detail?: unknown }) {
      this.type = type;
      this.detail = options?.detail ?? null;
    }
  };
}

// ── EventTarget / dispatchEvent ───────────────────────────────────────────────
// Clerk may call window.dispatchEvent(new CustomEvent(...)). Stub it out.
if (typeof (global as unknown as Record<string, unknown>).dispatchEvent === "undefined") {
  (global as unknown as Record<string, unknown>).dispatchEvent = () => true;
}
if (typeof (global as unknown as Record<string, unknown>).addEventListener === "undefined") {
  (global as unknown as Record<string, unknown>).addEventListener = () => {};
}
if (typeof (global as unknown as Record<string, unknown>).removeEventListener === "undefined") {
  (global as unknown as Record<string, unknown>).removeEventListener = () => {};
}

// ── window.location ───────────────────────────────────────────────────────────
// Clerk may read window.location for URL building; safe no-op stubs suffice.
if (
  typeof global.window !== "undefined" &&
  !(global as unknown as Record<string, unknown>).window &&
  typeof (global as unknown as { location?: unknown }).location === "undefined"
) {
  (global as unknown as Record<string, unknown>).location = {
    href: "https://mobile.app/",
    origin: "https://mobile.app",
    hostname: "mobile.app",
    protocol: "https:",
    search: "",
    pathname: "/",
    hash: "",
    assign: () => {},
    replace: () => {},
    reload: () => {},
  };
}
