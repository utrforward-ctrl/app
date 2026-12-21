/** Only identity and version fields are required; platform card fields stay intact. */
export type SyncCard = {
  id: string;
  reviewAt: number;
  lastReviewAt?: number;
  updatedAt?: number;
};

export type CardSnapshot<T extends SyncCard> = {
  cards: T[];
  reviewedDays: string[];
  deletedIds: string[];
};

/** The server is authoritative on timestamp ties, on both reads and writes. */
export type TieWinner = "first" | "second";

export function cardVersion(card: SyncCard): number {
  return card.updatedAt ?? card.lastReviewAt ?? card.reviewAt;
}

/** Compare every serialized field, not only counts or scheduling fields.
 * Card array order is presentation-only; tag order remains meaningful.
 */
export function sameCards<T extends SyncCard>(a: readonly T[], b: readonly T[]): boolean {
  if (a.length !== b.length) return false;
  const other = new Map(b.map(card => [card.id, card]));
  return a.every(card => {
    const match = other.get(card.id);
    if (!match) return false;
    const left = card as unknown as Record<string, unknown>;
    const right = match as unknown as Record<string, unknown>;
    const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
    return [...keys].every(key => JSON.stringify(left[key]) === JSON.stringify(right[key]));
  });
}

/** Whole-card last-write-wins; tombstones always win, including over newer edits.
 * Inputs are never mutated. First snapshot order is retained, then new IDs appended.
 */
export function mergeCards<T extends SyncCard>(
  first: readonly T[],
  second: readonly T[],
  deletedIds: ReadonlySet<string>,
  tieWinner: TieWinner = "second",
): T[] {
  const firstMap = new Map(first.map(card => [card.id, card]));
  const secondMap = new Map(second.map(card => [card.id, card]));
  const ids = new Set([...firstMap.keys(), ...secondMap.keys()]);
  const merged: T[] = [];
  for (const id of ids) {
    if (deletedIds.has(id)) continue;
    const a = firstMap.get(id);
    const b = secondMap.get(id);
    if (!a) { merged.push(b!); continue; }
    if (!b) { merged.push(a); continue; }
    const aTime = cardVersion(a);
    const bTime = cardVersion(b);
    merged.push(bTime > aTime || (bTime === aTime && tieWinner === "second") ? b : a);
  }
  return merged;
}

export function mergeDays(a: readonly string[], b: readonly string[]): string[] {
  return [...new Set([...a, ...b])].sort();
}

export function mergeDeletedIds(a: readonly string[], b: readonly string[]): string[] {
  return [...new Set([...a, ...b])];
}

export function mergeSnapshots<T extends SyncCard>(
  first: CardSnapshot<T>,
  second: CardSnapshot<T>,
  tieWinner: TieWinner = "second",
): CardSnapshot<T> {
  const deletedIds = mergeDeletedIds(first.deletedIds, second.deletedIds);
  return {
    cards: mergeCards(first.cards, second.cards, new Set(deletedIds), tieWinner),
    reviewedDays: mergeDays(first.reviewedDays, second.reviewedDays),
    deletedIds,
  };
}

function sameIds(a: readonly string[], b: readonly string[]): boolean {
  const left = new Set(a);
  const right = new Set(b);
  return left.size === right.size && [...left].every(id => right.has(id));
}

/** Whether the merged snapshot still has changes to send to the server. */
export function sameSnapshots<T extends SyncCard>(a: CardSnapshot<T>, b: CardSnapshot<T>): boolean {
  return sameCards(a.cards, b.cards) &&
    sameIds(a.reviewedDays, b.reviewedDays) &&
    sameIds(a.deletedIds, b.deletedIds);
}

/** A push clears the dirty flag only when no newer local edit happened in flight. */
export function canClearPendingWrite(pushRevision: number, currentRevision: number): boolean {
  return pushRevision === currentRevision;
}
