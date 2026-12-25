/** Water butts in plain words, so that their sheet, the map and a toast all put it the same way. */
import { formatDay, plural } from '../reasons';
import type { ISODate, Structure } from '../types';
import type { ButtAdvice } from './butt-advice';
import type { Spot } from './butt-spot';
import { type Butt, type ButtDay, type ButtLevel, EMPTY_L } from './butts';
import { aboutLitres, inWords, rainWhen, roughFigure, roughly } from './words';

type Fullness = Pick<ButtLevel, 'levelL' | 'capacityL'>;

/** 'Half full': as exact as a look over the rim. */
export function fullnessWords({ levelL, capacityL }: Fullness): string {
  const share = levelL / capacityL;
  if (levelL < EMPTY_L) return 'Empty';
  if (share < 0.15) return 'Nearly empty';
  if (share < 0.375) return 'A quarter full';
  if (share < 0.625) return 'Half full';
  if (share < 0.85) return 'Three quarters full';
  return share < 0.97 ? 'Nearly full' : 'Full';
}

/** What stands after that: "Half full *about 100 of 200 litres*". */
export function levelWords({ levelL, capacityL }: Fullness): string {
  const holds = plural(Math.round(capacityL), 'litre');
  if (levelL < EMPTY_L) return `holds ${holds}`;
  return roughly(levelL) >= capacityL
    ? `about ${holds}`
    : `about ${roughFigure(levelL)} of ${holds}`;
}

/** What there is in all of them: 'About 1,100 of 1,200 litres' */
export const totalWords = (all: Fullness): string =>
  all.levelL < EMPTY_L ? `Empty, ${levelWords(all)}` : upperFirst(levelWords(all));

/** Where water is chosen, what there is to choose from. */
export const holdsWords = (level: Fullness): string =>
  level.levelL < EMPTY_L
    ? 'It is empty now, as far as the app can tell.'
    : `It now holds ${levelWords(level)}.`;

/** Less than this is neither here nor there. */
const NOTABLE_L = 5;
/** Two cans that run away are worth a word. */
const SPILL_L = 20;

/**
 * Why the level is what it is: what has come and gone since it was written down. On the day itself
 * that is rain alone, because nobody knows which of the day's waterings came before.
 */
export function sinceWords(
  { since, roofM2 }: Pick<ButtLevel, 'since' | 'roofM2'>,
  { levelAt, levelHour = 0 }: Pick<Butt['butt'], 'levelAt' | 'levelHour'>,
  today: ISODate,
): string | null {
  const { caughtL, drawnL, missesRain } = since;
  const came = caughtL < NOTABLE_L ? null : `${aboutLitres(caughtL)} of rain have run in`;
  if (levelAt >= today) return came && `Since ${levelHour}:00 ${came}.`;
  const went = drawnL < 1 ? null : `you have taken out ${aboutLitres(drawnL)}`;
  const start = `Since ${formatDay(levelAt)}`;
  if (came && went) return `${start} ${came}, and ${went}.`;
  if (came || went) return `${start} ${came ?? went}.`;
  const isDry = roofM2 > 0 && !missesRain;
  return `${start} ${isDry ? 'hardly any rain has run in, and ' : ''}nothing was taken out.`;
}

/** What the next rain worth having will do. Null when none is likely. */
export function refillWords({ nextRain }: ButtLevel, today: ISODate): string | null {
  if (!nextRain) return null;
  const { date, mm, addsL, spillsL } = nextRain;
  const when = rainWhen({ from: date, to: date }, today);
  const rain = `${Math.round(mm)} mm of rain expected ${when}`;
  if (spillsL >= SPILL_L) {
    const over = `${aboutLitres(spillsL)} will run over.`;
    return addsL < NOTABLE_L
      ? `It has no room for the ${rain}: ${over}`
      : `The ${rain} should fill it, and ${over}`;
  }
  return addsL < NOTABLE_L ? null : `The ${rain} should bring ${aboutLitres(addsL)}.`;
}

/** How long it lasts at the rate of the last fortnight. Null when that is beyond the forecast. */
export function lastsWords({ daysUntilEmpty, useLPerDay }: ButtLevel): string | null {
  if (!daysUntilEmpty || useLPerDay === 0) return null;
  return `At the rate you use it, it is empty in about ${plural(daysUntilEmpty, 'day')}.`;
}

/** A day of the level in words: 'About 60 litres ran in. You took out about 40 litres.' */
export function buttDayWords({ when, caughtL, drawnL, laterL = 0 }: ButtDay): string {
  const isAhead = when === 'forecast';
  const words = [
    caughtL >= NOTABLE_L &&
      `${upperFirst(aboutLitres(caughtL))} ${isAhead ? 'should run' : 'ran'} in`,
    laterL >= NOTABLE_L && `${upperFirst(aboutLitres(laterL))} should run in later`,
    drawnL >= 1 && `${isAhead ? 'You may take' : 'You took'} out ${aboutLitres(drawnL)}`,
  ].filter(Boolean);
  return words.length > 0 ? `${words.join('. ')}.` : 'No change.';
}

