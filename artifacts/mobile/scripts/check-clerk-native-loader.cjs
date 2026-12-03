// Reproduce Metro's native-only loader substitution against the real installed
// Clerk React package. Web imports do not use this adapter and miss this failure.
const assert = require("node:assert/strict");
const Module = require("node:module");
const path = require("node:path");

const appRequire = Module.createRequire(path.resolve(__dirname, "../package.json"));
const clerkRequire = Module.createRequire(appRequire.resolve("@clerk/expo"));
const adapter = require("../stubs/loadClerkJsScript.js");

for (const [canonical, legacy] of [
  ["loadClerkJSScript", "loadClerkJsScript"],
  ["loadClerkUIScript", "loadClerkUiScript"],
  ["setClerkJSLoadingErrorPackageName", "setClerkJsLoadingErrorPackageName"],
  ["buildClerkJSScriptAttributes", "buildClerkJsScriptAttributes"],
]) {
  assert.equal(typeof adapter[canonical], "function", `${canonical} must exist`);
  assert.equal(adapter[canonical], adapter[legacy], `${canonical} must preserve native behavior`);
}

const originalLoad = Module._load;
try {
  Module._load = function (name, parent, isMain) {
    if (name === "@clerk/shared/loadClerkJsScript") return adapter;
    return originalLoad.apply(this, arguments);
  };
  assert.doesNotThrow(() => clerkRequire("@clerk/react"));
  console.log("Clerk native loader: real Clerk React import passes with the native adapter.");
} finally {
  Module._load = originalLoad;
}