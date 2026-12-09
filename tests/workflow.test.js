import { beforeEach, afterEach, it, expect, vi } from "vitest";
import request from "supertest";
import { createTestStore } from "./test-db.js";
import { createApp } from "../server/app.js";
import { seed } from "../server/db/seed.js";
let db, app, lost, found, outsider, ai, closeStore;
const payload = {
  type: "FOUND",
  title: "Blue bag",
  description: "Canvas bag by the entrance",
  zone: "Campus",
  location: "South library",
  time: "2025-01-01T09:00:00.000Z",
  name: "Fictional Finder",
  email: "finder@example.invalid",
  details: "Hidden initials KJ and an owl patch",
};
const post = (a, path, body = {}) =>
  a
    .post("/api/" + path)
    .set("X-Case-Action", "desk")
    .send(body);
beforeEach(async () => {
  const store = await createTestStore();
  db = store.db;
  closeStore = store.close;
  ai = {
    analyze: vi.fn().mockResolvedValue({ colors: ["blue"] }),
    compare: vi
      .fn()
      .mockResolvedValue({
        visual: 80,
        description: 80,
        location: 80,
        time: 80,
        explanation: "Same time and place.",
      }),
    questions: vi.fn().mockResolvedValue(["Which initials?", "What animal?"]),
    verify: vi
      .fn()
      .mockResolvedValue({ decision: "VERIFIED", reason: "Evidence agrees." }),
  };
  app = createApp(db, ai);
  [lost, found, outsider] = [1, 2, 3].map(() => request.agent(app));
});
afterEach(async () => closeStore());
it("serves health and seeds six records idempotently", async () => {
  await seed(db);
  await seed(db);
  expect((await request(app).get("/api/health")).body).toEqual({
    status: "ok",
  });
  expect((await lost.get("/api/items")).body).toHaveLength(6);
});
it("rejects cross-origin simple mutations, extra fields and invalid email", async () => {
  expect((await lost.post("/api/items").send(payload)).status).toBe(403);
  for (const extra of [{ email: "nope" }, { owner: "other" }])
    expect((await post(lost, "items", { ...payload, ...extra })).status).toBe(
      400,
    );
  expect(ai.analyze).not.toHaveBeenCalled();
});
it("rejects forged image MIME", async () => {
  const res = await found
    .post("/api/items")
    .set("X-Case-Action", "desk")
    .field(payload)
    .attach("image", Buffer.from("not an image"), {
      filename: "a.png",
      contentType: "image/png",
    });
  expect(res.status).toBe(400);
});
async function pair() {
  expect((await post(found, "items", payload)).status).toBe(201);
  expect(
    (
      await post(lost, "items", {
        ...payload,
        type: "LOST",
        email: "owner@example.invalid",
      })
    ).status,
  ).toBe(201);
}
it("isolates reports, contacts, notices and protected transitions", async () => {
  await pair();
  const list = (await outsider.get("/api/items")).body;
  expect(list).toHaveLength(2);
  expect(JSON.stringify(list)).not.toMatch(/@|KJ/);
  expect((await outsider.get("/api/matches")).body).toEqual([]);
  expect((await outsider.get("/api/notices")).body).toEqual([]);
  expect((await post(outsider, "matches/1/begin")).status).toBe(404);
  expect((await post(found, "matches/1/begin")).status).toBe(404);
  expect((await post(lost, "matches/1/recover")).status).toBe(409);
  expect((await lost.get("/api/matches")).body[0].contact).toBeNull();
  expect((await post(lost, "matches/1/begin")).body.state).toBe("VERIFYING");
  expect(
    (await post(lost, "matches/1/verify", { answers: ["one"] })).status,
  ).toBe(400);
  expect(
    (await post(lost, "matches/1/verify", { answers: ["KJ", "owl"] })).body
      .state,
  ).toBe("VERIFIED");
  expect((await lost.get("/api/matches")).body[0].contact.email).toBe(
    payload.email,
  );
  expect((await post(lost, "matches/1/recover")).body.state).toBe("RECOVERED");
  expect(
    (await lost.get("/api/items")).body.every((i) => i.status === "RECOVERED"),
  ).toBe(true);
  expect((await post(lost, "matches/1/recover")).status).toBe(409);
});
it("never releases a rejected claim", async () => {
  ai.verify.mockResolvedValue({
    decision: "REJECTED",
    reason: "Not supported",
  });
  await pair();
  await post(lost, "matches/1/begin");
  await post(lost, "matches/1/verify", { answers: ["a", "b"] });
  expect((await post(lost, "matches/1/recover")).status).toBe(409);
  expect((await lost.get("/api/matches")).body[0].contact).toBeNull();
});
it("does not save matches below threshold", async () => {
  ai.compare.mockResolvedValue({
    visual: 64,
    description: 64,
    time: 64,
    location: 64,
    explanation: "weak",
  });
  await pair();
  expect((await lost.get("/api/matches")).body).toEqual([]);
  expect(ai.questions).not.toHaveBeenCalled();
});
it("sample investigations are private, repeatable and never call live AI", async () => {
  await post(lost, "demo");
  await post(lost, "demo");
  expect((await lost.get("/api/matches")).body).toHaveLength(1);
  expect((await outsider.get("/api/items")).body).toEqual([]);
  expect(ai.verify).not.toHaveBeenCalled();
});
