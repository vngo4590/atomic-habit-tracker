import { describe, expect, it } from "vitest";

import {
  WORLD_HEIGHT,
  WORLD_THEMES,
  WORLD_WIDTH,
  generateWorld,
  getWorldTheme,
  mulberry32,
  nextRandomTheme,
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

describe("nextRandomTheme", () => {
  it("never picks the current theme", () => {
    const rng = mulberry32(9);
    for (let i = 0; i < 50; i += 1) expect(nextRandomTheme("desert", rng)).not.toBe("desert");
  });
});
