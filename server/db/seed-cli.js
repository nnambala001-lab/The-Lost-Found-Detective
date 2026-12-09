import "dotenv/config";
import { openStore } from "./store.js";
import { seed } from "./seed.js";
const db = openStore();
seed(db);
db.close();
