import type { Card } from "@/contexts/CardsContext";
import { addDays, startOfDay } from "@/utils/dateUtils";

const SCHEDULE_DAYS = [1, 4, 25, 120, 365];

export function applyRemember(card: Card): Partial<Card> {
  const count = card.rememberCount ?? 0;
  const days = SCHEDULE_DAYS[Math.min(count, SCHEDULE_DAYS.length - 1)];
  const now = Date.now();
  const reviewAt = addDays(startOfDay(now), days);
  return {
    reviewAt,
    rememberCount: Math.min(count + 1, SCHEDULE_DAYS.length),
    totalReviews: (card.totalReviews ?? 0) + 1,
    lastReviewAt: now,
    lastReviewResult: "remember",
    updatedAt: now,
  };
}

export function applyForget(card: Card): Partial<Card> {
  const now = Date.now();
  return {
    reviewAt: now,
    rememberCount: 0,
    totalReviews: (card.totalReviews ?? 0) + 1,
    forgetCount: (card.forgetCount ?? 0) + 1,
    lastReviewAt: now,
    lastReviewResult: "forget",
    updatedAt: now,
  };
}

export function applyManual(card: Card): Partial<Card> {
  const now = Date.now();
  return {
    reviewAt: Math.max(card.reviewAt, now),
    totalReviews: (card.totalReviews ?? 0) + 1,
    lastReviewAt: now,
    lastReviewResult: "manual",
    updatedAt: now,
  };
}

export function scheduleLabel(rememberCount: number): string {
  const days = SCHEDULE_DAYS[Math.min(rememberCount, SCHEDULE_DAYS.length - 1)];
  if (days < 30) return `+${days} дн.`;
  if (days < 365) return `+${Math.round(days / 30)} мес.`;
  return "+1 год";
}
