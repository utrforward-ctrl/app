export type ChunkStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
  multiGet(keys: string[]): Promise<readonly [string, string | null][]>;
  multiSet(pairs: [string, string][]): Promise<void>;
  multiRemove(keys: string[]): Promise<void>;
};

// Android's AsyncStorage uses a CursorWindow of roughly 2 MB per row.
// 256K UTF-16 code units occupy at most about 768 KB as UTF-8, leaving margin.
export const CHUNK_SIZE_UNITS = 256 * 1024;

const MANIFEST_SUFFIX = ":__chunks_v1__";
const CHUNK_PREFIX = ":__chunk_v1__:";

type Manifest = {
  version: 1;
  chunks: number;
  length: number;
  hash: string;
};

function manifestKey(baseKey: string): string {
  return baseKey + MANIFEST_SUFFIX;
}

function chunkKey(baseKey: string, index: number): string {
  return baseKey + CHUNK_PREFIX + index;
}

function chunkKeys(baseKey: string, count: number): string[] {
  return Array.from({ length: count }, (_, index) => chunkKey(baseKey, index));
}

function hashValue(value: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < value.length; index++) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function splitLargeValue(value: string, chunkSize = CHUNK_SIZE_UNITS): string[] {
  if (!Number.isInteger(chunkSize) || chunkSize < 2) {
    throw new Error("Chunk size must be an integer of at least 2 UTF-16 code units");
  }
  if (value.length <= chunkSize) return [value];

  const chunks: string[] = [];
  let start = 0;
  while (start < value.length) {
    let end = Math.min(start + chunkSize, value.length);
    if (end < value.length) {
      const last = value.charCodeAt(end - 1);
      const next = value.charCodeAt(end);
      const splitsSurrogatePair =
        last >= 0xd800 && last <= 0xdbff && next >= 0xdc00 && next <= 0xdfff;
      if (splitsSurrogatePair) end--;
    }
    // chunkSize >= 2 guarantees progress even when a surrogate pair is moved.
    chunks.push(value.slice(start, end));
    start = end;
  }
  return chunks;
}

function parseManifest(raw: string | null): Manifest | null {
  if (raw === null) return null;
  const value = JSON.parse(raw) as Partial<Manifest> | null;
  if (
    !value ||
    value.version !== 1 ||
    typeof value.chunks !== "number" ||
    !Number.isInteger(value.chunks) ||
    value.chunks < 1 ||
    typeof value.length !== "number" ||
    !Number.isInteger(value.length) ||
    value.length < 0 ||
    typeof value.hash !== "string"
  ) {
    throw new Error("Invalid chunked-storage manifest");
  }
  return value as Manifest;
}

/**
 * AsyncStorage-compatible large-value store. Small values keep the original
 * single-key format. Large values use fixed chunk keys plus a small manifest;
 * a checksum prevents an interrupted write from being accepted as valid data.
 * Writes for each key are serialized so an older write cannot finish last.
 */
export function createChunkedStorage(storage: ChunkStorage, chunkSize = CHUNK_SIZE_UNITS) {
  if (!Number.isInteger(chunkSize) || chunkSize < 2) {
    throw new Error("Chunk size must be an integer of at least 2 UTF-16 code units");
  }
  const writes = new Map<string, Promise<void>>();

  const enqueue = (key: string, task: () => Promise<void>): Promise<void> => {
    const previous = writes.get(key) ?? Promise.resolve();
    const next = previous.catch(() => {}).then(task);
    writes.set(key, next);
    return next.finally(() => {
      if (writes.get(key) === next) writes.delete(key);
    });
  };

  const readManifest = async (baseKey: string): Promise<Manifest | null> =>
    parseManifest(await storage.getItem(manifestKey(baseKey)));

  const getItem = async (baseKey: string): Promise<string | null> => {
    const pending = writes.get(baseKey);
    if (pending) await pending.catch(() => {});

    const manifest = await readManifest(baseKey);
    if (!manifest) return storage.getItem(baseKey);

    const keys = chunkKeys(baseKey, manifest.chunks);
    const pairs = await storage.multiGet(keys);
    const byKey = new Map(pairs);
    const parts: string[] = [];
    for (const key of keys) {
      const part = byKey.get(key);
      if (part === null || part === undefined) {
        throw new Error("Incomplete chunked value");
      }
      parts.push(part);
    }
    const value = parts.join("");
    if (value.length !== manifest.length || hashValue(value) !== manifest.hash) {
      throw new Error("Chunked value checksum mismatch");
    }
    return value;
  };

  const setItem = (baseKey: string, value: string): Promise<void> =>
    enqueue(baseKey, async () => {
      const previous = await readManifest(baseKey);

      if (value.length <= chunkSize && !previous) {
        await storage.setItem(baseKey, value);
        return;
      }

      const chunks = splitLargeValue(value, chunkSize);
      await storage.multiSet(chunks.map((chunk, index): [string, string] => [chunkKey(baseKey, index), chunk]));
      const manifest: Manifest = {
        version: 1,
        chunks: chunks.length,
        length: value.length,
        hash: hashValue(value),
      };
      // The manifest is written last. Readers verify it against every chunk.
      await storage.setItem(manifestKey(baseKey), JSON.stringify(manifest));

      const cleanup = [baseKey];
      for (let index = chunks.length; index < (previous?.chunks ?? 0); index++) {
        cleanup.push(chunkKey(baseKey, index));
      }
      // Cleanup is best-effort; the new manifest is already valid without it.
      await storage.multiRemove(cleanup).catch(() => {});
    });

  const removeItem = (baseKey: string): Promise<void> =>
    enqueue(baseKey, async () => {
      const manifest = await readManifest(baseKey).catch(() => null);
      const keys = [baseKey, manifestKey(baseKey)];
      if (manifest) keys.push(...chunkKeys(baseKey, manifest.chunks));
      await storage.multiRemove(keys);
    });

  return { getItem, setItem, removeItem };
}
