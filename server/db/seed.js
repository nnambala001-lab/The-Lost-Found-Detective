import { atomic, insertItem, notify, transition } from "./store.js";
const samples = [
  {
    type: "LOST",
    title: "Sony wireless headphones",
    location: "Central Library",
    zone: "Electronics",
    photo: "1.webp",
    details: "Initials AJ on the inside. A blue star sticker under the band.",
  },
  {
    type: "FOUND",
    title: "Yellow canvas backpack",
    location: "Union Station",
    zone: "Bags",
    photo: "2.webp",
    details: "Name tag reads M. Ortiz. Torn zipper pull on the front pocket.",
  },
  {
    type: "LOST",
    title: "Vintage film camera",
    location: "Riverside Park",
    zone: "Electronics",
    photo: "3.webp",
    details:
      "Red dot on the film advance lever. Strap stitched with RL in white thread.",
  },
  {
    type: "FOUND",
    title: "Steel water bottle",
    location: "North Quad",
    zone: "Accessories",
    photo: "4.webp",
    details: "Dent near the base. Faded cactus sticker half peeled off.",
  },
  {
    type: "LOST",
    title: "Brown leather wallet",
    location: "City Market",
    zone: "Accessories",
    photo: "5.webp",
    details:
      "Orange double stitching on the edges. Receipt from 3 Oak Street inside.",
  },
  {
    type: "FOUND",
    title: "Black over-ear headphones",
    location: "Central Library",
    zone: "Electronics",
    photo: "6.webp",
    details: "Initials AJ on the inside. A blue star sticker under the band.",
  },
  {
    type: "LOST",
    title: "Red compact umbrella",
    location: "Bus Terminal, Gate 4",
    zone: "Accessories",
    photo: "7.png",
    details:
      "Wooden handle with a carved bird. Label reads Harbor Hotel inside the sleeve.",
  },
  {
    type: "FOUND",
    title: "Silver house keys with green tag",
    location: "Community Gym",
    zone: "Keys",
    photo: "8.png",
    details: "Green plastic tag with GYM-22 written in marker. Three keys total.",
  },
  {
    type: "LOST",
    title: "Blue school backpack",
    location: "Greenfield Museum cloakroom",
    zone: "Bags",
    photo: "9.png",
    details: "Name written inside the lid in marker. Fox keychain on the zip.",
  },
  {
    type: "FOUND",
    title: "Gold wristwatch with brown strap",
    location: "City Market",
    zone: "Accessories",
    photo: "10.png",
    details:
      "Engraving on the back reads For Eli. Second hand is slightly bent.",
  },
];
function fixture(sample, index, owner, demo) {
  return {
    type: sample.type,
    title: sample.title,
    location: sample.location,
    zone: sample.zone,
    time: new Date(Date.now() - (index + 1) * 3600000).toISOString(),
    owner,
    demo,
    description: `${sample.title} reported near ${sample.location}.`,
    name: "Sample reporter",
    email: "finder@example.invalid",
    details: sample.details,
    attributes: { category: sample.zone },
    photo: `/evidence/${sample.photo}`,
  };
}
export function seed(db) {
  atomic(db, () =>
    samples.forEach((sample, index) => {
      const exists = db
        .prepare("SELECT id FROM items WHERE demo=1 AND title=? LIMIT 1")
        .get(sample.title);
      if (!exists) insertItem(db, fixture(sample, index, "fixture", 1));
    }),
  );
}
export function startDemo(db, owner) {
  if (db.prepare("SELECT owner FROM demo_sessions WHERE owner=?").get(owner))
    return;
  atomic(db, () => {
    db.prepare("INSERT INTO demo_sessions VALUES(?)").run(owner);
    const lost = insertItem(db, fixture(samples[0], 0, owner, 2)),
      found = insertItem(db, fixture(samples[5], 5, "sample-finder", 2));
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
