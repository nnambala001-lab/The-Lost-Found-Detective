import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { randomBytes, createHash } from "node:crypto";
import { ZodError } from "zod";
import { itemsRouter } from "./routes/items.js";
import { casesRouter } from "./routes/cases.js";
import { agent } from "./services/agent.js";
export function createApp(db, ai = agent) {
  const app = express();
  app.disable("x-powered-by");
  if (process.env.VERCEL) app.set("trust proxy", 1);
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: { "img-src": ["'self'", "blob:", "data:"] },
      },
    }),
  );
  app.get("/api/health", (_q, r) => r.json({ status: "ok" }));
  app.use("/api", express.json({ limit: "12kb" }), (req, res, next) => {
    res.set("Cache-Control", "private, no-store");
    if (req.method !== "GET" && req.headers["x-case-action"] !== "desk")
      return res.sendStatus(403);
    const secure =
      process.env.NODE_ENV === "production" ||
      req.headers["x-forwarded-proto"] === "https";
    let key = (req.headers.cookie || "").match(
      /(?:^|; )case_access=([a-f0-9]{64})(?:;|$)/,
    )?.[1];
    if (!key) {
      key = randomBytes(32).toString("hex");
      res.cookie("case_access", key, {
        httpOnly: true,
        sameSite: secure ? "none" : "lax",
        secure,
        path: "/",
        maxAge: 30 * 86400000,
      });
    }
    req.owner = createHash("sha256").update(key).digest("hex");
    next();
  });
  app.use(
    "/api",
    rateLimit({
      windowMs: 60000,
      limit: 12,
      skip: (r) => r.method === "GET",
      standardHeaders: "draft-7",
      legacyHeaders: false,
      message: { error: "Too many actions. Try again in a minute." },
    }),
  );
  app.use("/api/items", itemsRouter(db, ai));
  app.use("/api", casesRouter(db, ai));
  app.use("/api", (_q, r) => r.sendStatus(404));
  app.use((err, _req, res, _next) => {
    const status =
      err instanceof ZodError ||
      err.name === "MulterError" ||
      err.message === "Unsupported image type"
        ? 400
        : err.status || 500;
    res
      .status(status)
      .json({
        error:
          status === 503
            ? err.message
            : status === 400
              ? "Invalid report, answers or image. Check field lengths, date and file format."
              : "Request could not be completed.",
      });
  });
  return app;
}
