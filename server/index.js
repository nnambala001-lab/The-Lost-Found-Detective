import "./load-env.js";
import path from "node:path";
import express from "express";
import { openStore } from "./db/store.js";
import { seed } from "./db/seed.js";
import { createApp } from "./app.js";

const dev = process.argv.includes("--dev");
const db = openStore();
await seed(db);
const app = createApp(db);

if (dev) {
  const { createServer } = await import("vite");
  const vite = await createServer({
    root: "client",
    configFile: "client/vite.config.js",
    server: {
      middlewareMode: true,
      allowedHosts: [".v0.build"],
    },
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static("dist"));
  app.get("/{*path}", (_req, res) => res.sendFile(path.resolve("dist/index.html")));
}

app.listen(Number(process.env.PORT) || (dev ? 3000 : 8080), "0.0.0.0");
