import { type ReactNode, useState } from 'react';
import { Card } from '@/ui/Card';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { fitPlants, spacingOf, supportName, supportPieces } from '../../domain/spacing';
import { SupportSchema } from '../../domain/types';
import { type Glyph as GlyphInfo, STAGES, type Stage, stageName } from '../core/glyph';
import { placingOf } from '../core/sketch';
import { groundId, variantId } from '../core/variants';
import { glyphFor, glyphs } from '../glyphs';
import { ArtLayers, ArtStyle } from '../react/ArtLayers';
import { Glyph, GlyphSymbols } from '../react/Glyph';
import { GroundPaths, TextureDefs, textureFill } from '../react/Textures';
import { drawStructure, type StructureLook, WALK_IN_KINDS } from '../structures';
import { paintCss, type Theme, type TokenColour } from '../style';
import { drawSupport, type SupportKind } from '../supports';
import {
  type BedGround,
  bedGround,
  coverTexture,
  type Ground,
  surfaceGround,
  TEXTURE_KEYS,
  type TextureKey,
  textures,
} from '../textures';
import { CANOPY_STATES, canopyName, drawCanopy } from '../trees/canopy';
import { bedPlan } from './bed-plan';
import { grownStages, SAMPLE_CROPS } from './sample-crops';

/** Until a theme is picked here, the page keeps the one that the app is using. */
const THEME_CHOICES = [
  { value: 'app', label: 'As set' },
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
  { value: 'sun', label: 'Bright sun' },
] as const satisfies { value: Theme | 'app'; label: string }[];

const SOILS: { paint: TokenColour; name: string }[] = [
  { paint: 'soilWet', name: 'Wet soil' },
  { paint: 'soil', name: 'Soil' },
  { paint: 'soilDry', name: 'Dry soil' },
];

/** The name of a stage as a caption says it after the plant's name: "Leek, ready". */
const said = (glyph: GlyphInfo, stage: Stage) => stageName(stage, glyph.lastStage).toLowerCase();

/** How the plants of a sample bed are set out, in words. */
const spacing = (glyph: GlyphInfo) =>
  glyph.rowCm ? `at ${glyph.rowCm} cm apart` : 'sown broadcast';

/**
 * A strip of bed with the plant at its usual spacing, drawn the way the map draws a planting:
 * shared symbols, with the ground under every plant before any plant.
 */
export function BedStrip({ glyph, stage }: { glyph: GlyphInfo; stage: Stage }) {
  const { size, widthCm, heightCm, spots } = bedPlan(glyph);
  const id = `bed-${glyph.key}-${stage}`;
  const place = (spot: (typeof spots)[number]) => ({
    x: spot.x - size / 2,
    y: spot.y - size / 2,
    width: size,
    height: size,
  });
  return (
    <svg
      viewBox={`0 0 ${widthCm} ${heightCm}`}
      className="block w-full bg-(--map-soil)"
      role="img"
      aria-label={`${glyph.name}, ${said(glyph, stage)}: a bed ${spacing(glyph)}`}
    >
      <defs>
        <GlyphSymbols id={id} glyph={glyph.key} stage={stage} sizeCm={size} seed={100} />
      </defs>
      <g data-bed="ground">
        {spots.map((spot) => (
          <use
            key={`${spot.x} ${spot.y}`}
            href={`#${groundId(variantId(id, spot.variant))}`}
            {...place(spot)}
          />
        ))}
      </g>
      <g data-bed="plants">
        {spots.map((spot) => (
          <use
            key={`${spot.x} ${spot.y}`}
            href={`#${variantId(id, spot.variant)}`}
            {...place(spot)}
          />
        ))}
      </g>
    </svg>
  );
}

