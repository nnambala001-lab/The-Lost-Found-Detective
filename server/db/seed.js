import { demoSessions, matches } from "./schema.js";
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
    time: new Date(Date.now() - (index + 1) * 3600000),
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

export async function seed(db) {
  await atomic(db, async (tx) => {
    const [seedLock] = await tx.insert(demoSessions)
      .values({ owner: "__public_seed__" })
      .onConflictDoNothing()
      .returning({ owner: demoSessions.owner });
    if (!seedLock) return;
    for (let index = 0; index < files.length; index += 1) {
      await insertItem(tx, fixture(index, "fixture", 1));
    }
  });
}

export async function startDemo(db, owner) {
  await atomic(db, async (tx) => {
    const [session] = await tx.insert(demoSessions)
      .values({ owner })
      .onConflictDoNothing()
      .returning({ owner: demoSessions.owner });
    if (!session) return;

    const lost = await insertItem(tx, fixture(0, owner, 2));
    const found = await insertItem(tx, fixture(5, "sample-finder", 2));
    const [match] = await tx.insert(matches).values({
      lost,
      found,
      score: 94,
      explanation: "Both reports describe black over-ear headphones at Central Library on the same day.",
      questions: [
        "What initials are inside the band?",
        "Describe the sticker beneath the band.",
      ],
      state: "DETECTED",
    }).returning({ id: matches.id });
    await transition(tx, match.id, "DETECTED");
    await notify(tx, owner, match.id, "A sample headphone match is ready for review.");
  });
}
