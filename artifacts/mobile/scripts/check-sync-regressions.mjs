import { test } from "node:test";
import assert from "node:assert/strict";
import { createChunkedStorage, splitLargeValue } from "../utils/chunkedStorage.ts";
import { canClearPendingWrite } from "../../../lib/card-sync/src/index.ts";

function createMockStorage() {
  const data = new Map();
  const storage = {
    data,
    async getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    async setItem(key, value) {
      data.set(key, value);
    },
    async removeItem(key) {
      data.delete(key);
    },
    async multiGet(keys) {
      return keys.map(key => [key, data.has(key) ? data.get(key) : null]);
    },
    async multiSet(pairs) {
      for (const [key, value] of pairs) data.set(key, value);
    },
    async multiRemove(keys) {
      for (const key of keys) data.delete(key);
    },
  };
  return storage;
}

const delay = ms => new Promise(resolve => setTimeout(resolve, ms));

test("small values keep the original single-key format", async () => {
  const storage = createMockStorage();
  const store = createChunkedStorage(storage, 8);
  await store.setItem("cards", "small");
  assert.equal(storage.data.get("cards"), "small");
  assert.equal([...storage.data.keys()].some(key => key.includes("__chunks_v1__")), false);
  assert.equal(await store.getItem("cards"), "small");
});

test("large Unicode values round-trip through chunks and migrate legacy data", async () => {
  const storage = createMockStorage();
  storage.data.set("cards", "old legacy value");
  const store = createChunkedStorage(storage, 8);
  const value = "абв😀".repeat(20);

  assert.equal(await store.getItem("cards"), "old legacy value");
  await store.setItem("cards", value);

  assert.equal(storage.data.has("cards"), false);
  assert.equal(await store.getItem("cards"), value);
  const chunkKeys = [...storage.data.keys()]
    .filter(key => key.includes(":__chunk_v1__:"))
    .sort((a, b) => Number(a.split(":").pop()) - Number(b.split(":").pop()));
  assert.ok(chunkKeys.length > 1);
  const chunks = chunkKeys.map(key => storage.data.get(key));
  assert.ok(chunks.every(chunk => chunk.length <= 8));
  assert.equal(chunks.join(""), value);
});

test("chunk boundaries never split a surrogate pair", () => {
  const value = "abc😀defgh";
  const chunks = splitLargeValue(value, 4);
  assert.deepEqual(chunks, ["abc", "😀de", "fgh"]);
  assert.equal(chunks.join(""), value);
  for (const chunk of chunks) {
    const first = chunk.charCodeAt(0);
    const last = chunk.charCodeAt(chunk.length - 1);
    assert.equal(first >= 0xdc00 && first <= 0xdfff, false);
    assert.equal(last >= 0xd800 && last <= 0xdbff, false);
  }
});

test("writes for one key are serialized and an older write cannot finish last", async () => {
  const storage = createMockStorage();
  const multiSet = storage.multiSet;
  storage.multiSet = async pairs => {
    if (pairs[0][1].startsWith("a")) await delay(20);
    await multiSet(pairs);
  };
  const store = createChunkedStorage(storage, 4);

  const first = store.setItem("cards", "aaaaaaaaaaaa");
  const second = store.setItem("cards", "bbbbbbbbbbbb");
  await Promise.all([first, second]);
  assert.equal(await store.getItem("cards"), "bbbbbbbbbbbb");
});

test("reads wait for an in-flight write of the same key", async () => {
  const storage = createMockStorage();
  const store = createChunkedStorage(storage, 4);
  await store.setItem("cards", "aaaaaaaaaaaa");
  const multiSet = storage.multiSet;
  storage.multiSet = async pairs => {
    await delay(20);
    await multiSet(pairs);
  };

  const writing = store.setItem("cards", "bbbbbbbbbbbb");
  const reading = store.getItem("cards");
  assert.equal(await reading, "bbbbbbbbbbbb");
  await writing;
});

test("an interrupted chunk write is rejected, then a retry heals it", async () => {
  const storage = createMockStorage();
  const store = createChunkedStorage(storage, 4);
  await store.setItem("cards", "aaaaaaaaaaaa");

  const multiSet = storage.multiSet;
  let fail = true;
  storage.multiSet = async pairs => {
    if (fail) {
      await multiSet([pairs[0]]);
      throw new Error("simulated interrupted write");
    }
    await multiSet(pairs);
  };

  await assert.rejects(store.setItem("cards", "bbbbbbbbbbbb"), /simulated interrupted write/);
  await assert.rejects(store.getItem("cards"), /checksum mismatch|Incomplete chunked value/);
  fail = false;
  await store.setItem("cards", "bbbbbbbbbbbb");
  assert.equal(await store.getItem("cards"), "bbbbbbbbbbbb");
});

test("a push clears the dirty flag only if no newer edit happened in flight", () => {
  assert.equal(canClearPendingWrite(7, 7), true);
  assert.equal(canClearPendingWrite(7, 8), false);

  let revision = 7;
  let pendingWrite = true;
  const pushRevision = revision;
  revision++;
  if (canClearPendingWrite(pushRevision, revision)) pendingWrite = false;
  assert.equal(pendingWrite, true);

  const nextPushRevision = revision;
  if (canClearPendingWrite(nextPushRevision, revision)) pendingWrite = false;
  assert.equal(pendingWrite, false);
});
