// Совпадает с веб-версией (site: lib/cardContent.ts).
// Аудит 19.12: пустая карточка (без вопроса и без ответа) не должна попадать
// в колоду, счётчики и расписание. Аудио-ссылки живут в тексте сторон,
// поэтому аудио-карточки всегда имеют содержимое.
export function hasContent(card: { front: string; back: string }): boolean {
  return Boolean(card.front.trim() || card.back.trim());
}
