type RecoveryStorage = {
  multiGet(keys: string[]): Promise<readonly (readonly [string, string | null])[]>;
};

export type RecoverySnapshot = {
  cards: Record<string, unknown>[];
  reviewedDays: string[];
  deletedIds: string[];
  reviewEvents: unknown[];
};

export type DeviceRecovery = {
  format: "mobile-card-recovery-v1";
  exportedAt: string;
  accountId: string;
  legacyOwnerConfirmed: boolean;
  legacy: RecoverySnapshot;
  currentDevice: RecoverySnapshot;
  // Preserve exact originals for recovery, including fields older versions
  // may not know about. Never collect Clerk tokens or unrelated device keys.
  raw: Record<string, string | null>;
};

const keys = ["@cards_v1", "@reviewed_days_v1", "@deleted_ids_v1", "@review_events_v1"] as const;
const ownerKey = "@cards_legacy_owner_v1";

function array(raw: string | null | undefined, label: string): unknown[] {
  if (raw == null) return [];
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch {
    throw new Error(`Не удалось прочитать ${label}. Исходные данные не изменены.`);
  }
  if (!Array.isArray(parsed)) throw new Error(`Неверный формат: ${label}. Исходные данные не изменены.`);
  return parsed;
}

function snapshot(raw: Record<string, string | null>, suffix: string): RecoverySnapshot {
  const cards = array(raw[keys[0] + suffix], "карточки");
  if (cards.some(card => !card || typeof card !== "object" || typeof (card as Record<string, unknown>).id !== "string")) {
    throw new Error("Старая копия содержит повреждённые карточки. Данные не изменены.");
  }
  const reviewedDays = array(raw[keys[1] + suffix], "дни повторений");
  const deletedIds = array(raw[keys[2] + suffix], "список удалений");
  if ([...reviewedDays, ...deletedIds].some(value => typeof value !== "string")) {
    throw new Error("Не удалось прочитать даты или удаления. Данные не изменены.");
  }
  return {
    cards: cards as Record<string, unknown>[],
    reviewedDays: reviewedDays as string[],
    deletedIds: deletedIds as string[],
    reviewEvents: array(raw[keys[3] + suffix], "историю ответов"),
  };
}

/** Read-only: never merges, writes, deletes, or sends anything to the server. */
export async function collectDeviceRecovery(storage: RecoveryStorage, accountId: string): Promise<DeviceRecovery> {
  if (!accountId) throw new Error("Сначала войдите в свой аккаунт.");
  const raw = Object.fromEntries(await storage.multiGet([
    ...keys, ...keys.map(key => `${key}:${accountId}`), ownerKey,
  ]));
  if (raw[ownerKey] && raw[ownerKey] !== accountId) {
    throw new Error("Старая копия привязана к другому аккаунту. Переносить её в текущий аккаунт нельзя.");
  }
  if (raw[keys[0]] == null) {
    throw new Error("Старая копия на этом телефоне не найдена. Нынешние карточки не изменены. Не удаляйте приложение и не очищайте его данные.");
  }
  return {
    format: "mobile-card-recovery-v1",
    exportedAt: new Date().toISOString(),
    accountId,
    legacyOwnerConfirmed: false,
    legacy: snapshot(raw, ""),
    currentDevice: snapshot(raw, `:${accountId}`),
    raw,
  };
}
