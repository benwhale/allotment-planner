import { MapPin } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { SheetProps } from '@/app/extensions';
import { saved, useToday } from '@/app/shell';
import { db, useRow } from '@/db';
import { formatDay } from '@/domain/reasons';
import {
  aboutLitres,
  type Butt,
  type ButtLevel,
  buttDayWords,
  fullnessWords,
  isButt,
  lastsWords,
  levelWords,
  refillWords,
  sinceWords,
} from '@/domain/water';
import { usePlotWater } from '@/services/water';
import { usePlotTime } from '@/services/weather';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { Loading } from '@/ui/EmptyState';
import { LevelChart } from '@/ui/LevelChart';
import { SegmentedControl } from '@/ui/SegmentedControl';
import { Stamp } from '@/ui/Stamp';
import { ButtGauge } from '@/ui/Water';
import { SizeChoice } from './SizeChoice';
import { TipBlock } from './TipBlock';
import { useOpenTip } from './tips';
import { noteLevel } from './writes';

/** Two weeks to a chart, as for the water of a bed. */
const DAYS_BACK = 7;
const DAYS_SHOWN = 14;

/** How full a water butt is, why, and what is to come. What the user sees counts for more. */
export function LevelSection({ target }: SheetProps) {
  const structure = useRow('structures', target.id);
  if (!structure) return <Loading />;
  if (!isButt(structure)) {
    return (
      <div className="flex flex-col gap-4">
        <p>
          Say how much it holds. Then the app keeps track of what is in it, from the rain on its
          roof and from what you water with.
        </p>
        <SizeChoice structure={structure} />
      </div>
    );
  }
  return <Level butt={structure} />;
}

function Level({ butt }: { butt: Butt }) {
  const { status, butts } = usePlotWater();
  const today = useToday();
  const linkTip = useOpenTip('link', butt.id);
  const level = butts.get(butt.id);
  if (status === 'loading' || !level) return <Loading />;
  const words = [
    sinceWords(level, butt.butt, today),
    level.roofM2 === 0 &&
      !linkTip &&
      'No roof fills it, so it only goes down as you water from it. Say here when you have filled it.',
    refillWords(level, today),
    lastsWords(level),
  ].filter((sentence) => typeof sentence === 'string');
  return (
    <div className="flex flex-col gap-6">
      {words.length > 0 && <p>{words.join(' ')}</p>}
      <Look butt={butt} level={level} />
      {/* Whether the roof beside it fills it decides if the level ever rises. */}
      {linkTip && <TipBlock tip={linkTip} canTurnDown />}
      {level.roofM2 > 0 && status === 'no-location' && <NoLocation />}
      {level.roofM2 > 0 && status === 'no-weather' && (
        <p>There is no recent weather, so no rain is counted. The app asks again by itself.</p>
      )}
      <Chart level={level} />
    </div>
  );
}

/** On the sheet at its lowest: 'Half full about 100 of 200 litres'. */
export function LevelPeek({ target }: SheetProps) {
  const structure = useRow('structures', target.id);
  const level = usePlotWater().butts.get(target.id);
  if (structure && !isButt(structure)) {
    return <p className="text-small">How much it holds is not known yet.</p>;
  }
  if (!level) return null;
  return (
    <Stamp
      tone="water"
      mark={<ButtGauge fill={level.levelL / level.capacityL} className="size-4" />}
      detail={levelWords(level)}
    >
      {fullnessWords(level)}
    </Stamp>
  );
}

/** As exact as a look over the rim. */
const looks = [
  { share: 0, label: 'Empty' },
  { share: 0.25, label: '¼' },
  { share: 0.5, label: '½' },
  { share: 0.75, label: '¾' },
  { share: 1, label: 'Full' },
];

function Look({ butt, level }: { butt: Butt; level: ButtLevel }) {
  const now = usePlotTime();
  /** What the user said today, for as long as nothing has been taken out since. */
  const isAsSeen = (share: number) =>
    butt.butt.levelAt === now.date && Math.abs(level.levelL - share * level.capacityL) < 1;
  const seen = looks.find(({ share }) => isAsSeen(share));

  const save = async (share: number) => {
    const waterings = await db.wateringEvents.where({ date: now.date }).toArray();
    const live = waterings.filter((w) => w.deletedAt === null);
    const words = fullnessWords({ levelL: share * level.capacityL, capacityL: level.capacityL });
    await saved(`Noted: ${words.toLowerCase()}`, noteLevel(butt, share, now, live));
  };
  return (
    <div className="flex flex-col gap-1">
      <SegmentedControl
        label="How full does it look?"
        showLabel
        value={seen ? String(seen.share) : ''}
        options={looks.map(({ share, label }) => ({
          value: String(share),
          label,
          mark: <ButtGauge fill={share} />,
        }))}
        onChange={(share) => void save(Number(share))}
      />
      <p className="text-small text-ink-muted">
        The app counts on from what you see, so a look now and then keeps it right.
      </p>
    </div>
  );
}

/** The level day by day as a picture, and in words for whoever wants the figures. */
function Chart({ level: { series, capacityL } }: { level: ButtLevel }) {
  const [showsDays, setShowsDays] = useState(false);
  const at = series.findIndex((d) => d.when === 'today');
  const start = Math.max(0, at - DAYS_BACK);
  const days = series.slice(start, start + DAYS_SHOWN);
  const [first, last] = [days[0], days.at(-1)];
  // A level that stays the same needs no picture.
  if (!first || !last || !days.some((d) => d.caughtL >= 1 || d.drawnL >= 1)) return null;
  return (
    <div className="flex flex-col gap-2">
      <LevelChart
        days={days}
        capacityL={capacityL}
        label={`How much is in it, ${formatDay(first.date)} to ${formatDay(last.date)}`}
      />
      <Button
        variant="quiet"
        className="-ml-4 self-start"
        aria-expanded={showsDays}
        onClick={() => setShowsDays(!showsDays)}
      >
        {showsDays ? 'Hide the days' : 'Show each day'}
      </Button>
      {showsDays && (
        <List label="Day by day">
          {days.map((day) => (
            <ListRow
              key={day.date}
              title={day.when === 'today' ? 'Today' : formatDay(day.date)}
              detail={buttDayWords(day)}
              aside={
                <span className="text-small font-semibold">
                  {aboutLitres(day.levelL).replace('about ', '')}
                </span>
              }
            />
          ))}
        </List>
      )}
    </div>
  );
}

function NoLocation() {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col items-start gap-3">
      <p>Once the app knows where your plot is, it counts the rain that runs in.</p>
      <Button variant="secondary" icon={MapPin} onClick={() => void navigate('/settings')}>
        Say where it is
      </Button>
    </div>
  );
}
