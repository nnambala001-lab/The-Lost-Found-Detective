import { Router } from "express";
import { and, desc, eq, inArray, ne, notInArray, or } from "drizzle-orm";
import { z } from "zod";
import { atomic, notify, transition } from "../db/store.js";
import { startDemo } from "../db/seed.js";
import { events, items, matches, notices } from "../db/schema.js";
import { alias } from "drizzle-orm/pg-core";

const empty = z.object({}).strict();
const lostItems = alias(items, "lost_items");
const foundItems = alias(items, "found_items");

export function casesRouter(db, ai) {
  const router = Router();
  router.get("/matches", async (req, res) => {
    const rows = await db.select({
      id: matches.id,
      title: lostItems.title,
      score: matches.score,
      explanation: matches.explanation,
      state: matches.state,
      claimant: lostItems.owner,
      finder: foundItems.owner,
      demo: lostItems.demo,
      questions: matches.questions,
      details: foundItems.details,
      attributes: foundItems.attributes,
      name: foundItems.name,
      email: foundItems.email,
      ls: lostItems.status,
      fs: foundItems.status,
      lost: matches.lost,
      found: matches.found,
    }).from(matches)
      .innerJoin(lostItems, eq(matches.lost, lostItems.id))
      .innerJoin(foundItems, eq(matches.found, foundItems.id))
      .where(or(eq(lostItems.owner, req.owner), eq(foundItems.owner, req.owner)))
      .orderBy(desc(matches.id));

    const histories = rows.length
      ? await db.select({ match: events.match, state: events.state, at: events.at })
          .from(events).where(inArray(events.match, rows.map((row) => row.id)))
          .orderBy(events.id)
      : [];
    const historyByMatch = new Map();
    for (const event of histories) {
      const history = historyByMatch.get(event.match) || [];
      history.push({ state: event.state, at: event.at });
      historyByMatch.set(event.match, history);
    }

    res.json(rows.map((row) => ({
      id: row.id,
      title: row.title,
      score: row.score,
      explanation: row.explanation,
      state: row.state,
      demo: row.demo === 2,
      claimant: req.owner === row.claimant,
      questions: row.state === "VERIFYING" && req.owner === row.claimant ? row.questions : [],
      contact: ["VERIFIED", "RECOVERED"].includes(row.state) && req.owner === row.claimant
        ? { name: row.name, email: row.email }
        : null,
      events: historyByMatch.get(row.id) || [],
    })));
  });

  router.post("/demo", async (req, res) => {
    empty.parse(req.body);
    await startDemo(db, req.owner);
    res.sendStatus(201);
  });

  router.get("/notices", async (req, res) => {
    const rows = await db.select({ id: notices.id, message: notices.message, unread: notices.unread })
      .from(notices).where(eq(notices.owner, req.owner)).orderBy(desc(notices.id));
    res.json(rows);
  });

  router.post("/notices/read", async (req, res) => {
    empty.parse(req.body);
    await db.update(notices).set({ unread: false }).where(eq(notices.owner, req.owner));
    res.sendStatus(204);
  });

  router.post("/matches/:id/:action", async (req, res) => {
    const { id, action } = z.object({
      id: z.coerce.number().int().positive(),
      action: z.enum(["begin", "verify", "recover"]),
    }).parse(req.params);
    const [match] = await db.select({
      id: matches.id,
      lost: matches.lost,
      found: matches.found,
      state: matches.state,
      questions: matches.questions,
      claimant: lostItems.owner,
      finder: foundItems.owner,
      details: foundItems.details,
      attributes: foundItems.attributes,
      ls: lostItems.status,
      fs: foundItems.status,
      demo: lostItems.demo,
      name: foundItems.name,
      email: foundItems.email,
    }).from(matches)
      .innerJoin(lostItems, eq(matches.lost, lostItems.id))
      .innerJoin(foundItems, eq(matches.found, foundItems.id))
      .where(and(eq(matches.id, id), eq(lostItems.owner, req.owner)))
      .limit(1);
    if (!match) return res.sendStatus(404);

    const expected = { begin: "DETECTED", verify: "VERIFYING", recover: "VERIFIED" }[action];
    if (match.state !== expected || match.fs !== "OPEN" || match.ls !== "OPEN") {
      return res.status(409).json({ error: "Case is no longer eligible." });
    }

    let state;
    let reason;
    if (action === "verify") {
      const questions = match.questions;
      const { answers } = z.object({
        answers: z.array(z.string().trim().min(1).max(400)).length(questions.length),
      }).strict().parse(req.body);
      const result = match.demo === 2
        ? {
            decision: /^aj$/i.test(answers[0]) && /blue/i.test(answers[1]) && /star/i.test(answers[1])
              ? "VERIFIED"
              : "REJECTED",
            reason: "Answers checked against the fictional sample record.",
          }
        : await ai.verify({ details: match.details, attributes: match.attributes }, questions, answers);
      state = result.decision;
      reason = result.reason;
    } else {
      empty.parse(req.body);
      state = action === "begin" ? "VERIFYING" : "RECOVERED";
    }

    await atomic(db, async (tx) => {
      const [fresh] = await tx.select({ state: matches.state, ls: lostItems.status, fs: foundItems.status })
        .from(matches)
        .innerJoin(lostItems, eq(matches.lost, lostItems.id))
        .innerJoin(foundItems, eq(matches.found, foundItems.id))
        .where(eq(matches.id, id)).limit(1);
      if (!fresh || fresh.state !== expected || fresh.fs !== "OPEN" || fresh.ls !== "OPEN") {
        const error = new Error("Case is no longer eligible.");
        error.status = 409;
        throw error;
      }

      await transition(tx, id, state);
      if (state === "RECOVERED") {
        await tx.update(items).set({ status: "RECOVERED" })
          .where(inArray(items.id, [match.lost, match.found]));
        const competing = await tx.select({ id: matches.id }).from(matches).where(and(
          ne(matches.id, id),
          or(eq(matches.lost, match.lost), eq(matches.found, match.found)),
          notInArray(matches.state, ["REJECTED", "RECOVERED"]),
        ));
        for (const candidate of competing) await transition(tx, candidate.id, "REJECTED");
      }
      await notify(tx, match.claimant, id, `Case ${id}: ${state.toLowerCase()}.`);
      await notify(tx, match.finder, id, `Case ${id}: ${state.toLowerCase()}.`);
    });
    res.json({ state, reason });
  });
  return router;
}
