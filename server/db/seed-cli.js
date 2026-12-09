import "../load-env.js";
import { openStore, closeStore } from "./store.js";
import { seed } from "./seed.js";

const db = openStore();
try {
  await seed(db);
} finally {
  await closeStore();
}
