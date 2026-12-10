/**
 * world.ts — procedurally generated worlds for the pet habitat.
 *
 * Plain-language summary:
 *   Pets no longer just sit on cards: they live in a little landscape. Every
 *   world is grown from two inputs — a `seed` number and a `theme` (meadow,
 *   metal, fantasy, ...) — exactly like pets are grown from their genome. The
 *   same (seed, theme) always rebuilds the same sky, hills, props and sparkles,
 *   so a world can be shared or revisited just by remembering its seed.
 *
 *   "Flying" to a new world simply means picking a new seed (and optionally a
 *   new theme) and regenerating. Nothing here touches React, the DOM or I/O.
 *
 * Coordinates: everything is in a fixed 1000 x 500 "world unit" box that the UI
 * scales to fit (an SVG viewBox), so the model never cares about screen size.
 */

import { deriveSeed, mulberry32, randInt, randRange } from "./genome";

/** Size of the virtual world canvas (SVG viewBox units). */
export const WORLD_WIDTH = 1000;
export const WORLD_HEIGHT = 500;

/** The kinds of world a user can fly to. A union so UI/data can't drift. */
export type WorldThemeId = "meadow" | "metal" | "fantasy" | "ocean" | "desert" | "cosmic";

/** Decorative objects scattered on the ground. Each theme picks from its own set. */
export type PropKind =
  | "tree"
  | "flower"
  | "gear"
  | "pylon"
  | "crystal"
  | "mushroom"
  | "coral"
  | "shell"
  | "cactus"
  | "rock"
  | "beacon";

/** Floating ambient particles (pollen, sparks, fireflies, bubbles, ...). */
export type ParticleKind = "dot" | "spark" | "bubble" | "star";

/** Everything a theme needs to colour and populate a world. */
export interface WorldTheme {
  id: WorldThemeId;
  /** Display name, e.g. "Metal World". */
  name: string;
  /** One-line flavour text shown when you land. */
  blurb: string;
  /** Base hue (0-360) the palette is built around; the seed nudges it slightly. */
  hue: number;
  /** Saturation (%) of the palette — metal is grey, fantasy is vivid. */
  saturation: number;
  /** Whether the sky is dark (night/space) so the UI can pick a readable label colour. */
  night: boolean;
  /** Props this world may scatter on its terrain. */
  props: readonly PropKind[];
  /** The ambient particle style. */
  particle: ParticleKind;
}

/** The registry of themes. Hues are spread so each world reads differently. */
export const WORLD_THEMES: readonly WorldTheme[] = [
  {
    id: "meadow",
    name: "Meadow World",
    blurb: "Rolling green hills, soft pollen and a lazy afternoon sun.",
    hue: 110,
    saturation: 45,
    night: false,
    props: ["tree", "flower", "rock"],
    particle: "dot",
  },
  {
    id: "metal",
    name: "Metal World",
    blurb: "Clanking gears, humming pylons and sparks in the air.",
    hue: 210,
    saturation: 10,
    night: false,
    props: ["gear", "pylon", "rock"],
    particle: "spark",
  },
  {
    id: "fantasy",
    name: "Fantasy World",
    blurb: "Glowing crystals and giant mushrooms under a violet dusk.",
    hue: 285,
    saturation: 55,
    night: true,
    props: ["crystal", "mushroom", "tree"],
    particle: "star",
  },
  {
    id: "ocean",
    name: "Ocean World",
    blurb: "A sunken reef where coral sways and bubbles drift upward.",
    hue: 195,
    saturation: 60,
    night: false,
    props: ["coral", "shell", "rock"],
    particle: "bubble",
  },
  {
    id: "desert",
    name: "Desert World",
    blurb: "Warm dunes, stubborn cacti and a shimmering horizon.",
    hue: 38,
    saturation: 60,
    night: false,
    props: ["cactus", "rock"],
    particle: "dot",
  },
  {
    id: "cosmic",
    name: "Cosmic World",
    blurb: "A tiny moon drifting through space, dotted with beacons.",
    hue: 240,
    saturation: 35,
    night: true,
    props: ["beacon", "crystal", "rock"],
    particle: "star",
  },
] as const;

const THEME_BY_ID = new Map<WorldThemeId, WorldTheme>(WORLD_THEMES.map((t) => [t.id, t]));