export function GlyphCard({ glyph }: { glyph: GlyphInfo }) {
  return (
    <div data-glyph={glyph.key}>
      <Card>
        <h3 className="text-lead">{glyph.name}</h3>
        <p className="text-small text-ink-muted">{glyph.examples}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {STAGES.map((stage) => (
            <figure key={stage} className="m-0 flex-none">
              <Glyph
                glyph={glyph.key}
                stage={stage}
                size={120}
                label={`${glyph.name}, ${said(glyph, stage)}`}
              />
              <figcaption className="mt-1 flex items-center gap-2 text-small">
                <Glyph glyph={glyph.key} stage={stage} size={16} />
                {stage} {stageName(stage, glyph.lastStage)}
              </figcaption>
            </figure>
          ))}
        </div>
        <p className="mt-2 text-small">
          A bed {spacing(glyph)}: young, mature, then {said(glyph, 4)}.
        </p>
        <div className="mt-1 grid gap-1">
          <BedStrip glyph={glyph} stage={2} />
          <BedStrip glyph={glyph} stage={3} />
          <BedStrip glyph={glyph} stage={4} />
        </div>
      </Card>
    </div>
  );
}

/** Every glyph at list size on the darkest, the usual and the palest ground it will meet. */
function SmallSizes({ all }: { all: GlyphInfo[] }) {
  return (
    <div className="grid gap-6 md:grid-cols-3" data-art="small-sizes">
      {SOILS.map((soil) => (
        <Card key={soil.paint}>
          <h3 className="text-lead">{soil.name}</h3>
          <ul className="m-0 mt-2 grid list-none gap-1 p-0">
            {all.map((glyph) => (
              <li key={glyph.key} className="flex items-center gap-2 text-small">
                <span
                  className="flex flex-none items-center gap-px p-1"
                  style={{ background: paintCss(soil.paint) }}
                >
                  {STAGES.map((stage) => (
                    <Glyph key={stage} glyph={glyph.key} stage={stage} size={16} ground="none" />
                  ))}
                  <span className="w-1" />
                  {STAGES.map((stage) => (
                    <Glyph key={stage} glyph={glyph.key} stage={stage} size={28} ground="none" />
                  ))}
                </span>
                {glyph.name}
              </li>
            ))}
          </ul>
        </Card>
      ))}
    </div>
  );
}

/**
 * One archetype serves many crops, and the crop's own colour tells them apart. Each is shown
 * mature and at its last stage, which has to read whatever the colour: a courgette and a
 * gooseberry are as green as their leaves.
 */
function CropColours() {
  return (
    <div
      className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-3 gap-y-5"
      data-art="crop-colours"
    >
      {SAMPLE_CROPS.map((crop) => {
        const glyph = glyphFor(crop.glyph);
        const stages = grownStages(crop);
        return (
          <figure key={crop.name} className="m-0" data-crop={crop.name}>
            <div className="flex items-end gap-1">
              {stages.map((stage) => (
                <Glyph
                  key={stage}
                  glyph={crop.glyph}
                  stage={stage}
                  size={56}
                  accent={crop.colour}
                  label={`${crop.name}, ${said(glyph, stage)}`}
                />
              ))}
              {stages.map((stage) => (
                <Glyph
                  key={stage}
                  glyph={crop.glyph}
                  stage={stage}
                  size={16}
                  accent={crop.colour}
                />
              ))}
            </div>
            <figcaption className="mt-1 text-small">
              {crop.name}: {stages.map((stage) => said(glyph, stage)).join(', then ')}
            </figcaption>
          </figure>
        );
      })}
    </div>
  );
}

const COVERS: readonly TextureKey[] = ['fleece', 'mesh', 'glass'];

/** A piece of ground `widthCm` across, drawn as the map draws it. */
function Patch({
  ground,
  over,
  widthCm,
  label,
}: {
  ground: Ground;
  over?: TextureKey | undefined;
  widthCm: number;
  label: string;
}) {
  const heightCm = widthCm * 0.6;
  const d = `M0 0H${widthCm}V${heightCm}H0z`;
  return (
    <svg
      viewBox={`0 0 ${widthCm} ${heightCm}`}
      className="block w-full"
      role="img"
      aria-label={label}
    >
      <GroundPaths d={d} ground={ground} />
      {over && <path d={d} fill={textureFill(over)} />}
    </svg>
  );
}

