import { describe, expect, it } from "vitest";

import {
  WORLD_HEIGHT,
  WORLD_THEMES,
  WORLD_WIDTH,
  generateWorld,
  getWorldTheme,
  groundYAt,
  mulberry32,
  nextRandomTheme,
  wanderPath,
} from "../..";

/**
 * The pet habitat is grown from (seed, theme). These tests pin the promises the
 * UI relies on: worlds are reproducible, each theme is distinct, everything sits
 * inside the canvas, and pets walk on the ground in a seamless loop.
 */
describe("generateWorld", () => {
  it("rebuilds the exact same world from the same seed and theme", () => {
    expect(generateWorld(42, "metal")).toEqual(generateWorld(42, "metal"));
  });

  it("produces a different world for a different seed", () => {
    expect(generateWorld(1, "meadow").terrain).not.toEqual(generateWorld(2, "meadow").terrain);
  });

  it.each(WORLD_THEMES.map((t) => t.id))("builds a valid %s world inside the canvas", (id) => {
    const world = generateWorld(7, id);
    expect(world.theme.id).toBe(id);
    expect(world.terrain).toHaveLength(3);
    for (const prop of world.props) {
      expect(world.theme.props).toContain(prop.kind);
      expect(prop.x).toBeGreaterThanOrEqual(0);
      expect(prop.x).toBeLessThanOrEqual(WORLD_WIDTH);
      expect(prop.y).toBeLessThanOrEqual(WORLD_HEIGHT);
    }
  });

  it("falls back to the meadow for an unknown theme id", () => {
    expect(getWorldTheme("lava").id).toBe("meadow");
  });
});

describe("wanderPath", () => {
  it("keeps pets on the ground and loops back to the start", () => {
    const world = generateWorld(3, "fantasy");
    const path = wanderPath(world, 12345);
    expect(path.x[0]).toBe(path.x[path.x.length - 1]);
    path.x.forEach((x, i) => expect(path.y[i]).toBe(Math.round(groundYAt(world, x))));
  });

  it("gives different pets different routes", () => {
    const world = generateWorld(3, "ocean");
    expect(wanderPath(world, 1).x).not.toEqual(wanderPath(world, 2).x);
  });
});

describe("nextRandomTheme", () => {
  it("never picks the current theme", () => {
    const rng = mulberry32(9);
    for (let i = 0; i < 50; i += 1) expect(nextRandomTheme("desert", rng)).not.toBe("desert");
  });
});
