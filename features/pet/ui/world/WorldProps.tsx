import type { WorldProp } from "../..";

/**
 * Draws one decorative world prop as a tiny SVG group. Each shape is anchored
 * at its base (0, 0) and scaled, so the generator only has to supply a ground
 * point, a scale and a colour. Shapes are deliberately simple and flat to match
 * the pets' pixel-art style.
 */
function PropShape({ kind, color }: { kind: WorldProp["kind"]; color: string }) {
  switch (kind) {
    case "tree":
      return (
        <>
          <rect x={-4} y={-30} width={8} height={30} fill="hsl(28 40% 30%)" />
          <circle cx={0} cy={-42} r={20} fill={color} />
        </>
      );
    case "flower":
      return (
        <>
          <rect x={-1} y={-14} width={2} height={14} fill="hsl(120 40% 30%)" />
          <circle cx={0} cy={-16} r={5} fill={color} />
        </>
      );
    case "gear":
      return (
        <>
          <circle cx={0} cy={-18} r={18} fill={color} strokeDasharray="6 4" stroke={color} strokeWidth={8} />
          <circle cx={0} cy={-18} r={6} fill="hsl(0 0% 20%)" />
        </>
      );
    case "pylon":
      return <polygon points="-10,0 10,0 2,-60 -2,-60" fill={color} />;
    case "crystal":
      return <polygon points="0,-40 10,-14 0,0 -10,-14" fill={color} opacity={0.85} />;
    case "mushroom":
      return (
        <>
          <rect x={-4} y={-18} width={8} height={18} fill="hsl(40 30% 85%)" />
          <ellipse cx={0} cy={-20} rx={16} ry={10} fill={color} />
        </>
      );
    case "coral":
      return <path d="M0 0 V-30 M0 -18 L-10 -28 M0 -12 L9 -24" stroke={color} strokeWidth={5} strokeLinecap="round" fill="none" />;
    case "shell":
      return <path d="M-10 0 A10 10 0 0 1 10 0 Z" fill={color} />;
    case "cactus":
      return (
        <>
          <rect x={-5} y={-36} width={10} height={36} rx={5} fill={color} />
          <rect x={-15} y={-26} width={8} height={14} rx={4} fill={color} />
        </>
      );
    case "beacon":
      return (
        <>
          <rect x={-2} y={-30} width={4} height={30} fill="hsl(0 0% 70%)" />
          <circle cx={0} cy={-32} r={5} fill={color} />
        </>
      );
    case "rock":
    default:
      return <ellipse cx={0} cy={-5} rx={12} ry={7} fill={color} opacity={0.8} />;
  }
}

export function WorldProps({ props }: { props: readonly WorldProp[] }) {
  return (
    <g aria-hidden="true">
      {props.map((prop, i) => (
        <g key={i} transform={`translate(${prop.x} ${prop.y}) scale(${prop.scale})`}>
          <PropShape kind={prop.kind} color={prop.color} />
        </g>
      ))}
    </g>
  );
}
