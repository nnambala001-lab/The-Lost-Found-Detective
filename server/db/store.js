import { DatabaseSync } from "node:sqlite";
export function openStore(path) {
  const target =
    path ||
    process.env.DB_PATH ||
    (process.env.VERCEL ? "/tmp/tracework.db" : "tracework.db");
  const db = new DatabaseSync(target);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT NOT NULL, email TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE IF NOT EXISTS sessions(token_hash TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires_at INTEGER NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
 CREATE INDEX IF NOT EXISTS sessions_user ON sessions(user_id);
 CREATE TABLE IF NOT EXISTS items(id INTEGER PRIMARY KEY, owner TEXT NOT NULL, type TEXT NOT NULL CHECK(type IN ('LOST','FOUND')), title TEXT NOT NULL, description TEXT NOT NULL, location TEXT NOT NULL, zone TEXT NOT NULL, time TEXT NOT NULL, name TEXT NOT NULL, email TEXT NOT NULL, details TEXT NOT NULL, attributes TEXT NOT NULL, photo TEXT, mime TEXT, image BLOB, status TEXT NOT NULL DEFAULT 'OPEN', demo INTEGER NOT NULL DEFAULT 0);
 CREATE INDEX IF NOT EXISTS candidates ON items(type,status,demo);
 CREATE TABLE IF NOT EXISTS matches(id INTEGER PRIMARY KEY,lost INTEGER REFERENCES items(id),found INTEGER REFERENCES items(id),score INTEGER NOT NULL,explanation TEXT NOT NULL,questions TEXT NOT NULL,state TEXT NOT NULL DEFAULT 'DETECTED', UNIQUE(lost,found));
 CREATE TABLE IF NOT EXISTS events(id INTEGER PRIMARY KEY,match INTEGER REFERENCES matches(id),state TEXT NOT NULL,at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);
 CREATE TABLE IF NOT EXISTS notices(id INTEGER PRIMARY KEY,owner TEXT NOT NULL,match INTEGER REFERENCES matches(id),message TEXT NOT NULL,unread INTEGER NOT NULL DEFAULT 1);
 CREATE INDEX IF NOT EXISTS notices_owner ON notices(owner);
 CREATE TABLE IF NOT EXISTS demo_sessions(owner TEXT PRIMARY KEY);`);
  return db;
}
export const insertItem = (db, i) =>
  Number(
    db
      .prepare(
        "INSERT INTO items(owner,type,title,description,location,zone,time,name,email,details,attributes,photo,mime,image,demo) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
      )
      .run(
        i.owner,
        i.type,
        i.title,
        i.description,
        i.location,
        i.zone,
        i.time,
        i.name,
        i.email,
        i.details,
        JSON.stringify(i.attributes || {}),
        i.photo || null,
        i.mime || null,
        i.image || null,
        i.demo || 0,
      ).lastInsertRowid,
  );
export function transition(db, id, state) {
  db.prepare("UPDATE matches SET state=? WHERE id=?").run(state, id);
  db.prepare("INSERT INTO events(match,state) VALUES(?,?)").run(id, state);
}
export function notify(db, owner, id, message) {
  db.prepare("INSERT INTO notices(owner,match,message) VALUES(?,?,?)").run(
    owner,
    id,
    message,
  );
}
export function atomic(db, fn) {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = fn();
    db.exec("COMMIT");
    return result;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}
