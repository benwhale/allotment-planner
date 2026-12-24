import { type ReactNode, useState } from 'react';
import { type Glyph as GlyphInfo, STAGES, type Stage, stageName } from '../core/glyph';
import { groundId, variantId } from '../core/variants';
import { glyphFor, glyphs } from '../glyphs';
import { ArtStyle } from '../react/ArtLayers';
import { Glyph, GlyphSymbols } from '../react/Glyph';
import { paintCss, THEMES, type Theme, type TokenColour } from '../style';
import { bedPlan } from './bed-plan';
import { SAMPLE_CROPS } from './sample-crops';

const THEME_NAMES: Record<Theme, string> = { light: 'Light', dark: 'Dark', sun: 'Bright sun' };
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
      className="block w-full rounded-tag bg-(--map-soil)"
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
    <section className="rounded-card border border-line bg-surface p-3" data-glyph={glyph.key}>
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
            <figcaption className="mt-1 flex items-center gap-2 text-label text-ink-muted">
              <Glyph glyph={glyph.key} stage={stage} size={16} />
              {stage} {stageName(stage, glyph.lastStage)}
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="mt-2 text-label text-ink-muted">
        A bed {spacing(glyph)}: young, mature, then {said(glyph, 4)}.
      </p>
      <div className="mt-1 grid gap-1">
        <BedStrip glyph={glyph} stage={2} />
        <BedStrip glyph={glyph} stage={3} />
        <BedStrip glyph={glyph} stage={4} />
      </div>
    </section>
  );
}

/** Every glyph at list size on the darkest, the usual and the palest ground it will meet. */
function SmallSizes({ all }: { all: GlyphInfo[] }) {
  return (
    <div className="grid gap-3 md:grid-cols-3" data-art="small-sizes">
      {SOILS.map((soil) => (
        <section key={soil.paint} className="rounded-card border border-line bg-surface p-3">
          <h3 className="text-lead">{soil.name}</h3>
          <ul className="m-0 mt-2 grid list-none gap-1 p-0">
            {all.map((glyph) => (
              <li key={glyph.key} className="flex items-center gap-2 text-label text-ink-muted">
                <span
                  className="flex flex-none items-center gap-px rounded-tag p-1"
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
        </section>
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
      className="grid grid-cols-[repeat(auto-fill,minmax(9.5rem,1fr))] gap-3"
      data-art="crop-colours"
    >
      {SAMPLE_CROPS.map((crop) => {
        const glyph = glyphFor(crop.glyph);
        return (
          <figure
            key={crop.name}
            className="m-0 rounded-card border border-line bg-surface p-2"
            data-crop={crop.name}
          >
            <div className="flex items-end gap-1">
              {([3, 4] as const).map((stage) => (
                <Glyph
                  key={stage}
                  glyph={crop.glyph}
                  stage={stage}
                  size={56}
                  accent={crop.colour}
                  label={`${crop.name}, ${said(glyph, stage)}`}
                />
              ))}
              {([3, 4] as const).map((stage) => (
                <Glyph
                  key={stage}
                  glyph={crop.glyph}
                  stage={stage}
                  size={16}
                  accent={crop.colour}
                />
              ))}
            </div>
            <figcaption className="mt-1 text-label text-ink-muted">
              {crop.name}: mature, then {said(glyph, 4)}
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
      <h2 className="mt-6 text-heading">{title}</h2>
      <p className="mb-2 text-small text-ink-muted">{note}</p>
      {children}
    </>
  );
}

/** Every drawing in the art library, for checking by eye: `#/dev/art`. */
export function ArtGallery() {
  // Until a theme is picked here, the page keeps the one the app is using.
  const [theme, setTheme] = useState<Theme>();
  const all = [...glyphs.values()].sort((a, b) => a.name.localeCompare(b.name));
  return (
    <main
      data-theme={theme}
      className="min-h-dvh bg-parchment p-4 pb-[calc(var(--chrome-bottom,0px)+1.5rem)] text-ink"
    >
      <ArtStyle />
      <h1 className="text-title">Art gallery</h1>
      <p className="text-body text-ink-muted">
        Every drawing the map and the lists are made from, for checking by eye.
      </p>
      <fieldset className="my-3 flex flex-wrap gap-2 border-0 p-0">
        <legend className="sr-only">Theme</legend>
        {THEMES.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={t === theme}
            onClick={() => setTheme(t === theme ? undefined : t)}
            className="min-h-12 rounded-control border border-control-line px-4 font-semibold aria-pressed:border-leaf aria-pressed:bg-leaf aria-pressed:text-on-leaf"
          >
            {THEME_NAMES[t]}
          </button>
        ))}
      </fieldset>
      <Part
        title="Plants"
        note="Each archetype at its five growth stages, at 120 px and 16 px on a tile of soil, then beds at its usual spacing. The fifth stage is the crop ready to pick, or for leaf crops gone over."
      >
        <div className="grid gap-3 md:grid-cols-2">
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
