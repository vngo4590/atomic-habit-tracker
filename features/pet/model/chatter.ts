/**
 * Pet chatter: the little random things pets say to each other (and
 * themselves) while living in the world. Lines are picked by a seeded RNG and
 * flavoured by the speaker's traits, so a grumpy pet sounds grumpy and a
 * foodie keeps talking about fruit.
 */

import type { Personality, TraitId } from "./personality";

const GENERIC = [
  "Nice weather, huh?",
  "Did you see that critter?",
  "I had the weirdest dream.",
  "Race you to the tree!",
  "What's your goal in life?",
  "I like your spots.",
  "Have you tried the water here?",
  "This world feels new.",
];

const BY_TRAIT: Partial<Record<TraitId, string[]>> = {
  chatty: ["And then, and then...", "Let me tell you a story!", "Guess what happened today!"],
  shy: ["Oh... hi.", "Um, nice to see you.", "..."],
  foodie: ["Is that fruit ripe yet?", "I could eat a whole tree.", "Snack break?"],
  lazy: ["Five more minutes...", "Walking is overrated.", "Nap later?"],
  active: ["Let's go explore!", "I ran ten laps already!", "Can't sit still!"],
  playful: ["Tag, you're it!", "Wanna play?", "Hehe, catch me!"],
  grumpy: ["Hmph.", "Leave me alone.", "Too bright today."],
  romantic: ["You look lovely today.", "Want a hug?", "My heart goes boop."],
  loner: ["I'll be over there.", "Quiet is nice.", "Mm."],
  neat: ["Mind the mud!", "I just had a bath.", "So messy here..."],
  brave: ["I'm not scared of anything!", "Bet I can catch the big one.", "Follow me!"],
  curious: ["What's over that hill?", "Why is the sky that colour?", "Ooh, what's this?"],
};

/** Replies the listener may give, based on how well they get along. */
const FRIENDLY_REPLY = ["Haha, totally!", "Same!", "You're the best.", "Ooh, tell me more!"];
const COLD_REPLY = ["Whatever.", "If you say so.", "Hmm."];

/** Things a pet says when it does something by itself. */
export const SOLO_LINES = {
  eat: ["Yum!", "Crunchy fruit!", "Delicious."],
  drink: ["Ahh, refreshing.", "*slurp*"],
  hunt: ["Gotcha!", "Caught one!"],
  sleep: ["Zzz...", "*snore*"],
  toilet: ["Excuse me...", "Brb!"],
  bathe: ["Splish splash!", "Squeaky clean."],
  play: ["Wheee!", "So fun!"],
} as const;

function pick<T>(rng: () => number, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length)];
}

/** An opening line for a conversation, flavoured by one of the speaker's traits. */
export function openingLine(personality: Personality, rng: () => number): string {
  const trait = pick(rng, personality.traits);
  const flavoured = BY_TRAIT[trait.id];
  return flavoured && rng() < 0.6 ? pick(rng, flavoured) : pick(rng, GENERIC);
}

/** A reply that depends on the listener's affinity toward the speaker. */
export function replyLine(affinity: number, personality: Personality, rng: () => number): string {
  const grumpy = personality.traits.some((t) => t.id === "grumpy");
  return affinity < 0 || (grumpy && rng() < 0.5) ? pick(rng, COLD_REPLY) : pick(rng, FRIENDLY_REPLY);
}

export function soloLine(kind: keyof typeof SOLO_LINES, rng: () => number): string {
  return pick(rng, SOLO_LINES[kind]);
}
