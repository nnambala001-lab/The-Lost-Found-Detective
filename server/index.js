import "dotenv/config";
import express from "express";
import path from "node:path";
import { openStore } from "./db/store.js";
import { seed } from "./db/seed.js";
import { createApp } from "./app.js";
const dev = process.argv.includes("--dev");
const db = openStore();
seed(db);
const app = createApp(db);
if (dev) {
  const { createServer } = await import("vite");
  const vite = await createServer({
    root: "client",
    configFile: "client/vite.config.js",
    server: {
      middlewareMode: true,
      allowedHosts: ["lost-found-ai-platform-58d3c9e20d7287e5.v0.build"],
    },
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static("dist"));
  app.get("/{*path}", (_r, res) =>
    res.sendFile(path.resolve("dist/index.html")),
  );
}
app.listen(Number(process.env.PORT) || (dev ? 3000 : 8080), "0.0.0.0");
