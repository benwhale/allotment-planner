import { type ReactNode, useState } from 'react';
import { Card } from '@/ui/Card';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { type Glyph as GlyphInfo, STAGES, type Stage, stageName } from '../core/glyph';
import { groundId, variantId } from '../core/variants';
import { glyphFor, glyphs } from '../glyphs';
import { ArtStyle } from '../react/ArtLayers';
import { Glyph, GlyphSymbols } from '../react/Glyph';
import { paintCss, type Theme, type TokenColour } from '../style';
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
    </main>
  );
}
