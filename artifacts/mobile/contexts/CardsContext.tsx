import AsyncStorage from "@react-native-async-storage/async-storage";
import { getApiBase } from "@/utils/api";
import { createChunkedStorage } from "@/utils/chunkedStorage";
import { canClearPendingWrite, mergeDeletedIds, mergeSnapshots, sameCards, sameSnapshots, type CardSnapshot } from "@workspace/card-sync";
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Alert, AppState, Platform, type AppStateStatus } from "react-native";

export type ReviewResult = "remember" | "forget" | "manual";

export type Card = {
  id: string;
  front: string;
  back: string;
  tags: string[];
  scenario?: string;
  createdAt: number;
  reviewAt: number;
  rememberCount: number;
  totalReviews?: number;
  forgetCount?: number;
  lastReviewAt?: number;
  lastReviewResult?: ReviewResult;
  updatedAt?: number;
};

type CardsContextType = {
  cards: Card[];
  ready: boolean;
  reviewedDays: Set<string>;
  addCard: (init?: Partial<Omit<Card, "id" | "createdAt">>) => Card;
  updateCard: (id: string, patch: Partial<Card>) => void;
  deleteCard: (id: string) => void;
  getById: (id: string) => Card | undefined;
  recordReviewDay: () => void;
  plan: PlanInfo | null;
  trialExpired: boolean;
  cardLimitBlocked: boolean;
  synced: boolean;
};

const LOCAL_KEY = "@cards_v1";
const DAYS_KEY = "@reviewed_days_v1";
const DELETED_KEY = "@deleted_ids_v1";
const REVIEW_EVENT_QUEUE_KEY = "@review_events_v1";
const LEGACY_OWNER_KEY = "@cards_legacy_owner_v1";
const POLL_INTERVAL_MS = 5_000;

// Large decks must not occupy one Android AsyncStorage row (~2 MB read limit).
const cardCacheStorage = createChunkedStorage(AsyncStorage);

const CardsContext = createContext<CardsContextType | null>(null);

let _authTokenGetter: (() => Promise<string | null>) | null = null;
export function setAuthTokenGetter(getter: () => Promise<string | null>) {
  _authTokenGetter = getter;
}

function userKey(base: string, userId: string): string {
  return `${base}:${userId}`;
}

async function confirmLegacyRecovery(accountLabel: string): Promise<boolean> {
  const message = `На устройстве есть карточки старой версии без привязки к аккаунту. Перенести их в аккаунт ${accountLabel}? Подтвердите только если это ваши карточки. Исходная копия останется на устройстве.`;
  if (Platform.OS === "web") return window.confirm(message);
  return new Promise(resolve => Alert.alert("Восстановление карточек", message, [
    { text: "Не переносить", style: "cancel", onPress: () => resolve(false) },
    { text: "Это мои карточки", onPress: () => resolve(true) },
  ], { cancelable: false }));
}

async function authHeaders(userId: string): Promise<Record<string, string>> {
  // getToken() может зависнуть (например, при переходе приложения в фон).
  // Не ждём вечно: через 10 секунд считаем токен недоступным и попробуем в следующем цикле.
  const token = _authTokenGetter
    ? await Promise.race([
        _authTokenGetter(),
        new Promise<null>(resolve => setTimeout(() => resolve(null), 10000)),
      ])
    : null;
  if (!userId || !token) throw new Error("Card sync requires an authenticated account");
  return { Authorization: `Bearer ${token}`, "X-Client-User-Id": userId };
}

function newId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}


export type PlanInfo = {
  plan: string;
  expired: boolean;
  trialDaysLeft: number | null;
  cardLimit: number | null;
  audioLimit: number | null;
};

class CardLimitError extends Error {}

type RemoteData = CardSnapshot<Card>;
type ReviewEvent = {
  id: string;
  cardId: string;
  result: ReviewResult;
  device: "mobile";
  before: Partial<Card> & { reviewAt: number };
  after: Partial<Card> & { reviewAt: number };
  clientCreatedAt: number;
};

function scheduleSnapshot(card: Card): ReviewEvent["before"] {
  const { reviewAt, lastReviewAt, lastReviewResult, rememberCount, totalReviews, forgetCount, updatedAt } = card;
  return { reviewAt, lastReviewAt, lastReviewResult, rememberCount, totalReviews, forgetCount, updatedAt };
}

