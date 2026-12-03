export function pad2(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

export function formatCreated(ms: number): string {
  const d = new Date(ms);
  const day = pad2(d.getDate());
  const month = pad2(d.getMonth() + 1);
  const year = pad2(d.getFullYear() % 100);
  const hh = pad2(d.getHours());
  const mm = pad2(d.getMinutes());
  return `${day}.${month}.${year} / ${hh}ч${mm}мин`;
}

export function formatShort(ms: number): string {
  const d = new Date(ms);
  return `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${pad2(d.getFullYear() % 100)}`;
}

export function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function startOfTomorrow(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + 1);
  return d.getTime();
}

export function addDays(ms: number, days: number): number {
  const d = new Date(ms);
  d.setDate(d.getDate() + days);
  return d.getTime();
}

export function addMonths(ms: number, months: number): number {
  const d = new Date(ms);
  d.setMonth(d.getMonth() + months);
  return d.getTime();
}

export const RU_MONTHS = [
  "Январь",
  "Февраль",
  "Март",
  "Апрель",
  "Май",
  "Июнь",
  "Июль",
  "Август",
  "Сентябрь",
  "Октябрь",
  "Ноябрь",
  "Декабрь",
];

export const RU_WEEKDAYS_SHORT = ["Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс"];

export const RU_MONTHS_GENITIVE = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
];

/** Returns a lowercased, space-joined string of every way the date might be typed. */
export function dateSearchTokens(ms: number): string {
  const d = new Date(ms);
  const day = d.getDate();
  const month = d.getMonth();
  const year = d.getFullYear();
  const ddPad = pad2(day);
  const mmPad = pad2(month + 1);
  const yyPad = pad2(year % 100);
  const monthName = RU_MONTHS[month].toLowerCase();
  const monthGen = RU_MONTHS_GENITIVE[month];
  return [
    `${ddPad}.${mmPad}.${yyPad}`,
    `${ddPad}.${mmPad}.${year}`,
    `${ddPad}.${mmPad}`,
    `${day}.${mmPad}`,
    `${day} ${monthGen}`,
    `${day} ${monthGen} ${year}`,
    monthName,
    `${monthName} ${year}`,
    `${year}`,
  ].join(" ");
}

export function getMonthGrid(year: number, month: number): (Date | null)[] {
  // month 0-11
  const first = new Date(year, month, 1);
  const lastDay = new Date(year, month + 1, 0).getDate();
  // Convert sunday=0 to monday=0
  const firstWeekday = (first.getDay() + 6) % 7;
  const cells: (Date | null)[] = [];
  for (let i = 0; i < firstWeekday; i++) cells.push(null);
  for (let d = 1; d <= lastDay; d++) cells.push(new Date(year, month, d));
  while (cells.length % 7 !== 0) cells.push(null);
  return cells;
}

export function isSameDay(a: number, b: number): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}