/** Each texture close to and from further off. A cover is shown over soil, as it is used. */
function Textures() {
  return (
    <div
      className="grid grid-cols-[repeat(auto-fill,minmax(10rem,1fr))] gap-x-3 gap-y-5"
      data-art="textures"
    >
      {TEXTURE_KEYS.map((key) => {
        const { name, base } = textures[key];
        const isCover = COVERS.includes(key);
        const ground: Ground = isCover ? surfaceGround('soil') : { base, marks: [key] };
        return (
          <figure key={key} className="m-0" data-texture={key}>
            <div className="grid grid-cols-2 gap-1">
              {[120, 400].map((widthCm) => (
                <Patch
                  key={widthCm}
                  ground={ground}
                  over={isCover ? key : undefined}
                  widthCm={widthCm}
                  label={`${name}, ${widthCm / 100} m across`}
                />
              ))}
            </div>
            <figcaption className="mt-1 text-small">{name}</figcaption>
          </figure>
        );
      })}
    </div>
  );
}

const BED_STATES: { name: string; look: BedGround; cover?: 'fleece' | 'mesh' | 'cloche' }[] = [
  { name: 'Bare', look: {} },
  { name: 'Manured', look: { manured: true } },
  { name: 'Weedy', look: { weedy: true } },
  { name: 'Compost mulch', look: { mulch: 'compost' } },
  { name: 'Straw mulch, weedy', look: { mulch: 'straw', weedy: true } },
  { name: 'Woodchip mulch', look: { mulch: 'woodchip' } },
  { name: 'Membrane', look: { mulch: 'membrane' } },
  { name: 'Under fleece', look: {}, cover: 'fleece' },
  { name: 'Under mesh', look: {}, cover: 'mesh' },
  { name: 'Under a cloche', look: {}, cover: 'cloche' },
];
const WATER = [
  { moisture: 'wet', name: 'wet' },
  { moisture: 'fine', name: 'fine' },
  { moisture: 'today', name: 'water today' },
] as const;

/** What a bed's ground says: its tone is its water and its marks are its condition. */
function BedStates() {
  return (
    <ul className="m-0 grid list-none gap-3 p-0 md:grid-cols-2" data-art="bed-states">
      {BED_STATES.map(({ name, look, cover }) => (
        <li key={name}>
          <div className="grid grid-cols-3 gap-1">
            {WATER.map((water) => (
              <Patch
                key={water.moisture}
                ground={bedGround({ ...look, moisture: water.moisture })}
                over={cover && coverTexture(cover)}
                widthCm={200}
                label={`${name}, ${water.name}`}
              />
            ))}
          </div>
          <p className="mt-1 text-small">{name}: wet, fine, then to water today.</p>
        </li>
      ))}
    </ul>
  );
}

const rect = (w: number, h: number, rotationDeg = 0) =>
  ({ type: 'rect', x: 0, y: 0, w, h, rotationDeg }) as const;
const round = (r: number) => ({ type: 'circle', cx: 0, cy: 0, r }) as const;
const butt = (levelL: number) => ({ capacityL: 200, levelL });

const STRUCTURES: { name: string; look: StructureLook }[] = [
  { name: 'Shed', look: { kind: 'shed', shape: rect(240, 180) } },
  { name: 'Shed, turned', look: { kind: 'shed', shape: rect(180, 240, 20) } },
  { name: 'Greenhouse', look: { kind: 'greenhouse', shape: rect(250, 190) } },
  { name: 'Polytunnel', look: { kind: 'polytunnel', shape: rect(300, 500) } },
  { name: 'Fruit cage', look: { kind: 'fruitcage', shape: rect(300, 400) } },
  { name: 'Compost bays', look: { kind: 'compost', shape: rect(360, 120) } },
  { name: 'Cold frame', look: { kind: 'coldframe', shape: rect(130, 65) } },
  { name: 'Water butt, empty', look: { kind: 'waterbutt', shape: round(30), butt: butt(0) } },
  {
    name: 'Water butt, a third full',
    look: { kind: 'waterbutt', shape: round(30), butt: butt(70) },
  },
  { name: 'Water butt, full', look: { kind: 'waterbutt', shape: round(30), butt: butt(200) } },
  {
    name: 'Tank, over half full',
    look: { kind: 'waterbutt', shape: rect(120, 100), butt: butt(120) },
  },
  { name: 'Tap', look: { kind: 'tap', shape: round(10) } },
  { name: 'Stump', look: { kind: 'stump', shape: round(25) } },
  { name: 'Bench', look: { kind: 'bench', shape: rect(150, 45) } },
  { name: 'Gate', look: { kind: 'gate', shape: rect(100, 8) } },
  { name: 'Anything else', look: { kind: 'other', shape: rect(100, 80) } },
];