async function pushReviewEvent(event: ReviewEvent, userId: string): Promise<void> {
  const headers = await authHeaders(userId);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(`${getApiBase()}/review-events`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ events: [event] }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`Review event HTTP ${res.status}`);
  } finally {
    clearTimeout(timeoutId);
  }
}

async function loadReviewEventQueue(userId: string): Promise<ReviewEvent[]> {
  try {
    const parsed = JSON.parse((await AsyncStorage.getItem(userKey(REVIEW_EVENT_QUEUE_KEY, userId))) ?? "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

const queueWrites = new Map<string, Promise<void>>();
function updateReviewEventQueue(userId: string, update: (events: ReviewEvent[]) => ReviewEvent[]): Promise<void> {
  const previous = queueWrites.get(userId) ?? Promise.resolve();
  const next = previous.catch(() => {}).then(async () => {
    const events = update(await loadReviewEventQueue(userId));
    const key = userKey(REVIEW_EVENT_QUEUE_KEY, userId);
    if (events.length) await AsyncStorage.setItem(key, JSON.stringify(events));
    else await AsyncStorage.removeItem(key);
  });
  queueWrites.set(userId, next);
  return next.finally(() => {
    if (queueWrites.get(userId) === next) queueWrites.delete(userId);
  });
}

async function flushReviewEventQueue(userId: string): Promise<void> {
  const queued = await loadReviewEventQueue(userId);
  if (queued.length === 0) return;
  for (const event of queued) await pushReviewEvent(event, userId);
  const sentIds = new Set(queued.map(event => event.id));
  await updateReviewEventQueue(userId, events => events.filter(event => !sentIds.has(event.id)));
}

function logReviewEvent(event: ReviewEvent, userId: string): void {
  // Persist before sending so a lost connection or app suspension cannot
  // discard the event. Serialize queue updates from consecutive reviews.
  void updateReviewEventQueue(userId, events =>
    events.some(item => item.id === event.id) ? events : [...events, event],
  ).then(() => flushReviewEventQueue(userId)).catch(() => {
    console.warn("История повторений ожидает синхронизации");
  });
}

async function fetchCards(userId: string, rev: number | null = null): Promise<{ data: RemoteData | null; plan: PlanInfo | null; blocked: boolean; unchanged: boolean; rev: number | null }> {
  const headers = await authHeaders(userId);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 15000);
  try {
    const url = `${getApiBase()}/cards${rev != null ? "?rev=" + rev : ""}`;
    const res = await fetch(url, {
      cache: "no-store",
      headers,
      signal: controller.signal,
    });
    if (res.status === 403) {
      let code: string | null = null;
      try { code = ((await res.json()) as { code?: string })?.code ?? null; } catch { code = null; }
      if (code === "TRIAL_EXPIRED") return { data: null, plan: null, blocked: true, unchanged: false, rev: null };
    }
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data && data.unchanged === true) {
      return {
        data: null,
        plan: (data.plan as PlanInfo) || null,
        blocked: false,
        unchanged: true,
        rev: typeof data.rev === "number" ? data.rev : null,
      };
    }
    return {
      data: {
        cards: Array.isArray(data.cards) ? data.cards : [],
        reviewedDays: Array.isArray(data.reviewedDays) ? data.reviewedDays : [],
        deletedIds: Array.isArray(data.deletedIds) ? data.deletedIds : [],
      },
      plan: (data.plan as PlanInfo) || null,
      blocked: false,
      unchanged: false,
      rev: typeof data.rev === "number" ? data.rev : null,
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function requestAudioPlay(url: string): Promise<"ok" | "denied" | "unknown"> {
  try {
    const clean = url.split("?")[0];
    const match = clean.match(/\/api\/audio\/([A-Za-z0-9._-]+)$/);
    if (!match) return "unknown";
    const token = _authTokenGetter ? await _authTokenGetter() : null;
    if (!token) return "unknown";
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 8000);
    try {
      const res = await fetch(`${getApiBase()}/audio-play`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ filename: match[1] }),
        signal: controller.signal,
      });
      if (res.ok) return "ok";
      let code: string | null = null;
      try { code = ((await res.json()) as { code?: string })?.code ?? null; } catch { code = null; }
      if (code === "AUDIO_LIMIT" || code === "TRIAL_EXPIRED") return "denied";
      return "unknown";
    } finally {
      clearTimeout(timeoutId);
    }
  } catch {
    return "unknown";
  }
}

