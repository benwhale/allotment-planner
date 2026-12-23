import { type ReactNode, useState } from 'react';
import { type Glyph as GlyphInfo, STAGES, type Stage } from '../core/glyph';
import { glyphFor, glyphs } from '../glyphs';
import { ArtLayers, ArtStyle } from '../react/ArtLayers';
import { Glyph } from '../react/Glyph';
import { paintCss, THEMES, type Theme, type TokenColour } from '../style';

const STAGE_NAMES = ['Seed', 'Seedling', 'Young', 'Mature', 'Cropping'] as const;
const THEME_NAMES: Record<Theme, string> = { light: 'Light', dark: 'Dark', sun: 'Bright sun' };
const SOILS: { paint: TokenColour; name: string }[] = [
  { paint: 'soilWet', name: 'Wet soil' },
  { paint: 'soil', name: 'Soil' },
  { paint: 'soilDry', name: 'Dry soil' },
];

/** A strip of soil with one row of the plant at its true spacing, as the map will draw it. */
function BedStrip({ glyph, stage }: { glyph: GlyphInfo; stage: Stage }) {
  // Three metres of bed, or enough for three of a large plant.
  const widthCm = Math.max(300, glyph.typicalCm * 3.2);
  const heightCm = Math.max(40, glyph.typicalCm * 1.25);
  const gap = glyph.typicalCm * 0.92;
  const count = Math.max(1, Math.floor((widthCm - 10) / gap));
  const start = (widthCm - (count - 1) * gap) / 2;
  return (
    <svg
      viewBox={`0 0 ${widthCm} ${heightCm}`}
      className="block w-full rounded-tag bg-(--map-soil)"
      role="img"
      aria-label={`${glyph.name}, ${STAGE_NAMES[stage].toLowerCase()}: a row at true spacing`}
    >
      {Array.from({ length: count }, (_, i) => {
        const art = glyph.draw(stage, glyph.typicalCm, 100 + i);
        const s = glyph.typicalCm / 100;
        return (
          // biome-ignore lint/suspicious/noArrayIndexKey: a fixed row
          <g key={i} transform={`translate(${start + i * gap} ${heightCm / 2}) scale(${s})`}>
            <ArtLayers art={art} />
          </g>
        );
      })}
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
            <div className="rounded-tag bg-(--map-soil)">
              <Glyph
                glyph={glyph.key}
                stage={stage}
                size={120}
                label={`${glyph.name}, ${STAGE_NAMES[stage].toLowerCase()}`}
              />
            </div>
            <figcaption className="mt-1 flex items-center gap-2 text-label text-ink-muted">
              <span className="inline-flex rounded-tag bg-(--map-soil)">
                <Glyph glyph={glyph.key} stage={stage} size={16} />
              </span>
              {stage} {STAGE_NAMES[stage]}
            </figcaption>
          </figure>
        ))}
      </div>
      <div className="mt-2 grid gap-1">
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
                    <Glyph key={stage} glyph={glyph.key} stage={stage} size={16} />
                  ))}
                  <span className="w-1" />
                  {STAGES.map((stage) => (
                    <Glyph key={stage} glyph={glyph.key} stage={stage} size={28} />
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

/** One archetype serves many crops: the crop's own colour tells them apart. */
const CROP_COLOURS: { glyph: GlyphInfo['key']; stage: Stage; crops: [string, string][] }[] = [
  {
    glyph: 'root',
    stage: 4,
    crops: [
      ['Carrot', paintCss('orange')],
      ['Parsnip', paintCss('cream')],
      ['Purple carrot', paintCss('purple')],
      ['Radish', paintCss('red')],
    ],
  },
  {
    glyph: 'brassica',
    stage: 4,
    crops: [
      ['Sprouting broccoli', paintCss('purple')],
      ['Cauliflower', paintCss('cream')],
      ['Calabrese', paintCss('leafDeep')],
      ['Romanesco', paintCss('leafLime')],
    ],
  },
  {
    glyph: 'salad',
    stage: 3,
    crops: [
      ['Green lettuce', paintCss('leafLime')],
      ['Red lettuce', paintCss('beet')],
      ['Radicchio', paintCss('redDeep')],
      ['Endive', paintCss('leafPale')],
    ],
  },
  {
    glyph: 'tree',
    stage: 4,
    crops: [
      ['Apple', paintCss('red')],
      ['Plum', paintCss('purpleDeep')],
      ['Pear', paintCss('yellow')],
      ['Cherry', paintCss('redDeep')],
    ],
  },
  {
    glyph: 'allium',
    stage: 4,
    crops: [
      ['Onion', paintCss('rust')],
      ['Red onion', paintCss('beet')],
      ['Garlic', paintCss('blossom')],
      ['Shallot', paintCss('orange')],
    ],
  },
];

function CropColours() {
  return (
    <div className="grid gap-3 md:grid-cols-2" data-art="crop-colours">
      {CROP_COLOURS.map(({ glyph, stage, crops }) => (
        <section key={glyph} className="rounded-card border border-line bg-surface p-3">
          <h3 className="text-lead">{glyphFor(glyph).name}</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {crops.map(([name, colour]) => (
              <figure key={name} className="m-0 w-18 flex-none">
                <div className="rounded-tag bg-(--map-soil)">
                  <Glyph glyph={glyph} stage={stage} size={72} accent={colour} label={name} />
                </div>
                <figcaption className="mt-1 text-label text-ink-muted">{name}</figcaption>
              </figure>
            ))}
          </div>
        </section>
      ))}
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
        note="Each archetype at its five growth stages, at 120 px and 16 px, then a row at true spacing when mature and when cropping."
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
        note="Crops that share an archetype are told apart by their own colour, on the fruit, root or leaf."
      >
        <CropColours />
      </Part>
    </main>
  );
}