/** How much was in it at the end of a day: '95 litres' */
export const buttDayLevel = ({ levelL }: Pick<ButtDay, 'levelL'>): string =>
  levelL < EMPTY_L ? 'Empty' : plural(roughly(levelL), 'litre');

const upperFirst = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);

/** What the things in a tip are called. */
export interface TipNames {
  roof?: Pick<Structure, 'name' | 'kind'> | undefined;
  butt?: Pick<Structure, 'name' | 'kind'> | undefined;
  /** The bed nearest to the place. */
  bed?: string | undefined;
  /** What the way past leads past. */
  past?: string | undefined;
  /** The butts that share the rain of the roof already. */
  sharers?: string | undefined;
  /** No place can be chosen while there is no bed to walk to. */
  hasNoBeds?: boolean;
}

/**
 * A tip as a line to act on, and why: in one or two sentences beside the map, and in full for the
 * sheet of the butt or of the roof, which has said by then what the roof sheds.
 */
export function tipWords(
  tip: ButtAdvice,
  names: TipNames,
): { title: string; inShort: string; why: string } {
  const roof = names.roof ? inWords(names.roof) : 'the roof';
  const butt = names.butt ? inWords(names.butt) : 'the water butt';
  const size = `${plural(tip.capacityL, 'litre', 'litre')} butt`;
  const yearL = `${aboutLitres(tip.yearL)} in an ordinary year`;
  switch (tip.kind) {
    case 'link':
      return {
        title: `Does ${roof} fill ${butt}?`,
        inShort: 'It stands beside it. Once the app knows, its level rises with the rain.',
        why: joined(
          `It stands beside it. Once the app knows, its level rises with the rain: ${shedsWords(tip)}.`,
          names.sharers ? `It would share that with ${names.sharers}.` : null,
        ),
      };
    case 'add':
      return {
        title: `Put a ${size} by ${roof}`,
        inShort: joined(`Its roof sheds ${yearL}.`, shortPlaceWords(tip, names)),
        why: joined(names.hasNoBeds ? null : soakWords(tip), placeWords(tip, names)),
      };
    case 'add-capacity': {
      const tooSmall = 'What stands there now holds too little of it.';
      return {
        title: `Add a ${size} by ${roof}`,
        inShort: joined(`Its roof sheds ${yearL}. ${tooSmall}`),
        why: joined(tooSmall, placeWords(tip, names)),
      };
    }
    case 'move': {
      const why = `It stands ${metres(tip.walkNowM)} from the beds on average. By the same roof there is a place ${metres(tip.spot?.walkM)} from them.`;
      return { title: `${upperFirst(butt)} could stand nearer to the beds`, inShort: why, why };
    }
    case 'no-roof': {
      const roofless = `With no roof beside it, you fill it by hand. A small shed would bring ${aboutLitres(tip.yearL)} a year.`;
      return {
        title: 'A good place for a water butt',
        inShort: joined(shortPlaceWords(tip, names), roofless),
        why: joined(placeWords(tip, names), roofless),
      };
    }
  }
}

/** What a roof brings: 'about 1,900 litres in an ordinary year, and 33 in 10 mm of rain' */
export const shedsWords = ({ yearL, stormL }: Pick<ButtAdvice, 'yearL' | 'stormL'>): string =>
  `${aboutLitres(yearL)} in an ordinary year, and ${roughFigure(stormL)} in 10 mm of rain`;

const joined = (...sentences: (string | null)[]) => sentences.filter(Boolean).join(' ');

/** To the half metre: nobody walks a straight line. */
const metres = (m = 0) => `about ${Math.max(0.5, Math.round(m * 2) / 2)} m`;

const soakWords = ({ soaks }: ButtAdvice): string | null =>
  soaks < 1 ? null : `One filling is about ${plural(Math.round(soaks), 'good soak')} of a bed.`;

function placeWords({ spot }: ButtAdvice, names: TipNames): string | null {
  if (!spot) {
    return names.hasNoBeds
      ? 'Draw your beds first. Then the app can say where it would stand best.'
      : 'There is no room for it there, as the plot is now.';
  }
  const nearest = names.bed ? `, nearest to ${names.bed}` : '';
  return joined(
    `This place is ${metres(spot.walkM)} from the beds on average${nearest}.`,
    spot.isShaded ? 'It is in the shade there, which keeps the water cool.' : null,
    narrowsWords(spot, names),
  );
}

/** The one thing to know about a place: that it is in the way, or else how far it is. */
const shortPlaceWords = ({ spot }: ButtAdvice, names: TipNames): string | null =>
  spot
    ? (narrowsWords(spot, names) ?? `This place is ${metres(spot.walkM)} from the beds on average.`)
    : null;

const narrowsWords = ({ narrows }: Spot, { past }: TipNames): string | null =>
  narrows
    ? `It leaves ${narrows.toCm} cm to get past ${past ?? 'it'}, which is too narrow for a wheelbarrow.`
    : null;