async function pushCards(cards: Card[], reviewedDays: string[], deletedIds: string[], userId: string, baseRev: number | null = null): Promise<{ ok: boolean; rev: number | null; conflict: boolean }> {
  if (baseRev == null) return { ok: false, rev: null, conflict: true };
  const headers = await authHeaders(userId);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 20000);
  try {
    const raw = JSON.stringify(cards) + "\n@@UCHEBNOE@@\n" + JSON.stringify({ reviewedDays, deletedIds });
    const res = await fetch(`${getApiBase()}/cards`, {
      method: "PUT",
      headers: { "Content-Type": "text/plain; charset=utf-8", "X-Base-Rev": String(baseRev), ...headers },
      body: raw,
      signal: controller.signal,
    });
    if (res.ok) {
      let rev: number | null = null;
      try { rev = ((await res.json()) as { rev?: number })?.rev ?? null; } catch { rev = null; }
      return { ok: true, rev, conflict: false };
    }
    if (res.status === 409) return { ok: false, rev: null, conflict: true };
    if (res.status === 403) {
      let code: string | null = null;
      try { code = ((await res.json()) as { code?: string })?.code ?? null; } catch { code = null; }
      if (code === "CARD_LIMIT") throw new CardLimitError("Card limit reached");
    }
    throw new Error(`Card sync HTTP ${res.status}`);
  } finally {
    clearTimeout(timeoutId);
  }
}

