import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import * as schema from "../server/db/schema.js";

export async function createTestStore() {
  const client = new PGlite();
  await client.exec(`
    CREATE TABLE items (
      id SERIAL PRIMARY KEY, owner TEXT NOT NULL,
      type TEXT NOT NULL CHECK (type IN ('LOST','FOUND')),
      title TEXT NOT NULL, description TEXT NOT NULL, location TEXT NOT NULL,
      zone TEXT NOT NULL, time TIMESTAMPTZ NOT NULL, name TEXT NOT NULL,
      email TEXT NOT NULL, details TEXT NOT NULL,
      attributes JSONB NOT NULL DEFAULT '{}'::jsonb, photo TEXT, mime TEXT,
      image BYTEA, status TEXT NOT NULL DEFAULT 'OPEN', demo INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX candidates ON items(type,status,demo);
    CREATE TABLE matches (
      id SERIAL PRIMARY KEY, lost INTEGER NOT NULL REFERENCES items(id),
      found INTEGER NOT NULL REFERENCES items(id), score INTEGER NOT NULL,
      explanation TEXT NOT NULL, questions JSONB NOT NULL,
      state TEXT NOT NULL DEFAULT 'DETECTED', UNIQUE(lost,found)
    );
    CREATE TABLE events (
      id SERIAL PRIMARY KEY, match INTEGER NOT NULL REFERENCES matches(id),
      state TEXT NOT NULL, at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE notices (
      id SERIAL PRIMARY KEY, owner TEXT NOT NULL,
      match INTEGER REFERENCES matches(id), message TEXT NOT NULL,
      unread BOOLEAN NOT NULL DEFAULT TRUE
    );
    CREATE INDEX notices_owner ON notices(owner);
    CREATE TABLE demo_sessions (owner TEXT PRIMARY KEY);
  `);
  return { db: drizzle(client, { schema }), close: () => client.close() };
}
