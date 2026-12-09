import { Router } from "express";
import { z } from "zod";
import { atomic, notify, transition } from "../db/store.js";
import { startDemo } from "../db/seed.js";
const empty = z.object({}).strict();
const joined = `SELECT m.*,l.owner AS claimant,f.owner AS finder,f.details,f.attributes,f.name,f.email,l.title,l.demo,l.status AS ls,f.status AS fs FROM matches m JOIN items l ON l.id=m.lost JOIN items f ON f.id=m.found`;
export function casesRouter(db, ai) {
  const r = Router();
  r.get("/matches", (req, res) =>
    res.json(
      db
        .prepare(joined + " WHERE l.owner=? OR f.owner=? ORDER BY m.id DESC")
        .all(req.owner, req.owner)
        .map((m) => ({
          id: m.id,
          title: m.title,
          score: m.score,
          explanation: m.explanation,
          state: m.state,
          demo: m.demo === 2,
          claimant: req.owner === m.claimant,
          questions:
            m.state === "VERIFYING" && req.owner === m.claimant
              ? JSON.parse(m.questions)
              : [],
          contact:
            ["VERIFIED", "RECOVERED"].includes(m.state) &&
            req.owner === m.claimant
              ? { name: m.name, email: m.email }
              : null,
          events: db
            .prepare("SELECT state,at FROM events WHERE match=? ORDER BY id")
            .all(m.id),
        })),
    ),
  );
  r.post("/demo", (req, res) => {
    empty.parse(req.body);
    startDemo(db, req.owner);
    res.sendStatus(201);
  });
  r.get("/notices", (req, res) =>
    res.json(
      db
        .prepare(
          "SELECT id,message,unread FROM notices WHERE owner=? ORDER BY id DESC",
        )
        .all(req.owner),
    ),
  );
  r.post("/notices/read", (req, res) => {
    empty.parse(req.body);
    db.prepare("UPDATE notices SET unread=0 WHERE owner=?").run(req.owner);
    res.sendStatus(204);
  });
  r.post("/matches/:id/:action", async (req, res) => {
    const { id, action } = z
      .object({
        id: z.coerce.number().int().positive(),
        action: z.enum(["begin", "verify", "recover"]),
      })
      .parse(req.params);
    const m = db
      .prepare(joined + " WHERE m.id=? AND l.owner=?")
      .get(id, req.owner);
    if (!m) return res.sendStatus(404);
    const expected = {
      begin: "DETECTED",
      verify: "VERIFYING",
      recover: "VERIFIED",
    }[action];
    if (m.state !== expected || m.fs !== "OPEN" || m.ls !== "OPEN")
      return res.status(409).json({ error: "Case is no longer eligible." });
    let state, reason;
    if (action === "verify") {
      const questions = JSON.parse(m.questions);
      const { answers } = z
        .object({
          answers: z
            .array(z.string().trim().min(1).max(400))
            .length(questions.length),
        })
        .strict()
        .parse(req.body);
      const result =
        m.demo === 2
          ? {
              decision:
                /^aj$/i.test(answers[0]) &&
                /blue/i.test(answers[1]) &&
                /star/i.test(answers[1])
                  ? "VERIFIED"
                  : "REJECTED",
              reason: "Answers checked against the fictional sample record.",
            }
          : await ai.verify(
              { details: m.details, attributes: JSON.parse(m.attributes) },
              questions,
              answers,
            );
      state = result.decision;
      reason = result.reason;
    } else {
      empty.parse(req.body);
      state = action === "begin" ? "VERIFYING" : "RECOVERED";
    }
    const fresh = db.prepare(joined + " WHERE m.id=?").get(id);
    if (fresh.state !== expected || fresh.fs !== "OPEN" || fresh.ls !== "OPEN")
      return res.sendStatus(409);
    atomic(db, () => {
      transition(db, id, state);
      if (state === "RECOVERED") {
        db.prepare("UPDATE items SET status='RECOVERED' WHERE id IN (?,?)").run(
          m.lost,
          m.found,
        );
        const competing = db
          .prepare(
            "SELECT id FROM matches WHERE id!=? AND (lost=? OR found=?) AND state NOT IN ('REJECTED','RECOVERED')",
          )
          .all(id, m.lost, m.found);
        for (const c of competing) transition(db, c.id, "REJECTED");
      }
      for (const owner of [m.claimant, m.finder])
        notify(db, owner, id, `Case ${id}: ${state.toLowerCase()}.`);
    });
    res.json({ state, reason });
  });
  return r;
}
