import { groundYAt, type EcosystemState, type World } from "../..";

/**
 * The ecosystem's living resources drawn as chunky pixel art inside the world
 * SVG: fruit trees, the pond, the toilet bush and wild critters.
 */
export function EcosystemLayer({ world, eco }: { world: World; eco: EcosystemState }) {
  const pondY = groundYAt(world, eco.pond.x + eco.pond.width / 2);
  const bushY = groundYAt(world, eco.bush.x);
  return (
    <g data-testid="ecosystem-layer">
      <g role="img" aria-label="Pond">
        <rect x={eco.pond.x} y={pondY - 10} width={eco.pond.width} height={20} fill="hsl(205 70% 45%)" />
        <rect x={eco.pond.x + 10} y={pondY - 10} width={eco.pond.width - 20} height={5} fill="hsl(200 80% 70%)" />
      </g>
      <g role="img" aria-label="Bush">
        <rect x={eco.bush.x - 20} y={bushY - 20} width={40} height={20} fill="hsl(130 40% 30%)" />
        <rect x={eco.bush.x - 10} y={bushY - 30} width={20} height={10} fill="hsl(130 40% 36%)" />
      </g>
      {eco.trees.map((tree) => {
        const y = groundYAt(world, tree.x);
        return (
          <g key={tree.id} data-testid="fruit-tree" data-fruit={tree.fruit}>
            <rect x={tree.x - 5} y={y - 40} width={10} height={40} fill="hsl(25 45% 28%)" />
            <rect x={tree.x - 30} y={y - 80} width={60} height={40} fill="hsl(120 45% 32%)" />
            <rect x={tree.x - 20} y={y - 95} width={40} height={15} fill="hsl(120 45% 38%)" />
            {Array.from({ length: tree.fruit }, (_, i) => (
              <rect key={i} x={tree.x - 22 + i * 13} y={y - 62 + (i % 2) * 10} width={7} height={7} fill="hsl(0 75% 52%)" />
            ))}
          </g>
        );
      })}
      {eco.critters.map((c) => {
        const y = groundYAt(world, c.x);
        return (
          <g key={c.id} data-testid="critter">
            <rect x={c.x - 8} y={y - 10} width={16} height={10} fill={`hsl(${c.hue} 45% 55%)`} />
            <rect x={c.x + (c.dir === 1 ? 4 : -8)} y={y - 14} width={4} height={4} fill={`hsl(${c.hue} 45% 40%)`} />
          </g>
        );
      })}
    </g>
  );
}
