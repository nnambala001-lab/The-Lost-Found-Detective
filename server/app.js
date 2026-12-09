import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import { ZodError } from "zod";
import { authRouter, requireAuth, resolveSession } from "./routes/auth.js";
import { itemsRouter } from "./routes/items.js";
import { casesRouter } from "./routes/cases.js";
import { agent } from "./services/agent.js";
export function createApp(db, ai = agent) {
  const app = express();
  app.disable("x-powered-by");
  app.set("trust proxy", 1);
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
    next();
  });
  app.use(
    "/api",
    rateLimit({
      windowMs: 60000,
      limit: 30,
      skip: (r) => r.method === "GET",
      standardHeaders: "draft-7",
      legacyHeaders: false,
      message: { error: "Too many actions. Try again in a minute." },
    }),
  );
  app.use("/api", resolveSession(db));
  app.use("/api/auth", authRouter(db));
  app.use("/api/items", requireAuth, itemsRouter(db, ai));
  app.use("/api", requireAuth, casesRouter(db, ai));
  app.use("/api", (_q, r) => r.sendStatus(404));
  app.use((err, _req, res, _next) => {
    const status =
      err instanceof ZodError ||
      err.name === "MulterError" ||
      err.message === "Unsupported image type"
        ? 400
        : err.status || 500;
    const detail =
      err instanceof ZodError
        ? err.issues[0]?.message ||
          "Please fill in all required fields with valid values."
        : null;
    res.status(status).json({
      error:
        status === 503
          ? err.message
          : status === 400
            ? detail && err instanceof ZodError
              ? `Invalid input: ${detail}`
              : "Invalid report, answers or image. Check field lengths, date and file format."
            : "Request could not be completed.",
    });
  });
  return app;
}
