// Run the read-only export helper with synthetic storage; never use real data.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const path = require("node:path");
const ts = require("typescript");
const filename = path.resolve(__dirname, "../utils/deviceRecovery.ts");
const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mod = new Module(filename, module);
mod._compile(compiled, filename);
const { collectDeviceRecovery } = mod.exports;

(async () => {
  const legacy = JSON.stringify([{ id: "synthetic-card", front: "old", reviewAt: 123, arbitraryField: "preserve-me" }]);
  const raw = new Map([
    ["@cards_v1", legacy],
    ["@reviewed_days_v1", '["2026-10-06"]'],
    ["@deleted_ids_v1", '["old-deleted"]'],
    ["@review_events_v1", '[{"id":"old-event"}]'],
    ["@cards_v1:test-a", '[{"id":"synthetic-card","front":"current"}]'],
    ["@cards_v1:test-b", '[{"id":"b-only"}]'],
    ["clerk-token", "must-not-export"],
  ]);
  const before = JSON.stringify([...raw]);
  const storage = { multiGet: async keys => keys.map(key => [key, raw.get(key) ?? null]) };
  const packet = await collectDeviceRecovery(storage, "test-a");
  assert.equal(packet.legacy.cards[0].front, "old");
  assert.equal(packet.currentDevice.cards[0].front, "current");
  assert.deepEqual(packet.legacy.deletedIds, ["old-deleted"]);
  assert.deepEqual(packet.legacy.reviewEvents, [{ id: "old-event" }]);
  assert.equal(packet.legacy.cards[0].arbitraryField, "preserve-me");
  assert.equal(packet.raw["@cards_v1"], legacy);
  assert.equal(packet.legacyOwnerConfirmed, false);
  assert.ok(!JSON.stringify(packet).includes("must-not-export"));
  assert.ok(!JSON.stringify(packet).includes("b-only"));
  assert.equal(JSON.stringify([...raw]), before, "export must never modify device storage");
  await assert.rejects(collectDeviceRecovery(storage, ""), /войдите/);
  raw.set("@cards_legacy_owner_v1", "test-b");
  await assert.rejects(collectDeviceRecovery(storage, "test-a"), /другому аккаунту/);
  raw.delete("@cards_legacy_owner_v1");
  raw.set("@cards_v1", "{broken");
  await assert.rejects(collectDeviceRecovery(storage, "test-a"), /не изменены/);
  assert.equal(raw.get("@cards_v1"), "{broken", "corrupt source must not be discarded");
  raw.delete("@cards_v1");
  await assert.rejects(collectDeviceRecovery(storage, "test-a"), /не найдена/);
  console.log("Device recovery: read-only snapshots, full fields, queue, deletion markers, account isolation, missing/corrupt source passed");
})().catch(error => { console.error(error); process.exitCode = 1; });
