"use client";

import { m, useReducedMotion } from "framer-motion";
import { Plane, Shuffle } from "lucide-react";
import { useMemo, useState } from "react";

import { Button } from "@/components/ui";

import {
  WORLD_HEIGHT,
  WORLD_THEMES,
  WORLD_WIDTH,
  generateWorld,
  mulberry32,
  nextRandomTheme,
  randomSeed,
  wanderPath,
  type PetView,
  type WorldThemeId,
} from "../..";
import { MoodSprite } from "../MoodSprite";
import { WorldProps } from "./WorldProps";
import styles from "./PetWorld.module.css";

/** Seconds a pet takes to walk its whole wander loop once. */
const WANDER_SECONDS = 24;

/** Convert a world coordinate to a percentage of the stage (for CSS positioning). */
const pct = (value: number, total: number) => `${(value / total) * 100}%`;

/**
 * PetWorld is the pets' habitat: a procedurally generated landscape (see
 * `model/world.ts`) where every living companion strolls along its own seeded
 * route. The "Fly" button takes the whole party to a brand-new world — either a
 * chosen theme or a surprise one — by simply picking a fresh seed.
 *
 * The world lives in component state only (it is scenery, not user data), so
 * flying never touches the server. The first world uses a fixed seed so every
 * visit starts somewhere familiar.
 */
export function PetWorld({ pets }: { pets: readonly PetView[] }) {
  const reduceMotion = useReducedMotion();
  const [place, setPlace] = useState<{ seed: number; theme: WorldThemeId }>({ seed: 1, theme: "meadow" });
  const world = useMemo(() => generateWorld(place.seed, place.theme), [place]);

  /** Fly to a new world: a specific theme, or a random different one. */
  const fly = (theme?: WorldThemeId) => {
    const seed = randomSeed();
    setPlace({ seed, theme: theme ?? nextRandomTheme(place.theme, mulberry32(seed)) });
  };

  const gradientId = `pet-world-sky-${world.seed}`;

  return (
    <section aria-labelledby="pet-world-title" className={styles.section}>
      <div className={styles.header}>
        <div>
          <h2 id="pet-world-title" className={styles.title}>
            {world.theme.name}
          </h2>
          <p className={styles.blurb}>{world.theme.blurb}</p>
        </div>
        <Button icon={<Plane />} onClick={() => fly()}>
          Fly
        </Button>
      </div>

      <div className={styles.destinations} role="group" aria-label="Fly to a world">
        {WORLD_THEMES.map((theme) => (
          <button
            key={theme.id}
            type="button"
            className={styles.chip}
            aria-pressed={theme.id === place.theme}
            onClick={() => fly(theme.id)}
          >
            {theme.name.replace(" World", "")}
          </button>
        ))}
        <button
          type="button"
          className={styles.chip}
          onClick={() => fly(place.theme)}
          aria-label="Regenerate this world"
        >
          <Shuffle size={14} aria-hidden="true" />
        </button>
      </div>

      {/* Keyed by world so each flight replays a short "landing" fade-in. */}
      <m.div
        key={`${world.theme.id}-${world.seed}`}
        className={styles.stage}
        initial={reduceMotion ? false : { opacity: 0, scale: 0.98 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.5 }}
      >
        <svg
          className={styles.scene}
          viewBox={`0 0 ${WORLD_WIDTH} ${WORLD_HEIGHT}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={`${world.theme.name} landscape`}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={world.sky[0]} />
              <stop offset="1" stopColor={world.sky[1]} />
            </linearGradient>
          </defs>
          <rect width={WORLD_WIDTH} height={WORLD_HEIGHT} fill={`url(#${gradientId})`} />
          <circle cx={world.orb.x} cy={world.orb.y} r={world.orb.r} fill={world.orb.color} />
          {world.particles.map((p, i) => (
            <m.circle
              key={i}
              cx={p.x}
              cy={p.y}
              r={p.size}
              fill={world.particleColor}
              animate={reduceMotion ? undefined : { y: [0, -18, 0], opacity: [0.3, 1, 0.3] }}
              transition={{ duration: p.duration, delay: p.delay, repeat: Infinity, ease: "easeInOut" }}
            />
          ))}
          {world.terrain.map((layer, i) => (
            <path key={i} d={layer.path} fill={layer.fill} />
          ))}
          <WorldProps props={world.props} />
        </svg>

        {pets.map((pet) => {
          const path = wanderPath(world, pet.genome.seed);
          const left = path.x.map((x) => pct(x, WORLD_WIDTH));
          const top = path.y.map((y) => pct(y, WORLD_HEIGHT));
          return (
            // Wander positions are Framer Motion keyframes (percent of the stage).
            <m.div
              key={pet.id}
              className={styles.pet}
              data-testid="world-pet"
              initial={{ left: left[0], top: top[0] }}
              animate={reduceMotion ? undefined : { left, top }}
              transition={{ duration: WANDER_SECONDS, repeat: Infinity, ease: "easeInOut" }}
            >
              <MoodSprite
                sprite={pet.sprite}
                label={`${pet.name} exploring the ${world.theme.name}`}
                animation={pet.mood.animation}
                pixelSize={4}
              />
              <span className={styles.name}>{pet.name}</span>
            </m.div>
          );
        })}
      </m.div>
    </section>
  );
}
