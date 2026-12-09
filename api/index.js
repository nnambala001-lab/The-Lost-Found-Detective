import { openStore } from "../server/db/store.js";
import { seed } from "../server/db/seed.js";
import { createApp } from "../server/app.js";

let app;
function getApp() {
  if (!app) {
    const db = openStore();
    seed(db);
    app = createApp(db);
  }
  return app;
}

export default function handler(req, res) {
  return getApp()(req, res);
}
