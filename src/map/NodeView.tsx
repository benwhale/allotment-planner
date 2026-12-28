/** Draws scene nodes as SVG. Each one is memoised, so only nodes that changed are drawn again. */
import { memo, useId } from 'react';
import { ArtLayers, paintCss } from '../art';
import type { Vec } from '../domain/geometry';
import { DROP_PATH, waterline } from '../ui/icons/drop';
import { drillsOf, drillTones } from './drills';
import { NAME_PX, PAD_PX, PLATE_PX, type PlacedLabel } from './labels';
import { shapePath } from './outline';
import { drawnCm, type PlantPaths, plantPaths, ringCm } from './plants';
import { isShadow, jitter } from './scene';
import type {
  ArtNode,
  CustomNode,
  MapTurn,
  MarkNode,
  Moisture,
  PathNode,
  PlantsNode,
  ShapeNode,
} from './types';

/** A plant is drawn on its own from this width on screen. Below it, its row is a line. */
export const PLANT_MIN_PX = 12;
/** The dashes of a ring need more room than that to be read as one. */
export const RING_MIN_PX = 26;

type WorldNode = ShapeNode | PathNode | PlantsNode | ArtNode | CustomNode;

/** Whether a node is drawn in full at this zoom. */
export function isDetailedAt(node: WorldNode, zoom: number): boolean {
  if (node.type === 'shape' || node.type === 'path') return zoom >= (node.minZoom ?? 0);
  if (node.type !== 'plants') return true;
  const { look, isPlain } = node;
  if (isPlain) return false;
  return look.planned ? ringCm(look) * zoom >= RING_MIN_PX : drawnCm(look) * zoom >= PLANT_MIN_PX;
}

/** Knows nothing of the zoom, so that zooming does not draw everything again. */
export const WorldNodeView = memo(function WorldNodeView({
  node,
  isDetailed,
  turn,
  plotClip,
}: {
  node: WorldNode;
  isDetailed: boolean;
  turn: MapTurn;
  /** The id of the clip that keeps a shadow on the plot. */
  plotClip: string;
}) {
  switch (node.type) {
    case 'custom':
      return <g className={node.className}>{node.content}</g>;
    case 'plants':
      return <Plants node={node} isDetailed={isDetailed} turn={turn} />;
    case 'art': {
      const art = 'layers' in node.art ? node.art : node.art[turn];
      // A plant or a tree stays upright as it is seen. A built thing lies as its footprint does.
      const spin = node.turnDeg ?? -turn;
      return (
        <g
          className={node.className}
          opacity={node.opacity}
          transform={`translate(${node.at.x} ${node.at.y}) rotate(${spin}) scale(${node.widthCm / art.box[2]})`}
        >
          <ArtLayers art={art} />
        </g>
      );
    }
    case 'shape':
    case 'path': {
      if (!isDetailed) return null;
      const hasLine = node.keyLine || node.stroke !== undefined;
      // `opacity` makes the browser composite the shape on its own, so it is kept for shapes whose
      // stroke would otherwise show through their fill.
      const opacity = hasLine ? { opacity: node.opacity } : { fillOpacity: node.opacity };
      const path = (
        <path
          className={[node.keyLine && 'map-key', node.className].filter(Boolean).join(' ')}
          d={node.type === 'path' ? node.d : shapePath(node.shape, node.cornerCm)}
          fill={node.fill ?? 'none'}
          stroke={node.stroke}
          strokeWidth={node.strokePx ?? node.strokeCm}
          strokeLinejoin="round"
          strokeLinecap={node.dashPx ? 'butt' : 'round'}
          strokeDasharray={node.dashPx?.join(' ')}
          vectorEffect={node.strokePx === undefined ? undefined : 'non-scaling-stroke'}
          {...opacity}
          transform={
            node.type === 'shape' && node.offset
              ? `translate(${asSeen(node.offset, turn)})`
              : undefined
          }
        />
      );
      return isShadow(node) ? <g clipPath={`url(#${plotClip})`}>{path}</g> : path;
    }
  }
});

