import { Router } from "express";
import multer from "multer";
import { and, asc, desc, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { atomic, insertItem, notify, transition } from "../db/store.js";
import { items, matches } from "../db/schema.js";

const field = (n) => z.string().trim().min(2).max(n);
const schema = z.object({
  type: z.enum(["LOST", "FOUND"]),
  title: field(80),
  description: field(1000),
  location: field(100),
  zone: field(60),
  time: z.iso.datetime().refine((v) => Date.parse(v) <= Date.now() + 60000, "Use a past time"),
  name: field(100),
  email: z.email().max(254),
  details: field(500),
}).strict();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 - 1, files: 1, fields: 9, fieldSize: 4096 },
  fileFilter: (_req, file, cb) => cb(
    ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)
      ? null
      : new Error("Unsupported image type"),
    true,
  ),
});

function validImage({ mimetype, buffer }) {
  return mimetype === "image/jpeg"
    ? buffer.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
    : mimetype === "image/png"
      ? buffer.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))
      : buffer.toString("ascii", 0, 4) === "RIFF" && buffer.toString("ascii", 8, 12) === "WEBP";
}

const signals = (item) => ({
  title: item.title,
  description: item.description,
  location: item.location,
  zone: item.zone,
  time: item.time instanceof Date ? item.time.toISOString() : item.time,
  attributes: typeof item.attributes === "string" ? JSON.parse(item.attributes) : item.attributes,
});

export function itemsRouter(db, ai) {
  const router = Router();
  router.get("/", async (_req, res) => {
    const rows = await db.select({
      id: items.id,
      type: items.type,
      title: items.title,
      location: items.location,
      zone: items.zone,
      time: items.time,
      status: items.status,
      photo: items.photo,
      demo: items.demo,
    }).from(items)
      .where(ne(items.demo, 2))
      .orderBy(asc(items.demo), desc(items.id));
    res.json(rows);
  });

  router.post("/", upload.single("image"), async (req, res) => {
    const input = schema.parse(req.body);
    if (req.file && !validImage(req.file)) {
      return res.status(400).json({ error: "Image signature does not match its type." });
    }

    const attributes = await ai.analyze(
      { title: input.title, description: input.description },
      req.file,
    );
    const pending = { ...input, owner: req.owner, attributes, time: new Date(input.time) };
    const candidates = await db.select({
      id: items.id,
      owner: items.owner,
      type: items.type,
      title: items.title,
      description: items.description,
      location: items.location,
      zone: items.zone,
      time: items.time,
      details: items.details,
      attributes: items.attributes,
    }).from(items).where(and(
      eq(items.demo, 0),
      ne(items.type, input.type),
      ne(items.owner, req.owner),
      eq(items.status, "OPEN"),
    )).orderBy(desc(items.id));

    const leads = [];
    for (const other of candidates) {
      const [lost, found] = input.type === "LOST" ? [pending, other] : [other, pending];
      const scoreParts = await ai.compare(signals(lost), signals(found));
      const score = Math.round((scoreParts.visual + scoreParts.description + scoreParts.location + scoreParts.time) / 4);
      if (score >= 65) {
        const questions = await ai.questions({ details: found.details, attributes: found.attributes });
        leads.push({ other, score, explanation: scoreParts.explanation, questions });
      }
    }

    const id = await atomic(db, async (tx) => {
      const itemId = await insertItem(tx, {
        ...pending,
        mime: req.file?.mimetype,
        image: req.file?.buffer,
      });
      for (const lead of leads) {
        const [eligible] = await tx.select({ status: items.status }).from(items)
          .where(eq(items.id, lead.other.id)).limit(1);
        if (eligible?.status !== "OPEN") continue;
        const [match] = await tx.insert(matches).values({
          lost: input.type === "LOST" ? itemId : lead.other.id,
          found: input.type === "FOUND" ? itemId : lead.other.id,
          score: lead.score,
          explanation: lead.explanation,
          questions: lead.questions,
          state: "DETECTED",
        }).returning({ id: matches.id });
        await transition(tx, match.id, "DETECTED");
        await notify(tx, req.owner, match.id, "A potential match was detected.");
        await notify(tx, lead.other.owner, match.id, "A potential match was detected.");
      }
      return itemId;
    });
    res.status(201).json({ id });
  });
  return router;
}
