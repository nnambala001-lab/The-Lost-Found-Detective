import { atomic, insertItem, notify, transition } from "./store.js";
const files = [
  ["LOST", "Sony wireless headphones", "Central Library", "Electronics"],
  ["FOUND", "Yellow canvas backpack", "Union Station", "Bags"],
  ["LOST", "Vintage film camera", "Riverside Park", "Electronics"],
  ["FOUND", "Steel water bottle", "North Quad", "Accessories"],
  ["LOST", "Brown leather wallet", "City Market", "Accessories"],
  ["FOUND", "Black over-ear headphones", "Central Library", "Electronics"],
];
function fixture(index, owner, demo) {
  const [type, title, location, zone] = files[index];
  return {
    type,
    title,
    location,
    zone,
    time: new Date(Date.now() - (index + 1) * 3600000).toISOString(),
    owner,
    demo,
    description: `${title} reported near ${location}.`,
    name: "Sample reporter",
    email: "finder@example.invalid",
    details: "Initials AJ on the inside. A blue star sticker under the band.",
    attributes: { category: zone },
    photo: `/evidence/${index + 1}.webp`,
  };
}
export function seed(db) {
  if (!db.prepare("SELECT id FROM items WHERE demo=1 LIMIT 1").get())
    atomic(db, () =>
      files.forEach((_, i) => insertItem(db, fixture(i, "fixture", 1))),
    );
}
export function startDemo(db, owner) {
  if (db.prepare("SELECT owner FROM demo_sessions WHERE owner=?").get(owner))
    return;
  atomic(db, () => {
    db.prepare("INSERT INTO demo_sessions VALUES(?)").run(owner);
    const lost = insertItem(db, fixture(0, owner, 2)),
      found = insertItem(db, fixture(5, "sample-finder", 2));
    const id = Number(
      db
        .prepare(
          "INSERT INTO matches(lost,found,score,explanation,questions) VALUES(?,?,?,?,?)",
        )
        .run(
          lost,
          found,
          94,
          "Both reports describe black over-ear headphones at Central Library on the same day.",
          JSON.stringify([
            "What initials are inside the band?",
            "Describe the sticker beneath the band.",
          ]),
        ).lastInsertRowid,
    );
    transition(db, id, "DETECTED");
    notify(db, owner, id, "A sample headphone match is ready for review.");
  });
}
