import { openStore } from "../server/db/store.js";
import { seed } from "../server/db/seed.js";
import { createApp } from "../server/app.js";
const db = openStore(process.env.DB_PATH || "/tmp/tracework.db");
seed(db);
export default createApp(db);
