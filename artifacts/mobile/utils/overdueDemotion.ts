// Демотация просроченной карточки: одна ступень вниз по лестнице
// интервалов, не чаще одного раза между показами. Карточки нижней
// ступени (+1 день) не демотируются и остаются в «Просроченных».
// Поле demotedAt не входит в тип Card (чтобы не трогать большой файл
// контекста) и добавляется локальным расширением типа.
import type { Card } from "@/contexts/CardsContext";
import { addDays, startOfDay } from "@/utils/dateUtils";

const SCHEDULE_DAYS = [1, 4, 25, 120, 365];

type CardWithDemotion = Card & { demotedAt?: number };

export function overdueDemotion(card: Card, now = Date.now()): Partial<Card> | null {
  const today = startOfDay(now);
  const overdueDays = Math.round((today - startOfDay(card.reviewAt)) / 86_400_000);
  if (overdueDays < 2) return null; // просрочка 0-1 день: не трогаем
  const count = card.rememberCount ?? 0;
  if (count < 1) return null; // нижняя ступень: остаётся в «Просроченных»
  const c = card as CardWithDemotion;
  if (c.demotedAt != null && c.demotedAt >= (card.lastReviewAt ?? 0)) {
    return null; // уже демотирована с последнего показа
  }
  const newCount = count - 1;
  return {
    rememberCount: newCount,
    reviewAt: addDays(today, SCHEDULE_DAYS[newCount]),
    demotedAt: now,
    updatedAt: now,
  } as Partial<Card>;
}
