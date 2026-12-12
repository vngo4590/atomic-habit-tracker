/**
 * Pet personalities, Sims-style.
 *
 * Every pet gets a small, random-but-repeatable set of traits plus ONE core
 * ambition (a life goal). Both are a pure function of the pet's genome seed,
 * so nothing new is stored in the database: the same pet always has the same
 * personality on every device.
 *
 * Traits nudge what a pet chooses to do in the world (see `ecosystem.ts`) and
 * what it says to other pets. The ambition is the long-term goal the pet keeps
 * working towards while it roams.
 */

import { deriveSeed, mulberry32 } from "./genome";

/** Every trait a pet can be born with. */
export type TraitId =
  | "chatty"
  | "shy"
  | "foodie"
  | "lazy"
  | "active"
  | "playful"
  | "grumpy"
  | "romantic"
  | "loner"
  | "neat"
  | "brave"
  | "curious";

/** The needs a pet must keep topped up (see `ecosystem.ts`). */
export type NeedId = "hunger" | "thirst" | "energy" | "fun" | "social" | "bladder" | "love" | "hygiene";

export interface Trait {
  id: TraitId;
  label: string;
  /** How much faster (>1) or slower (<1) each need drains for this trait. */
  decay?: Partial<Record<NeedId, number>>;
  /** Traits that can never appear together (e.g. chatty + shy). */
  opposite?: TraitId;
}

export const TRAITS: readonly Trait[] = [
  { id: "chatty", label: "Chatty", decay: { social: 1.6 }, opposite: "shy" },
  { id: "shy", label: "Shy", decay: { social: 0.6 }, opposite: "chatty" },
  { id: "foodie", label: "Foodie", decay: { hunger: 1.5 } },
  { id: "lazy", label: "Lazy", decay: { energy: 1.5, fun: 0.8 }, opposite: "active" },
  { id: "active", label: "Active", decay: { energy: 0.7, fun: 1.3 }, opposite: "lazy" },
  { id: "playful", label: "Playful", decay: { fun: 1.6 } },
  { id: "grumpy", label: "Grumpy", decay: { social: 0.8 } },
  { id: "romantic", label: "Romantic", decay: { love: 1.7 }, opposite: "loner" },
  { id: "loner", label: "Loner", decay: { social: 0.5, love: 0.7 }, opposite: "romantic" },
  { id: "neat", label: "Neat", decay: { hygiene: 1.6 } },
  { id: "brave", label: "Brave" },
  { id: "curious", label: "Curious", decay: { fun: 1.2 } },
];

export type AmbitionId = "master-hunter" | "socialite" | "explorer" | "gourmet" | "soulmate" | "zen-master";

export interface Ambition {
  id: AmbitionId;
  label: string;
  /** What the pet is trying to do, in plain words. */
  goal: string;
  /** How many matching actions complete the ambition. */
  target: number;
}

export const AMBITIONS: readonly Ambition[] = [
  { id: "master-hunter", label: "Master Hunter", goal: "Catch critters", target: 20 },
  { id: "socialite", label: "Socialite", goal: "Chat with friends", target: 30 },
  { id: "explorer", label: "Explorer", goal: "Visit every corner", target: 25 },
  { id: "gourmet", label: "Gourmet", goal: "Taste fruit", target: 25 },
  { id: "soulmate", label: "Soulmate", goal: "Share hugs", target: 15 },
  { id: "zen-master", label: "Zen Master", goal: "Nap peacefully", target: 15 },
];

export interface Personality {
  traits: Trait[];
  ambition: Ambition;
}

/** Number of traits every pet is born with. */
export const TRAIT_COUNT = 3;

/** Derive a pet's personality from its genome seed. Pure and deterministic. */
export function personalityFor(seed: number): Personality {
  const rng = mulberry32(deriveSeed(seed, "personality"));
  const traits: Trait[] = [];
  const pool = [...TRAITS];
  while (traits.length < TRAIT_COUNT && pool.length > 0) {
    const pick = pool.splice(Math.floor(rng() * pool.length), 1)[0];
    if (traits.some((t) => t.opposite === pick.id)) continue;
    traits.push(pick);
  }
  const ambition = AMBITIONS[Math.floor(rng() * AMBITIONS.length)];
  return { traits, ambition };
}

export function hasTrait(personality: Personality, id: TraitId): boolean {
  return personality.traits.some((t) => t.id === id);
}

/** Combined decay multiplier for a need across all of a pet's traits. */
export function decayMultiplier(personality: Personality, need: NeedId): number {
  return personality.traits.reduce((m, t) => m * (t.decay?.[need] ?? 1), 1);
}
