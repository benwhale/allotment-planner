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
import { Split } from '@/ui/Split';
import { BEFORE, pathToChoose, pathToPlanting } from '../draft/paths';
import { type BedLine, isForDisease, type PlotRotation, plotRotation, type Repeat } from './model';
import { apartWords, familyWords, infectedWords, limitWords, lineWords } from './words';

const problemName = (id: string) => problemById(id)?.name;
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
  const { season, years, lines, apart, repeats, families, others, since } = plot;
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
      <Split
        first={
          <>
            {since === undefined ? (
              <p>Nothing is written down for the last few years.</p>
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
            <Button variant="secondary" block onClick={() => navigate(BEFORE)}>
              Add what grew before
            </Button>
          </>
        }
        second={
          <>
            <Repeats
              title="Planned where a disease is in the soil"
              repeats={repeats.filter(isForDisease)}
              catalogue={catalogue}
            />
            <Repeats
              title="Back sooner than is best"
              repeats={repeats.filter((one) => !isForDisease(one))}
              catalogue={catalogue}
            />
            <Card title={`What suits which bed in ${season}`}>
              <p>{['This goes only by what grew there.', ...limitWords(plot)].join(' ')}</p>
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
                    detail={familyWords(family, season, problemName).map((words) => (
                      <span key={words} className="block">
                        {words}
                      </span>
                    ))}
                  />
                ))}
              </List>
              <p className="mt-2">
                Squash, salads, sweetcorn and the rest can go almost anywhere, and are only better
                off in another bed after two years in the same one.
              </p>
              {others.map((one) => (
                <p key={`${one.bed.id} ${one.disease.problemId}`} className="mt-2">
                  {infectedWords(one, '', problemName)}
                </p>
              ))}
            </Card>
            <Button block onClick={() => navigate(pathToChoose(season))}>
              Choose crops for {season}
            </Button>
          </>
        }
      />
    </div>
  );
}

/** On a narrow phone, a season of five is as wide as one main crop with its flag. */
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
        className={`${columns} min-h-14 w-full py-2 text-left hover:bg-wash active:bg-wash`}
      >
        <span className="font-semibold">{bed.name}</span>
        <span className="sr-only">{lineWords(line, catalogue.crop, season)}</span>
        <span aria-hidden className={seasonGrid}>
          {seasons.map(({ year, marks }) => (
            <span key={year} className="flex flex-wrap content-center gap-1">
              {marks.length === 0 && '–'}
              {marks.map(({ group, isMain, isTooSoon, isInfected }) => (
                <LetterMark
                  key={group}
                  letter={rotationGroups[group].letter}
                  fill={isMain ? fillOf(group) : undefined}
                  flag={isInfected ? 'today' : isTooSoon ? 'soon' : undefined}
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

/** Plans that the rotation speaks against. A tap leads to the plan. */
function Repeats({
  title,
  repeats,
  catalogue,
}: {
  title: string;
  repeats: readonly Repeat[];
  catalogue: Crops;
}) {
  const navigate = useNavigate();
  const today = useToday();
  if (repeats.length === 0) return null;
  return (
    <Card title={title}>
      <List label={title}>
        {repeats.map(({ bed, planting, reasons, season }) => (
          <ListRow
            key={planting.id}
            icon={TriangleAlert}
            title={`${catalogue.crop(planting.cropId)?.name ?? 'A crop'}, ${bed.name}, ${planting.seasonYear}`}
            detail={describeReasons(reasons, {
              year: season,
              today,
              problem: problemName,
            })}
            onSelect={() => navigate(pathToPlanting(planting.id))}
          />
        ))}
      </List>
    </Card>
  );
}