/** Narrowing guard for stored/user-provided theme ids. */
export function isWorldThemeId(value: unknown): value is WorldThemeId {
  return typeof value === "string" && THEME_BY_ID.has(value as WorldThemeId);
}

/** Resolve a theme id, falling back to the meadow for unknown values. */
export function getWorldTheme(id: string | null | undefined): WorldTheme {
  return isWorldThemeId(id) ? THEME_BY_ID.get(id)! : THEME_BY_ID.get("meadow")!;
}

/** A filled terrain band (back hills are lighter, the front ground darkest). */
export interface TerrainLayer {
  /** SVG path `d` attribute for the closed shape. */
  path: string;
  fill: string;
}

/** One decorative object placed on the ground. */
export interface WorldProp {
  kind: PropKind;
  x: number;
  /** Ground y at this x — the prop's base sits here. */
  y: number;
  /** Uniform scale (roughly 0.6-1.4). */
  scale: number;
  /** Primary fill colour. */
  color: string;
}

/** One ambient particle with its own drift timing. */
export interface WorldParticle {
  x: number;
  y: number;
  /** Radius in world units. */
  size: number;
  /** Seconds for one drift loop. */
  duration: number;
  /** Seconds before the loop starts, so particles don't move in lockstep. */
  delay: number;
}

/** A fully generated, render-ready world. */
export interface World {
  seed: number;
  theme: WorldTheme;
  /** Two sky colours, top to bottom. */
  sky: [string, string];
  /** The sun/moon position and colour. */
  orb: { x: number; y: number; r: number; color: string };
  /** Back-to-front terrain bands. The last one is the walkable ground. */
  terrain: TerrainLayer[];
  props: WorldProp[];
  particles: WorldParticle[];
  particleColor: string;
  /** Height of the walkable ground at evenly spaced x samples (for pet placement). */
  groundSamples: number[];
}

/** Horizontal spacing between terrain samples, in world units. */
const SAMPLE_STEP = 25;

/** Vertical pixel-grid size: terrain heights snap to multiples of this. */
export const PIXEL = 10;

const hsl = (h: number, s: number, l: number) =>
  `hsl(${Math.round(((h % 360) + 360) % 360)} ${Math.round(s)}% ${Math.round(l)}%)`;

/**
 * Build a smooth hill line by summing a few seeded sine waves. Returns the y
 * value at every SAMPLE_STEP across the world width.
 */
function hillSamples(rng: () => number, baseY: number, amplitude: number): number[] {
  const waves = [0, 1, 2].map((i) => ({
    freq: randRange(rng, 0.5, 1.5) * (i + 1),
    phase: randRange(rng, 0, Math.PI * 2),
    amp: amplitude / (i + 1),
  }));
  const samples: number[] = [];
  for (let x = 0; x <= WORLD_WIDTH; x += SAMPLE_STEP) {
    const t = (x / WORLD_WIDTH) * Math.PI * 2;
    const y = waves.reduce((sum, w) => sum + Math.sin(t * w.freq + w.phase) * w.amp, baseY);
    // Snap to the pixel grid so hills read as chunky RPG tiles.
    samples.push(Math.round(y / PIXEL) * PIXEL);
  }
  return samples;
}

/** Turn hill samples into a closed, stair-stepped (pixel-art) SVG path. */
function samplesToPath(samples: number[]): string {
  const line = samples
    .map((y, i) => `L${i * SAMPLE_STEP} ${y} L${Math.min((i + 1) * SAMPLE_STEP, WORLD_WIDTH)} ${y}`)
    .join(" ");
  return `M0 ${WORLD_HEIGHT} ${line} L${WORLD_WIDTH} ${WORLD_HEIGHT} Z`;
}

/** Ground height at any x: the top of the pixel tile column under it. */
export function groundYAt(world: World, x: number): number {
  const clamped = Math.min(Math.max(x, 0), WORLD_WIDTH);
  const i = Math.min(Math.floor(clamped / SAMPLE_STEP), world.groundSamples.length - 1);
  return world.groundSamples[i];
}

/** A soft two-stop daytime sky: a light tint at the top fading to near-white. */
function daySky(skyHue: number, sat: number): [string, string] {
  return [hsl(skyHue, Math.max(sat, 30), 80), hsl(skyHue, Math.max(sat, 20), 93)];
}