export function CardsProvider({ children, userId = "", accountLabel = "текущего пользователя" }: { children: React.ReactNode; userId?: string; accountLabel?: string }) {
  const [cards, setCards] = useState<Card[]>([]);
  const [ready, setReady] = useState(false);
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [trialExpired, setTrialExpired] = useState(false);
  const [cardLimitBlocked, setCardLimitBlocked] = useState(false);
  const [synced, setSynced] = useState(false);
  const [reviewedDays, setReviewedDays] = useState<Set<string>>(new Set());
  const [deletedIds, setDeletedIds] = useState<string[]>([]);

  const pendingWrite = useRef(false);
  const syncTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const cardsRef = useRef<Card[]>([]);
  const daysRef = useRef<Set<string>>(new Set());
  const deletedRef = useRef<string[]>([]);
  const active = useRef(true);
  const revision = useRef(0);
  // 0 = цикл свободен; иначе = время старта текущего цикла (страж-пёс от зависаний).
  const syncing = useRef(0);
  const lastRevRef = useRef<number | null>(null);
  const localKey = userKey(LOCAL_KEY, userId);
  const daysKey = userKey(DAYS_KEY, userId);
  const deletedKey = userKey(DELETED_KEY, userId);

  useEffect(() => { cardsRef.current = cards; }, [cards]);
  useEffect(() => { daysRef.current = reviewedDays; }, [reviewedDays]);
  useEffect(() => { deletedRef.current = deletedIds; }, [deletedIds]);
  useEffect(() => () => {
    active.current = false;
    if (syncTimer.current) clearTimeout(syncTimer.current);
    syncTimer.current = null;
  }, []);

  // Initial load: merge remote + local
  useEffect(() => {
    if (!userId) { setReady(true); setSynced(true); return; }
    active.current = true;
    flushReviewEventQueue(userId).catch(() => {});
    (async () => {
      let localCards: Card[] = [];
      let localDays: string[] = [];
      let localDeleted: string[] = [];
      try {
        let [rawCards, rawDays, rawDeleted] = await Promise.all([
          cardCacheStorage.getItem(localKey),
          AsyncStorage.getItem(daysKey),
          AsyncStorage.getItem(deletedKey),
        ]);
        // Never silently attach the old shared device cache to a new account.
        // Recovery needs the owner's confirmation; keep the original untouched.
        if (!rawCards) {
          const legacyOwner = await AsyncStorage.getItem(LEGACY_OWNER_KEY);
          if (!legacyOwner || legacyOwner === userId) {
            const legacyCards = await cardCacheStorage.getItem(LOCAL_KEY);
            if (legacyCards && Array.isArray(JSON.parse(legacyCards)) && JSON.parse(legacyCards).length > 0) {
              const accepted = legacyOwner === userId || await confirmLegacyRecovery(accountLabel);
              if (!active.current) return;
              if (accepted) {
                await AsyncStorage.setItem(LEGACY_OWNER_KEY, userId);
                rawCards = legacyCards;
                [rawDays, rawDeleted] = await Promise.all([
                  AsyncStorage.getItem(DAYS_KEY),
                  AsyncStorage.getItem(DELETED_KEY),
                ]);
                const legacyEvents = await AsyncStorage.getItem(REVIEW_EVENT_QUEUE_KEY);
                if (legacyEvents) await AsyncStorage.setItem(userKey(REVIEW_EVENT_QUEUE_KEY, userId), legacyEvents);
              }
            }
          }
        }
        if (rawCards) {
          const parsed = JSON.parse(rawCards) as Partial<Card>[];
          if (Array.isArray(parsed)) {
            localCards = parsed.map(c => ({ ...c, rememberCount: (c as Partial<Card>).rememberCount ?? 0 } as Card));
          }
        }
        if (rawDays) {
          const parsed: string[] = JSON.parse(rawDays);
          if (Array.isArray(parsed)) localDays = parsed;
        }
        if (rawDeleted) {
          const parsed: string[] = JSON.parse(rawDeleted);
          if (Array.isArray(parsed)) localDeleted = parsed;
        }
      } catch (e) {
        console.warn("Failed to load local data", e);
      }

      try {
        const remoteFetch = await fetchCards(userId, null);
        if (!active.current) return;
        if (remoteFetch.blocked) {
          setTrialExpired(true);
          return;
        }
        if (remoteFetch.plan) setPlan(remoteFetch.plan);
        const remote = remoteFetch.data;
        if (!remote) return;
        setSynced(true);
        if (remoteFetch.rev != null) lastRevRef.current = remoteFetch.rev;
        const remoteCards = remote.cards.map(c => ({ ...c, rememberCount: c.rememberCount ?? 0 }));

        const remoteSnapshot = { ...remote, cards: remoteCards };
        const snapshot = mergeSnapshots({
          cards: localCards, reviewedDays: localDays, deletedIds: localDeleted,
        }, remoteSnapshot);
        const { cards: merged, reviewedDays: mergedDays, deletedIds: allDeleted } = snapshot;

        setCards(merged);
        setReviewedDays(new Set(mergedDays));
        setDeletedIds(allDeleted);
        cardsRef.current = merged;
        daysRef.current = new Set(mergedDays);
        deletedRef.current = allDeleted;

        // Локальная копия — просто кэш; не даём её записи заблокировать синхронизацию.
        void Promise.all([
          cardCacheStorage.setItem(localKey, JSON.stringify(merged)),
          AsyncStorage.setItem(daysKey, JSON.stringify(mergedDays)),
          AsyncStorage.setItem(deletedKey, JSON.stringify(allDeleted)),
        ]).catch(() => {});

        const needsPush = !sameSnapshots(snapshot, remoteSnapshot);
        if (needsPush) {
          pendingWrite.current = true;
          if (lastRevRef.current != null) {
            try {
              const pushRevision = revision.current;
              const push = await pushCards(merged, mergedDays, allDeleted, userId, lastRevRef.current);
              if (push.ok) {
                // A newer answer may have been entered while this PUT was in flight.
                if (canClearPendingWrite(pushRevision, revision.current)) pendingWrite.current = false;
                if (push.rev != null) lastRevRef.current = push.rev;
              } else if (push.conflict) {
                lastRevRef.current = null;
              }
            } catch (err) {
              if (err instanceof CardLimitError) {
                pendingWrite.current = false;
                setCardLimitBlocked(true);
              } else {
                console.warn("Синхронизация карточек отложена до восстановления соединения");
              }
            }
          }
        }
      } catch {
        if (!active.current) return;
        const { cards: filtered } = mergeSnapshots({
          cards: localCards, reviewedDays: localDays, deletedIds: localDeleted,
        }, { cards: [], reviewedDays: [], deletedIds: [] });
        setCards(filtered);
        setReviewedDays(new Set(localDays));
        setDeletedIds(localDeleted);
        cardsRef.current = filtered;
        daysRef.current = new Set(localDays);
        deletedRef.current = localDeleted;
        pendingWrite.current = localCards.length > 0 || localDays.length > 0 || localDeleted.length > 0;
      }
    })().finally(() => { if (active.current) setReady(true); });
  }, [userId, localKey, daysKey, deletedKey, accountLabel]);

  // Shared poll function (used by interval + AppState)
  const pollRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    if (!userId || !ready) return;
    const poll = async () => {
      if (!active.current || syncTimer.current) return;
      // Страж-пёс: если предыдущий цикл завис (например, на зависшем запросе при
      // переходе приложения в фон), через 45 секунд забираем слот себе —
      // синхронизация больше не умирает молча до перезапуска приложения.
      if (syncing.current !== 0 && Date.now() - syncing.current < 45000) return;
      const startedAt = Date.now();
      syncing.current = startedAt;
      try {
        // 1) сначала получаем состояние сервера (лёгкий опрос по ревизии)
        const remoteFetch = await fetchCards(userId, lastRevRef.current);
        if (remoteFetch.blocked) {
          if (active.current) setTrialExpired(true);
          return;
        }
        if (remoteFetch.plan) setPlan(remoteFetch.plan);
        if (!remoteFetch.unchanged && remoteFetch.data) {
          const remote = remoteFetch.data;
          setSynced(true);
          if (remoteFetch.rev != null) lastRevRef.current = remoteFetch.rev;
          if (!active.current) return;
          const remoteCards = remote.cards.map(c => ({ ...c, rememberCount: c.rememberCount ?? 0 }));
          const remoteSnapshot = { ...remote, cards: remoteCards };
          const snapshot = mergeSnapshots({
            cards: cardsRef.current, reviewedDays: [...daysRef.current], deletedIds: deletedRef.current,
          }, remoteSnapshot);
          const { cards: merged, reviewedDays: mergedDays, deletedIds: allDeleted } = snapshot;
          if (!sameCards(cardsRef.current, merged)) setCards(merged);
          cardsRef.current = merged;
          daysRef.current = new Set(mergedDays);
          deletedRef.current = allDeleted;
          setDeletedIds(allDeleted);
          setReviewedDays(new Set(mergedDays));
          // Локальная копия — просто кэш; не даём её записи заблокировать цикл.
          void Promise.all([
            cardCacheStorage.setItem(localKey, JSON.stringify(merged)),
            AsyncStorage.setItem(daysKey, JSON.stringify(mergedDays)),
            AsyncStorage.setItem(deletedKey, JSON.stringify(allDeleted)),
          ]).catch(() => {});
          if (!sameSnapshots(snapshot, remoteSnapshot)) pendingWrite.current = true;
        }
        // 2) затем отправляем свои изменения, если есть
        if (pendingWrite.current && lastRevRef.current != null) {
          const pushRevision = revision.current;
          const push = await pushCards(cardsRef.current, [...daysRef.current], deletedRef.current, userId, lastRevRef.current);
          if (push.ok) {
            // Keep the dirty flag when a newer local edit happened during the PUT.
            if (canClearPendingWrite(pushRevision, revision.current)) pendingWrite.current = false;
            if (push.rev != null) lastRevRef.current = push.rev;
          } else if (push.conflict) {
            lastRevRef.current = null;
          }
        }
        if (active.current) await flushReviewEventQueue(userId);
      } catch (err) {
        if (err instanceof CardLimitError) {
          pendingWrite.current = false;
          setCardLimitBlocked(true);
        } else {
          console.warn("Синхронизация карточек отложена до восстановления соединения");
        }
      } finally {
        if (syncing.current === startedAt) syncing.current = 0;
      }
    };

    pollRef.current = poll;
    const id = setInterval(poll, POLL_INTERVAL_MS);
    return () => { clearInterval(id); pollRef.current = async () => {}; };
  }, [userId, ready, localKey, daysKey, deletedKey]);

    // Sync immediately when app comes back to foreground
  useEffect(() => {
    let lastState: AppStateStatus = AppState.currentState;
    const sub = AppState.addEventListener("change", (next: AppStateStatus) => {
      if (lastState !== "active" && next === "active") {
        pollRef.current();
      }
      // Фикс 24.12: при уходе в фон дожимаем несинхронизированные изменения,
      // пока Android не остановил таймеры, — иначе решения, сделанные прямо
      // перед сворачиванием, могут не доехать до сервера до следующего запуска
      // (наблюдали 24.12 в 00:00: события дошли, карточки — нет).
      if (lastState === "active" && next !== "active") {
        if (syncTimer.current) {
          clearTimeout(syncTimer.current);
          syncTimer.current = null;
        }
        void pollRef.current();
      }
      lastState = next;
    });
    return () => sub.remove();
  }, []);

  const scheduleSync = useCallback((nextCards: Card[], nextDays: Set<string>, nextDeleted: string[]) => {
    cardsRef.current = nextCards;
    daysRef.current = nextDays;
    deletedRef.current = nextDeleted;
    revision.current++;
    pendingWrite.current = true;
    if (syncTimer.current) clearTimeout(syncTimer.current);
    syncTimer.current = setTimeout(() => {
      syncTimer.current = null;
      void pollRef.current();
    }, 600);
  }, []);

  const persist = useCallback(async (next: Card[], days: Set<string>, deleted: string[]) => {
    scheduleSync(next, days, deleted);
    try {
      await cardCacheStorage.setItem(localKey, JSON.stringify(next));
    } catch (e) {
      console.warn("Failed to save local data", e);
    }
  }, [scheduleSync, localKey]);

  const addCard = useCallback(
    (init?: Partial<Omit<Card, "id" | "createdAt">>) => {
      const now = Date.now();
      const card: Card = {
        id: newId(),
        front: init?.front ?? "",
        back: init?.back ?? "",
        tags: init?.tags ?? [],
        scenario: init?.scenario,
        createdAt: now,
        reviewAt: init?.reviewAt ?? now + 5 * 60 * 60 * 1000,
        rememberCount: 0,
        updatedAt: now,
      };
      setCards((prev) => {
        const next = [card, ...prev];
        persist(next, daysRef.current, deletedRef.current);
        return next;
      });
      return card;
    },
    [persist],
  );

  const updateCard = useCallback(
    (id: string, patch: Partial<Card>) => {
      setCards((prev) => {
        const previousCard = prev.find(c => c.id === id);
        const nextCard = previousCard ? { ...previousCard, ...patch, updatedAt: Math.max(Date.now(), (previousCard.updatedAt ?? 0) + 1) } : undefined;
        const next = prev.map((c) => (c.id === id ? nextCard! : c));
        if (previousCard && nextCard && patch.lastReviewResult) {
          const createdAt = Date.now();
          const event: ReviewEvent = {
            id: `${createdAt.toString(36)}-${Math.random().toString(36).slice(2, 10)}`,
            cardId: id,
            result: patch.lastReviewResult,
            device: "mobile",
            before: scheduleSnapshot(previousCard),
            after: scheduleSnapshot(nextCard),
            clientCreatedAt: createdAt,
          };
          logReviewEvent(event, userId);
        }
        persist(next, daysRef.current, deletedRef.current);
        return next;
      });
    },
    [persist, userId],
  );

  const deleteCard = useCallback(
    (id: string) => {
      setCardLimitBlocked(false);
      setCards((prev) => {
        const next = prev.filter((c) => c.id !== id);
        const newDeleted = mergeDeletedIds(deletedRef.current, [id]);
        setDeletedIds(newDeleted);
        AsyncStorage.setItem(deletedKey, JSON.stringify(newDeleted)).catch(() => {});
        persist(next, daysRef.current, newDeleted);
        return next;
      });
    },
    [persist, deletedKey],
  );

  const getById = useCallback(
    (id: string) => cardsRef.current.find((c) => c.id === id),
    [],
  );

  const recordReviewDay = useCallback(() => {
    const today = new Date().toISOString().split("T")[0];
    setReviewedDays((prev) => {
      if (prev.has(today)) return prev;
      const next = new Set(prev);
      next.add(today);
      AsyncStorage.setItem(daysKey, JSON.stringify([...next])).catch(() => {});
      scheduleSync(cardsRef.current, next, deletedRef.current);
      return next;
    });
  }, [scheduleSync, daysKey]);

  const value = useMemo(
    () => ({ cards, ready, synced, reviewedDays, addCard, updateCard, deleteCard, getById, recordReviewDay, plan, trialExpired, cardLimitBlocked }),
    [cards, ready, synced, reviewedDays, addCard, updateCard, deleteCard, getById, recordReviewDay, plan, trialExpired, cardLimitBlocked],
  );

  return (
    <CardsContext.Provider value={value}>{children}</CardsContext.Provider>
  );
}

export function useCards() {
  const ctx = useContext(CardsContext);
  if (!ctx) throw new Error("useCards must be used within CardsProvider");
  return ctx;
}
