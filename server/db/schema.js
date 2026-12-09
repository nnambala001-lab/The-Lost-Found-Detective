import { boolean, customType, index, integer, jsonb, pgTable, serial, text, timestamp, unique } from "drizzle-orm/pg-core";

const bytea = customType({ dataType: () => "bytea" });

export const items = pgTable("items", {
  id: serial("id").primaryKey(),
  owner: text("owner").notNull(),
  type: text("type").notNull(),
  title: text("title").notNull(),
  description: text("description").notNull(),
  location: text("location").notNull(),
  zone: text("zone").notNull(),
  time: timestamp("time", { withTimezone: true }).notNull(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  details: text("details").notNull(),
  attributes: jsonb("attributes").notNull().default({}),
  photo: text("photo"),
  mime: text("mime"),
  image: bytea("image"),
  status: text("status").notNull().default("OPEN"),
  demo: integer("demo").notNull().default(0),
}, (table) => [index("candidates").on(table.type, table.status, table.demo)]);

export const matches = pgTable("matches", {
  id: serial("id").primaryKey(),
  lost: integer("lost").notNull().references(() => items.id),
  found: integer("found").notNull().references(() => items.id),
  score: integer("score").notNull(),
  explanation: text("explanation").notNull(),
  questions: jsonb("questions").notNull(),
  state: text("state").notNull().default("DETECTED"),
}, (table) => [unique().on(table.lost, table.found)]);

export const events = pgTable("events", {
  id: serial("id").primaryKey(),
  match: integer("match").notNull().references(() => matches.id),
  state: text("state").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull().defaultNow(),
});

export const notices = pgTable("notices", {
  id: serial("id").primaryKey(),
  owner: text("owner").notNull(),
  match: integer("match").references(() => matches.id),
  message: text("message").notNull(),
  unread: boolean("unread").notNull().default(true),
}, (table) => [index("notices_owner").on(table.owner)]);

export const demoSessions = pgTable("demo_sessions", {
  owner: text("owner").primaryKey(),
});