const SUPPORTS = SupportSchema.options.filter(
  (kind): kind is SupportKind => kind !== 'none' && kind !== 'existing',
);
const BEANS = {
  spacing: { inRowCm: 20, betweenRowCm: 55 },
  height: { cm: 240, needsSupport: true },
};
const SUPPORT_BED = { type: 'rect', x: 0, y: 0, w: 240, h: 120 } as const;

/** What holds up a bed of beans, on soil. */
function SupportFigure({ kind, isPlanned = false }: { kind: SupportKind; isPlanned?: boolean }) {
  const { w, h } = SUPPORT_BED;
  const fit = fitPlants(SUPPORT_BED, spacingOf(BEANS, { support: kind }), 'rows');
  return (
    <figure className="m-0" data-support={kind}>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className="block max-w-full">
        <title>{supportName(kind)}</title>
        <rect width={w} height={h} fill={paintCss('soil')} />
        {supportPieces(kind, fit).map((piece) => (
          <g
            key={`${piece.at.x} ${piece.at.y}`}
            transform={`translate(${piece.at.x} ${piece.at.y}) rotate(${piece.deg})`}
          >
            <ArtLayers art={drawSupport(kind, piece, { turnDeg: piece.deg, isPlanned })} />
          </g>
        ))}
      </svg>
      <figcaption className="text-caption">
        {supportName(kind)}
        {isPlanned && ', planned'}
      </figcaption>
    </figure>
  );
}

/** One pixel to two centimetres, so that the sizes can be compared. */
const STRUCTURE_ZOOM = 0.5;

