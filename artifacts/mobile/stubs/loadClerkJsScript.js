// Stub for @clerk/shared/loadClerkJsScript used in native (React Native) builds.
// In native, the Clerk headless instance is used directly (no browser UI bundle needed).
// We must also set global.__unstable_ClerkUiCtor to prevent @clerk/react from throwing
// "Failed to download latest Clerk UI" inside loadClerkUiEntryChunk().
const loadClerkUiScript = async () => {
  if (typeof global !== 'undefined' && !global.__unstable_ClerkUiCtor) {
    // Provide a no-op UI constructor so the headless Clerk can proceed to .load()
    global.__unstable_ClerkUiCtor = function ClerkUiNoop() {};
  }
};

const loadClerkJsScript = async () => {};
const setClerkJsLoadingErrorPackageName = () => {};
const buildClerkJsScriptAttributes = () => ({});

module.exports = {
  loadClerkJsScript,
  loadClerkUiScript,
  setClerkJsLoadingErrorPackageName,
  buildClerkJsScriptAttributes,
  // Clerk 3 / Clerk React 6 use JS/UI capitalization. Preserve the legacy
  // names as well: this adapter disables browser scripts, not authentication.
  loadClerkJSScript: loadClerkJsScript,
  loadClerkUIScript: loadClerkUiScript,
  setClerkJSLoadingErrorPackageName: setClerkJsLoadingErrorPackageName,
  buildClerkJSScriptAttributes: buildClerkJsScriptAttributes,
};
