import AsyncStorage from "@react-native-async-storage/async-storage";

// «Пользовательская колода» в мобильном приложении — зеркало веб-версии
// (site artifacts/web/src/lib/customDeckFilters.ts): те же фильтры
// (тег, сценарий, слово, даты, аудио) и хранение между запусками
// (AsyncStorage вместо localStorage).

export type AudioFilter = "any" | "yes" | "no";

export type CustomFilters = {
  tag: string;
  scenario: string;
  word: string;
  dateFrom: string;
  dateTo: string;
  audio: AudioFilter;
};

export const DEFAULT_CUSTOM_FILTERS: CustomFilters = {
  tag: "",
  scenario: "",
  word: "",
  dateFrom: "",
  dateTo: "",
  audio: "any",
};

const FILTERS_KEY = "@custom_deck_filters_v1";

const AUDIO_RE = /\/api\/audio\//;

function hasAudioRef(text: string): boolean {
  return AUDIO_RE.test(text);
}

function dayStart(dateStr: string): number {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return NaN;
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function dayEnd(dateStr: string): number {
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return NaN;
  d.setHours(23, 59, 59, 999);
  return d.getTime();
}

// Локальный кэш + подписка: главный экран пересчитывает колоду, когда фильтры
// меняются на экране настроек колоды (/custom-deck), без перезапуска приложения.
let cache: CustomFilters | null = null;
const listeners = new Set<(f: CustomFilters) => void>();

export async function loadCustomFilters(): Promise<CustomFilters> {
  if (cache) return { ...cache };
  try {
    const raw = await AsyncStorage.getItem(FILTERS_KEY);
    if (!raw) {
      cache = { ...DEFAULT_CUSTOM_FILTERS };
    } else {
      const parsed = JSON.parse(raw) as Partial<CustomFilters>;
      cache = { ...DEFAULT_CUSTOM_FILTERS, ...parsed };
    }
  } catch {
    cache = { ...DEFAULT_CUSTOM_FILTERS };
  }
  return { ...cache };
}

export async function saveCustomFilters(f: CustomFilters): Promise<void> {
  cache = { ...f };
  try {
    await AsyncStorage.setItem(FILTERS_KEY, JSON.stringify(f));
  } catch {
    // Кэш в памяти важнее хранилища: колода работает и без записи.
  }
  listeners.forEach((l) => l({ ...f }));
}

export function subscribeCustomFilters(fn: (f: CustomFilters) => void): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

export type FilterableCard = {
  id: string;
  front: string;
  back: string;
  tags: string[];
  scenario?: string;
  createdAt: number;
};

// Проверка фильтров — та же логика, что и на сайте (applyFilters).
export function applyCustomFilters<T extends FilterableCard>(cards: T[], f: CustomFilters): T[] {
  return cards.filter((c) => {
    if (f.tag.trim()) {
      const t = f.tag.trim().toLowerCase();
      if (!c.tags.some((tag) => tag.toLowerCase() === t)) return false;
    }
    if (f.scenario.trim()) {
      const s = f.scenario.trim().toLowerCase();
      if ((c.scenario ?? "").toLowerCase() !== s) return false;
    }
    if (f.word.trim()) {
      const w = f.word.trim().toLowerCase();
      if (![c.front, c.back].join(" ").toLowerCase().includes(w)) return false;
    }
    if (f.dateFrom) {
      const from = dayStart(f.dateFrom);
      if (!isNaN(from) && (c.createdAt ?? 0) < from) return false;
    }
    if (f.dateTo) {
      const to = dayEnd(f.dateTo);
      if (!isNaN(to) && (c.createdAt ?? 0) > to) return false;
    }
    if (f.audio === "yes") {
      if (!hasAudioRef(c.front) || !hasAudioRef(c.back)) return false;
    }
    if (f.audio === "no") {
      if (hasAudioRef(c.front) || hasAudioRef(c.back)) return false;
    }
    return true;
  });
}