/** A step on the screen as a step on the plot, for a map that is turned. */
function asSeen({ x, y }: Vec, turn: MapTurn): string {
  const steps: Record<MapTurn, [number, number]> = {
    0: [x, y],
    90: [y, -x],
    180: [-x, -y],
    270: [-y, x],
  };
  return steps[turn].join(' ');
}

// ── Plants ───────────────────────────────────────────────────────────────────

function Plants({
  node: { look, at, turnDeg, soil },
  isDetailed,
  turn,
}: {
  node: PlantsNode;
  isDetailed: boolean;
  turn: MapTurn;
}) {
  const soilClip = useId();
  const place = `translate(${at.x} ${at.y})`;
  if (!isDetailed) {
    // As wide as the plants are when they are drawn, so that zooming in only adds to the picture.
    const row = { ...look, plantCm: drawnCm(look) };
    const { isDotted, lines, lineCm, dashes, dashCm } = drillsOf(row, soil);
    const [deep, pale] = drillTones(look);
    return (
      <g
        transform={`${place} rotate(${turnDeg})`}
        fill="none"
        strokeLinecap="round"
        data-plants={look.planned ? 'planned-drills' : 'drills'}
      >
        {/* What is only planned has none, and is inked in once it is in the ground. */}
        {lines && <path d={lines} stroke={paintCss(deep, look.colour)} strokeWidth={lineCm} />}
        <path
          d={dashes}
          stroke={paintCss(pale, look.colour)}
          strokeWidth={dashCm}
          strokeLinecap={isDotted ? 'round' : 'butt'}
        />
      </g>
    );
  }
  if (look.planned) {
    const r = ringCm(look) / 2;
    return (
      <path
        className="map-planned"
        transform={`${place} rotate(${turnDeg})`}
        d={look.positions.map((p) => shapePath({ type: 'circle', cx: p.x, cy: p.y, r })).join('')}
        data-plants="planned"
      />
    );
  }
  const { earth, plants } = plantPaths(look, turnDeg + turn, (n) => jitter(look.seed, n));
  // The plants of a turned bed still stand upright on the screen.
  const upright = `rotate(${-turnDeg - turn}) scale(${look.spreadCm / 100})`;
  return (
    <g transform={`${place} rotate(${turnDeg})`} data-plants="glyphs">
      {earth.length > 0 && (
        <g clipPath={`url(#${soilClip})`}>
          <clipPath id={soilClip}>
            <path d={shapePath(soil)} />
          </clipPath>
          <Paths transform={upright} paths={earth} />
        </g>
      )}
      <Paths transform={upright} paths={plants} />
    </g>
  );
}

const Paths = ({ transform, paths }: { transform: string; paths: PlantPaths['plants'] }) => (
  <g transform={transform}>
    {paths.map((path, i) => (
      // biome-ignore lint/suspicious/noArrayIndexKey: the paths of a planting are a fixed list
      <path key={i} {...path} />
    ))}
  </g>
);

// ── Plates ───────────────────────────────────────────────────────────────────

/** From the top of a plate down to the line that the name stands on. */
const BASELINE_PX = 14.9;
const DROP_PX = PLATE_PX * 0.76;

