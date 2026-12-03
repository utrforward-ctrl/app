import { pgTable, text, timestamp, jsonb } from "drizzle-orm/pg-core";

export const usersTable = pgTable("users", {
  id: text("id").primaryKey(),
  email: text("email"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export type User = typeof usersTable.$inferSelect;

export const userDataTable = pgTable("user_data", {
  userId: text("user_id")
    .primaryKey()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  cards: jsonb("cards").$type<Record<string, unknown>[]>(),
  reviewedDays: text("reviewed_days").array(),
  deletedIds: text("deleted_ids").array(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export type UserData = typeof userDataTable.$inferSelect;

export type ReviewScheduleSnapshot = {
  reviewAt: number;
  lastReviewAt?: number;
  lastReviewResult?: "remember" | "forget" | "manual";
  rememberCount?: number;
  totalReviews?: number;
  forgetCount?: number;
  updatedAt?: number;
};

export const reviewEventsTable = pgTable("review_events", {
  id: text("id").primaryKey(),
  userId: text("user_id")
    .notNull()
    .references(() => usersTable.id, { onDelete: "cascade" }),
  cardId: text("card_id").notNull(),
  result: text("result").notNull(),
  device: text("device").notNull(),
  before: jsonb("before").$type<ReviewScheduleSnapshot>().notNull(),
  after: jsonb("after").$type<ReviewScheduleSnapshot>().notNull(),
  clientCreatedAt: timestamp("client_created_at", { withTimezone: true }).notNull(),
  receivedAt: timestamp("received_at", { withTimezone: true }).defaultNow().notNull(),
});

export type ReviewEvent = typeof reviewEventsTable.$inferSelect;
