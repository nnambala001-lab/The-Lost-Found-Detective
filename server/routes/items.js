import { Router } from "express";
import multer from "multer";
import { z } from "zod";
import { atomic, insertItem, transition, notify } from "../db/store.js";
const field = (label, max) =>
  z
    .string({ error: `${label} is required.` })
    .trim()
    .min(2, `${label} must be at least 2 characters.`)
    .max(max, `${label} must be at most ${max} characters.`);
const schema = z
  .object({
    type: z.enum(["LOST", "FOUND"], { error: "Report type is required." }),
    title: field("Item title", 80),
    description: field("Description", 1000),
    location: field("Location", 100),
    zone: field("Zone or district", 60),
    time: z.iso
      .datetime({ error: "Valid date and time are required." })
      .refine((v) => Date.parse(v) <= Date.now() + 60000, "Use a past time"),
    name: field("Reporter name", 100),
    email: z.string().trim().pipe(z.email("Enter a valid contact email.").max(254)),
    details: field("Private identifying details", 500),
  })
  .strict();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 5 * 1024 * 1024 - 1,
    files: 1,
    fields: 9,
    fieldSize: 4096,
  },
  fileFilter: (_r, file, cb) =>
    cb(
      ["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)
        ? null
        : new Error("Unsupported image type"),
      true,
    ),
});
function validImage({ mimetype, buffer: b }) {
  return mimetype === "image/jpeg"
    ? b.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
    : mimetype === "image/png"
      ? b.subarray(0, 8).equals(Buffer.from("89504e470d0a1a0a", "hex"))
      : b.toString("ascii", 0, 4) === "RIFF" &&
        b.toString("ascii", 8, 12) === "WEBP";
}
const signals = (i) => ({
  title: i.title,
  description: i.description,
  location: i.location,
  zone: i.zone,
  time: i.time,
  attributes:
    typeof i.attributes === "string" ? JSON.parse(i.attributes) : i.attributes,
});
export function itemsRouter(db, ai) {
  const r = Router();
  r.get("/", (req, res) =>
    res.json(
      db
        .prepare(
          `SELECT id,type,title,location,zone,time,status,photo,demo FROM items WHERE demo!=2 ORDER BY id DESC`,
        )
        .all()
        .sort(
          (a, b) => a.demo - b.demo || (a.demo ? a.id - b.id : b.id - a.id),
        ),
    ),
  );
  r.post("/", upload.single("image"), async (req, res) => {
    const i = schema.parse(req.body);
    if (req.file && !validImage(req.file))
      return res
        .status(400)
        .json({ error: "Image signature does not match its type." });
    const attributes = await ai.analyze(
      { title: i.title, description: i.description },
      req.file,
    );
    const pending = { ...i, owner: req.owner, attributes };
    const candidates = db
      .prepare(
        "SELECT id,owner,type,title,description,location,zone,time,details,attributes FROM items WHERE demo=0 AND type!=? AND owner!=? AND status='OPEN' ORDER BY id DESC",
      )
      .all(i.type, req.owner);
    const leads = [];
    for (const other of candidates) {
      const [lost, found] =
        i.type === "LOST" ? [pending, other] : [other, pending];
      const s = await ai.compare(signals(lost), signals(found));
      const score = Math.round(
        (s.visual + s.description + s.location + s.time) / 4,
      );
      if (score >= 65) {
        const questions = await ai.questions({
          details: found.details,
          attributes: found.attributes,
        });
        leads.push({ other, score, explanation: s.explanation, questions });
      }
    }
    const id = atomic(db, () => {
      const id = insertItem(db, {
        ...pending,
        mime: req.file?.mimetype,
        image: req.file?.buffer,
      });
      for (const l of leads) {
        if (
          db.prepare("SELECT status FROM items WHERE id=?").get(l.other.id)
            ?.status !== "OPEN"
        )
          continue;
        const mid = Number(
          db
            .prepare(
              "INSERT INTO matches(lost,found,score,explanation,questions) VALUES(?,?,?,?,?)",
            )
            .run(
              i.type === "LOST" ? id : l.other.id,
              i.type === "FOUND" ? id : l.other.id,
              l.score,
              l.explanation,
              JSON.stringify(l.questions),
            ).lastInsertRowid,
        );
        transition(db, mid, "DETECTED");
        for (const owner of [req.owner, l.other.owner])
          notify(db, owner, mid, "A potential match was detected.");
      }
      return id;
    });
    res.status(201).json({ id });
  });
  return r;
}
