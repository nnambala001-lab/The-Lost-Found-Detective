import { createApp } from "../server/app.js";
import { seed } from "../server/db/seed.js";
import { openStore } from "../server/db/store.js";

const db = openStore();
await seed(db);
const app = createApp(db);

export default app;
