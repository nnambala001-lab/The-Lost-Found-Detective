import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { eq } from "drizzle-orm";
import { demoSessions, events, items, matches, notices } from "./schema.js";

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: process.env.VERCEL ? 3 : 10,
  idleTimeoutMillis: 10000,
  connectionTimeoutMillis: 10000,
});

export const openStore = () => {
  if (!process.env.DATABASE_URL) {
    throw new Error("DATABASE_URL is required. Connect the Neon integration before starting the app.");
  }
  return drizzle(pool, { schema: { demoSessions, events, items, matches, notices } });
};
export const closeStore = () => pool.end();

export async function insertItem(db, item) {
  const [row] = await db.insert(items).values({
    ...item,
    attributes: item.attributes || {},
    photo: item.photo || null,
    mime: item.mime || null,
    image: item.image || null,
  }).returning({ id: items.id });
  return row.id;
}

export async function transition(db, id, state) {
  await db.update(matches).set({ state }).where(eq(matches.id, id));
  await db.insert(events).values({ match: id, state });
}

export async function notify(db, owner, id, message) {
  await db.insert(notices).values({ owner, match: id, message, unread: 1 });
}

export const atomic = (db, fn) => db.transaction(fn);