/** A name on its plate, and the square at its end. `at` is in the space of the enclosing group. */
export const LabelView = memo(function LabelView({
  placed: { at, leanDeg, name, moisture },
  zoom,
  isDashed = false,
}: {
  placed: PlacedLabel;
  zoom: number;
  isDashed?: boolean;
}) {
  const text = name && {
    // Along the plate if it lies level, and from its foot upwards if it stands.
    transform: name.isUp
      ? `translate(${BASELINE_PX} ${(moisture ? PLATE_PX : 0) + name.widthPx - PAD_PX}) rotate(-90)`
      : `translate(${PAD_PX} ${BASELINE_PX})`,
  };
  const plate = name && {
    y: name.isUp && moisture ? PLATE_PX : 0,
    width: name.isUp ? PLATE_PX : name.widthPx,
    height: name.isUp ? name.widthPx : PLATE_PX,
  };
  return (
    <g
      className="map-label"
      transform={`translate(${at.x} ${at.y}) rotate(${leanDeg}) scale(${1 / zoom})`}
      data-water={moisture}
    >
      {plate && (
        <rect
          className="map-plate map-key"
          {...(isDashed && { strokeDasharray: '3 2' })}
          {...plate}
        />
      )}
      {text && (
        <text className="map-name" fontSize={NAME_PX} {...text}>
          {name.text}
        </text>
      )}
      {moisture && (
        <g transform={name && !name.isUp ? `translate(${name.widthPx} 0)` : undefined}>
          <rect className="map-water map-key" width={PLATE_PX} height={PLATE_PX} />
          <Drop moisture={moisture} leanDeg={leanDeg} />
        </g>
      )}
    </g>
  );
});

/** How full the drop is: the same four levels as in the lists (src/ui/Water.tsx). */
const fills: Record<Moisture, number> = { wet: 1, fine: 2 / 3, soon: 1 / 3, today: 0 };

/** The drop hangs straight down whichever way its bed lies. */
function Drop({ moisture, leanDeg }: { moisture: Moisture; leanDeg: number }) {
  const middle = PLATE_PX / 2;
  const upright = leanDeg === 0 ? '' : `rotate(${-leanDeg} ${middle} ${middle}) `;
  const inset = (PLATE_PX - DROP_PX) / 2;
  return (
    <g
      className="map-drop"
      transform={`${upright}translate(${inset} ${inset}) scale(${DROP_PX / 24})`}
    >
      <path className="map-drop-water" d={water[moisture]} />
      <path className="map-drop-edge" d={DROP_PATH} />
    </g>
  );
}

const water = Object.fromEntries(
  Object.entries(fills).map(([level, fill]) => [level, dropBelow(waterline(fill))]),
) as Record<Moisture, string>;

/** The part of the drop that lies below a height in its box, as a path. */
function dropBelow(top: number): string {
  const [tip, middle, foot] = [3, 12, 22.5];
  if (top >= foot) return '';
  // The left side from the tip down: the curve of DROP_PATH, then a quarter of its round foot.
  const side: Vec[] = [];
  for (let i = 0; i <= 16; i++) {
    const t = i / 16;
    const [a, b, c, d] = [(1 - t) ** 3, 3 * (1 - t) ** 2 * t, 3 * (1 - t) * t ** 2, t ** 3];
    side.push({ x: (a + b) * middle + (c + d) * 5, y: (a + b) * tip + c * 11 + d * 15.5 });
  }
  for (let i = 1; i <= 8; i++) {
    const angle = (i / 8) * (Math.PI / 2);
    side.push({ x: middle - 7 * Math.cos(angle), y: 15.5 + 7 * Math.sin(angle) });
  }
  const first = side.findIndex((p) => p.y >= top);
  const [above, below] = [side[Math.max(0, first - 1)] as Vec, side[first] as Vec];
  const share = below.y === above.y ? 0 : Math.max(0, (top - above.y) / (below.y - above.y));
  const edge = { x: above.x + (below.x - above.x) * share, y: Math.max(tip, top) };
  const left = [edge, ...side.slice(first)];
  const right = [...left].reverse().map((p) => ({ x: 24 - p.x, y: p.y }));
  return `M${[...left, ...right].map((p) => `${p.x.toFixed(2)} ${p.y.toFixed(2)}`).join('L')}Z`;
}

export const MarkView = memo(function MarkView({
  node,
  at,
  zoom,
}: {
  node: MarkNode;
  at: Vec;
  zoom: number;
}) {
  return (
    <g className={node.className} transform={`translate(${at.x} ${at.y}) scale(${1 / zoom})`}>
      {node.content}
    </g>
  );
});