/**
 * Generate a complete world from a seed and theme. Pure and deterministic:
 * calling it twice with the same arguments yields deep-equal results.
 */
export function generateWorld(seed: number, themeId: WorldThemeId): World {
  const theme = getWorldTheme(themeId);
  const rng = mulberry32(deriveSeed(seed, `world:${theme.id}`));
  // The seed shifts the hue a little so two meadows still feel different.
  const hue = theme.hue + randInt(rng, -15, 15);
  const sat = theme.saturation;

  const sky: [string, string] = theme.night
    ? [hsl(hue, sat, 12), hsl(hue + 30, sat, 28)]
    : // Daytime skies stay in the natural blue range (a warm haze for the
      // desert) instead of offsetting the ground hue, which produced purple
      // oceans and green deserts.
      daySky(theme.id === "desert" ? 40 : 205 + (hue - theme.hue), sat);

  const orb = {
    x: randInt(rng, 120, 880),
    y: randInt(rng, 60, 140),
    r: randInt(rng, 26, 46),
    color: theme.night ? hsl(hue + 180, 30, 90) : hsl(48, 90, 70),
  };

  // Three bands: far (light), middle, and the walkable front ground (darkest).
  const bands = [
    { baseY: 260, amp: 50, light: theme.night ? 24 : 70 },
    { baseY: 320, amp: 35, light: theme.night ? 30 : 55 },
    { baseY: 390, amp: 20, light: theme.night ? 36 : 42 },
  ];
  const sampleSets = bands.map((b) => hillSamples(rng, b.baseY, b.amp));
  const terrain = bands.map((b, i) => ({
    path: samplesToPath(sampleSets[i]),
    fill: hsl(hue, sat, b.light),
  }));
  const groundSamples = sampleSets[sampleSets.length - 1];

  const partial = { groundSamples } as World;
  const propCount = randInt(rng, 5, 9);
  const props: WorldProp[] = [];
  for (let i = 0; i < propCount; i += 1) {
    // Spread props across evenly sized slots with jitter so they rarely overlap.
    const slot = WORLD_WIDTH / propCount;
    const x = Math.round(slot * i + randRange(rng, slot * 0.15, slot * 0.85));
    props.push({
      kind: theme.props[randInt(rng, 0, theme.props.length - 1)],
      x,
      y: Math.round(groundYAt(partial, x)),
      scale: Math.round(randRange(rng, 0.6, 1.4) * 100) / 100,
      color: hsl(hue + randInt(rng, -60, 60), Math.max(sat, 25), theme.night ? 60 : 40),
    });
  }

  const particles: WorldParticle[] = Array.from({ length: randInt(rng, 14, 22) }, () => ({
    x: randInt(rng, 0, WORLD_WIDTH),
    y: randInt(rng, 20, 360),
    size: Math.round(randRange(rng, 1.5, 4) * 10) / 10,
    duration: Math.round(randRange(rng, 4, 10) * 10) / 10,
    delay: Math.round(randRange(rng, 0, 4) * 10) / 10,
  }));

  return {
    seed,
    theme,
    sky,
    orb,
    terrain,
    props,
    particles,
    particleColor: theme.night ? hsl(hue + 180, 60, 85) : hsl(hue + 30, 70, 96),
    groundSamples,
  };
}

/**
 * A pet's wandering route: a loop of ground points it strolls between. Seeded
 * by both the pet and the world so each pet has its own path in each world,
 * and the loop returns to its start so the animation repeats seamlessly.
 */
export function wanderPath(world: World, petSeed: number, stops = 4): { x: number[]; y: number[] } {
  const rng = mulberry32(deriveSeed(petSeed, `wander:${world.theme.id}:${world.seed}`));
  const margin = 60;
  const xs = Array.from({ length: stops }, () => randInt(rng, margin, WORLD_WIDTH - margin));
  xs.push(xs[0]);
  return { x: xs, y: xs.map((x) => Math.round(groundYAt(world, x))) };
}

/** Pick a different theme than the current one (for "fly somewhere new"). */
export function nextRandomTheme(current: WorldThemeId, rng: () => number): WorldThemeId {
  const others = WORLD_THEMES.filter((t) => t.id !== current);
  return others[Math.floor(rng() * others.length)].id;
}
