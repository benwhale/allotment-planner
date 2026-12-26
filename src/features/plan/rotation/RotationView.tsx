import { Sprout, TriangleAlert } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { useSheet, useToday } from '@/app/shell';
import type { Catalogue } from '@/data/crops';
import { problemById } from '@/data/problems';
import { useCatalogue, useLayout } from '@/db';
import { describeReasons } from '@/domain/reasons';
import { rotationGroups } from '@/domain/rotation';
import type { RotationGroup } from '@/domain/types';
import { useRotations } from '@/services/rotation';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { LetterMark } from '@/ui/LetterMark';
import { pathToChoose, pathToPlanting } from '../draft/paths';
import { type BedLine, type PlotRotation, plotRotation, type Repeat } from './model';
import { apartWords, familyWords, lineWords } from './words';

const fillOf = (group: RotationGroup) => `var(--rot-${group})`;

/** Which family each bed has had, what comes back too soon, and which bed suits which one next. */
export function RotationView() {
  const today = useToday();
  const catalogue = useCatalogue();
  const layout = useLayout();
  const rotations = useRotations();
  const plot = useMemo(
    () => layout && rotations && plotRotation({ ...layout, rotations, today }),
    [layout, rotations, today],
  );
  return catalogue && plot ? <Rotation plot={plot} catalogue={catalogue} /> : <Loading />;
}

type Crops = Pick<Catalogue, 'crop'>;

function Rotation({ plot, catalogue }: { plot: PlotRotation; catalogue: Crops }) {
  const navigate = useNavigate();
  const { season, years, lines, apart, repeats, families, since } = plot;
  const shown = new Set(
    lines.flatMap((l) => l.seasons.flatMap((s) => s.marks.map((m) => m.group))),
  );
  if (lines.length === 0) {
    return (
      <EmptyState icon={Sprout} title="No beds to rotate yet">
        A rotation needs beds for crops that change from year to year.
      </EmptyState>
    );
  }
  return (
    <div className="flex flex-col gap-6">
      {since === undefined ? (
        <p>Nothing is written down for the last few years. Tap a bed to add what grew there.</p>
      ) : (
        <Key groups={shown} />
      )}
      <div>
        <Seasons years={years} />
        <List label="Beds">
          {lines.map((line) => (
            <BedRow key={line.bed.id} line={line} season={season} catalogue={catalogue} />
          ))}
        </List>
        {apartWords(apart).map((words) => (
          <p key={words} className="mt-2 text-small">
            {words}
          </p>
        ))}
      </div>
      {repeats.length > 0 && <Repeats repeats={repeats} catalogue={catalogue} />}
      <Card title={`What suits which bed in ${season}`}>
        <p>
          This goes only by what grew there.
          {since !== undefined &&
            since > season - 3 &&
            ` Nothing is written down before ${since}, and what grew then could change it.`}
        </p>
        <List label="Families">
          {families.map((family) => (
            <ListRow
              key={family.group}
              picture={
                <LetterMark
                  letter={rotationGroups[family.group].letter}
                  fill={fillOf(family.group)}
                />
              }
              title={rotationGroups[family.group].name}
              detail={familyWords(family, season).map((words) => (
                <span key={words} className="block">
                  {words}
                </span>
              ))}
            />
          ))}
        </List>
        <p className="mt-2">
          Everything else fits in anywhere, such as squash, salads and sweetcorn.
        </p>
      </Card>
      <Button block onClick={() => navigate(pathToChoose(season))}>
        Choose crops for {season}
      </Button>
    </div>
  );
}

/** Wide enough for two letters side by side in each of five seasons. */
const columns = 'grid grid-cols-[5.25rem_minmax(0,1fr)] items-center gap-x-2';
const seasonGrid = 'grid auto-cols-fr grid-flow-col gap-x-1';

const Seasons = ({ years }: { years: readonly number[] }) => (
  <div
    aria-hidden
    className={`${columns} sticky top-0 z-10 border-b-(length:--stroke) border-rule bg-ground pt-[calc(env(safe-area-inset-top)+0.25rem)] pb-1 font-semibold text-small`}
  >
    <span>Bed</span>
    <span className={seasonGrid}>
      {years.map((year) => (
        <span key={year}>{year}</span>
      ))}
    </span>
  </div>
);

function BedRow({ line, season, catalogue }: { line: BedLine; season: number; catalogue: Crops }) {
  const { open } = useSheet();
  const { bed, seasons } = line;
  return (
    <li>
      <button
        type="button"
        onClick={() => open({ kind: 'bed', id: bed.id })}
        className={`${columns} min-h-14 w-full py-2 text-left active:bg-wash`}
      >
        <span className="font-semibold">{bed.name}</span>
        <span className="sr-only">{lineWords(line, catalogue.crop, season)}</span>
        <span aria-hidden className={seasonGrid}>
          {seasons.map(({ year, marks }) => (
            <span key={year} className="flex flex-wrap content-center gap-1">
              {marks.length === 0 && '–'}
              {marks.map(({ group, isMain, isTooSoon }) => (
                <LetterMark
                  key={group}
                  letter={rotationGroups[group].letter}
                  fill={isMain ? fillOf(group) : undefined}
                  isFlagged={isTooSoon}
                />
              ))}
            </span>
          ))}
        </span>
      </button>
    </li>
  );
}

/** What the letters are. The families in the order of the design's table. */
const Key = ({ groups }: { groups: ReadonlySet<RotationGroup> }) => (
  <div className="flex flex-col gap-2 text-small">
    <ul aria-label="Families in the table" className="flex flex-wrap gap-x-4 gap-y-2">
      {(Object.keys(rotationGroups) as RotationGroup[])
        .filter((group) => groups.has(group))
        .map((group) => (
          <li key={group} className="flex items-center gap-1.5">
            <LetterMark letter={rotationGroups[group].letter} fill={fillOf(group)} />
            {rotationGroups[group].name}
          </li>
        ))}
    </ul>
    <p>With its colour it was a main crop of the bed. The letter alone is a small patch.</p>
  </div>
);

/** Plans that bring a family back sooner than is best. A tap leads to the plan. */
function Repeats({ repeats, catalogue }: { repeats: readonly Repeat[]; catalogue: Crops }) {
  const navigate = useNavigate();
  const today = useToday();
  return (
    <Card title="Back sooner than is best">
      <List label="Back sooner than is best">
        {repeats.map(({ bed, planting, reasons, season }) => (
          <ListRow
            key={planting.id}
            icon={TriangleAlert}
            title={`${catalogue.crop(planting.cropId)?.name ?? 'A crop'}, ${bed.name}, ${planting.seasonYear}`}
            detail={describeReasons(reasons, {
              year: season,
              today,
              problem: (id) => problemById(id)?.name,
            })}
            onSelect={() => navigate(pathToPlanting(planting.id))}
          />
        ))}
      </List>
    </Card>
  );
}