/** A structure on the ground it is likely to stand on, with the shadow the map gives it. */
function StructureFigure({ name, look }: { name: string; look: StructureLook }) {
  const { form, rotationDeg } = placingOf(look.shape);
  const size = Math.ceil(Math.hypot(form.w, form.h)) + 50;
  const isWalkIn = WALK_IN_KINDS.includes(look.kind);
  const shadow = !isWalkIn && look.kind !== 'stump';
  return (
    <figure className="m-0" data-structure={look.kind}>
      <svg
        width={size * STRUCTURE_ZOOM}
        height={size * STRUCTURE_ZOOM}
        viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`}
        className="block max-w-full"
        role="img"
        aria-label={name}
      >
        <GroundPaths
          d={`M${-size / 2} ${-size / 2}h${size}v${size}h${-size}z`}
          ground={surfaceGround(isWalkIn ? 'soil' : 'grass')}
        />
        {shadow && (
          <rect
            transform={`translate(7 9) rotate(${rotationDeg})`}
            x={-form.w / 2}
            y={-form.h / 2}
            width={form.w}
            height={form.h}
            rx={form.kind === 'round' ? form.w / 2 : 0}
            fill="var(--map-shadow)"
          />
        )}
        <g transform={`rotate(${rotationDeg})`}>
          <ArtLayers art={drawStructure(look)} />
        </g>
      </svg>
      <figcaption className="mt-1 text-small">{name}</figcaption>
    </figure>
  );
}

/** A tree over a bed and grass in each of its five states, see-through as on the map. */
function Canopies() {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-3" data-art="canopies">
      {CANOPY_STATES.map((state) => (
        <figure key={state} className="m-0" data-canopy={state}>
          <svg
            viewBox="-55 -55 110 110"
            className="block w-full"
            role="img"
            aria-label={canopyName(state)}
          >
            <GroundPaths d="M-55 -55h110v110h-110z" ground={surfaceGround('grass')} />
            <GroundPaths d="M-55 -12h110v44h-110z" ground={bedGround({})} />
            <g opacity={0.7}>
              <ArtLayers art={drawCanopy(state, 7, '#c0392b')} />
            </g>
            <circle r="4" fill={paintCss('key')} stroke={paintCss('plate')} strokeWidth="1.5" />
          </svg>
          <figcaption className="mt-1 text-small">{canopyName(state)}</figcaption>
        </figure>
      ))}
    </div>
  );
}

function Part({ title, note, children }: { title: string; note: string; children: ReactNode }) {
  return (
    <>
      <h2 className="mt-8 text-heading">{title}</h2>
      <p className="mb-4 text-small text-ink-muted">{note}</p>
      {children}
    </>
  );
}

/** Every drawing in the art library, for checking by eye: `#/dev/art`. */
export function ArtGallery() {
  const [theme, setTheme] = useState<Theme | 'app'>('app');
  const all = [...glyphs.values()].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <main
      data-theme={theme === 'app' ? undefined : theme}
      className="min-h-dvh bg-ground p-4 pb-[calc(var(--chrome-bottom,0px)+1.5rem)] text-ink"
    >
      <ArtStyle />
      <svg width="0" height="0" className="absolute" aria-hidden="true">
        <defs>
          <TextureDefs />
        </defs>
      </svg>
      <h1 className="text-title">Art gallery</h1>
      <p className="mb-3">
        Every drawing the map and the lists are made from, for checking by eye.
      </p>
      <SegmentedControl label="Theme" value={theme} options={THEME_CHOICES} onChange={setTheme} />
      <Part
        title="Plants"
        note="Each archetype at its five growth stages, at 120 px and 16 px on a square of soil, then beds at its usual spacing. The fifth stage is the crop ready to pick, or for leaf crops gone over."
      >
        <div className="grid gap-6 md:grid-cols-2">
          {all.map((glyph) => (
            <GlyphCard key={glyph.key} glyph={glyph} />
          ))}
        </div>
      </Part>
      <Part
        title="Small sizes"
        note="The five stages at 16 px and at 28 px, on the darkest, the usual and the palest soil."
      >
        <SmallSizes all={all} />
      </Part>
      <Part
        title="Crop colours"
        note="Crops that share an archetype are told apart by their own colour, on the fruit, root or leaf. These are the colours real crops have."
      >
        <CropColours />
      </Part>
      <Part
        title="Ground"
        note="Each texture is a few printed marks over one flat colour, shown 1.2 m and 4 m across. The three covers are a hatch in the plate colour over whatever grows beneath."
      >
        <Textures />
      </Part>
      <Part
        title="Beds"
        note="The tone of the soil says how much water a bed has, and nothing else. The marks say what state it is in."
      >
        <BedStates />
      </Part>
      <Part
        title="Structures"
        note="Built things have flat fills, square corners and the ink key line, all at one scale. The roof pitch towards the sun is the paler one, and the ring on a butt fills as the butt does."
      >
        <div className="flex flex-wrap items-end gap-4" data-art="structures">
          {STRUCTURES.map((s) => (
            <StructureFigure key={s.name} {...s} />
          ))}
        </div>
      </Part>
      <Part
        title="Supports"
        note="What holds a crop up, drawn over its plants: a pale line on a darker one, so that it shows on soil and on leaves. While it is only planned it is dashes and open rings, without a shadow."
      >
        <div className="flex flex-wrap items-end gap-4" data-art="supports">
          {SUPPORTS.map((kind) => (
            <SupportFigure key={kind} kind={kind} />
          ))}
          <SupportFigure kind="wigwam" isPlanned />
          <SupportFigure kind="canes" isPlanned />
        </div>
      </Part>
      <Part
        title="Trees through the year"
        note="One tree in its five states, drawn see-through as on the map so that the bed under it still shows."
      >
        <Canopies />
      </Part>
    </main>
  );
}
