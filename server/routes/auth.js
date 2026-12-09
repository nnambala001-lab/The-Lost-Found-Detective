import { Router } from "express";
import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { z } from "zod";
const SESSION_COOKIE = "tracework_session";
const SESSION_TTL_MS = 30 * 86400000;
const registerSchema = z
  .object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    password: z.string().min(6).max(128),
  })
  .strict();
const loginSchema = z
  .object({
    email: z.string().trim().toLowerCase().pipe(z.email().max(254)),
    password: z.string().min(1).max(128),
  })
  .strict();
function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}
function verifyPassword(password, stored) {
  const [salt, key] = String(stored || "").split(":");
  if (!salt || !key) return false;
  const derived = scryptSync(password, salt, 64);
  const expected = Buffer.from(key, "hex");
  return (
    derived.length === expected.length && timingSafeEqual(derived, expected)
  );
}
function hashToken(token) {
  return createHash("sha256").update(token).digest("hex");
}
function readCookie(req) {
  return (req.headers.cookie || "").match(
    new RegExp(`(?:^|; )${SESSION_COOKIE}=([a-f0-9]{64})(?:;|$)`),
  )?.[1];
}
function cookieOptions(req) {
  const secure =
    process.env.NODE_ENV === "production" &&
    (req.secure || req.headers["x-forwarded-proto"] === "https");
  return {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: SESSION_TTL_MS,
  };
}
function issueSession(db, req, res, userId) {
  const token = randomBytes(32).toString("hex");
  db.prepare("DELETE FROM sessions WHERE expires_at <= ?").run(Date.now());
  db.prepare(
    "INSERT INTO sessions(token_hash,user_id,expires_at) VALUES(?,?,?)",
  ).run(hashToken(token), userId, Date.now() + SESSION_TTL_MS);
  res.cookie(SESSION_COOKIE, token, cookieOptions(req));
}
export function resolveSession(db) {
  return (req, _res, next) => {
    const token = readCookie(req);
    if (token) {
      const row = db
        .prepare(
          `SELECT u.id,u.name,u.email,s.expires_at
           FROM sessions s JOIN users u ON u.id=s.user_id
           WHERE s.token_hash=?`,
        )
        .get(hashToken(token));
      if (row && row.expires_at > Date.now()) {
        req.user = { id: row.id, name: row.name, email: row.email };
        req.owner = `user:${row.id}`;
      } else if (row) {
        db.prepare("DELETE FROM sessions WHERE token_hash=?").run(
          hashToken(token),
        );
      }
    }
    next();
  };
}
export function requireAuth(req, res, next) {
  if (!req.user || !req.owner)
    return res.status(401).json({ error: "Please sign in to continue." });
  next();
}
export function authRouter(db) {
  const r = Router();
  r.get("/me", (req, res) => {
    res.json({ user: req.user || null });
  });
  r.post("/register", (req, res) => {
    const { name, email, password } = registerSchema.parse(req.body);
    const exists = db
      .prepare("SELECT id FROM users WHERE email=?")
      .get(email);
    if (exists)
      return res
        .status(409)
        .json({ error: "An account with this email already exists." });
    const id = Number(
      db
        .prepare("INSERT INTO users(name,email,password_hash) VALUES(?,?,?)")
        .run(name, email, hashPassword(password)).lastInsertRowid,
    );
    issueSession(db, req, res, id);
    res.status(201).json({ user: { id, name, email } });
  });
  r.post("/login", (req, res) => {
    const { email, password } = loginSchema.parse(req.body);
    const user = db
      .prepare("SELECT id,name,email,password_hash FROM users WHERE email=?")
      .get(email);
    if (!user || !verifyPassword(password, user.password_hash))
      return res.status(401).json({ error: "Invalid email or password." });
    issueSession(db, req, res, user.id);
    res.json({ user: { id: user.id, name: user.name, email: user.email } });
  });
  r.post("/logout", (req, res) => {
    const token = readCookie(req);
    if (token)
      db.prepare("DELETE FROM sessions WHERE token_hash=?").run(
        hashToken(token),
      );
    res.clearCookie(SESSION_COOKIE, { path: "/" });
    res.sendStatus(204);
  });
  return r;
}
