/** The layer "Moisture": how wet the soil of each bed is, and which beds to water. */
import { type ReactNode, useMemo } from 'react';
import { usePlot } from '@/db';
import { formatRange } from '@/domain/reasons/format';
import type { ISODate, Plot } from '@/domain/types';
import {
  type AdvisedBedWater,
  byDryness,
  canWaitForRain,
  stateDetail,
  stateOn,
  thirstOn,
} from '@/domain/water';
import { blankBed, type MapLayer, paintBed, type Scene, writePlate } from '@/map';
import { usePlotWater } from '@/services/water';
import { MapKey, MapKeyItem } from '@/ui/MapKey';
import { StateBadge } from '@/ui/Water';
import { useDrawnDate } from './data';

const looks = {
  wet: { fill: 'var(--moist-wet)', word: 'Wet' },
  fine: { fill: 'var(--moist-fine)', word: 'Fine' },
  dry: { fill: 'var(--map-soil-dry)', word: 'Dry' },
  soon: { fill: 'var(--moist-soon)', word: 'Water soon' },
  today: { fill: 'var(--moist-today)', word: 'Water today' },
} as const;
type Look = keyof typeof looks;

/** It asks for water only of beds that the Today screen asks to water. The other dry ones are dry. */
export function moistureOn(water: AdvisedBedWater, date: ISODate): Look | null {
  const state = stateOn(water, date);
  return state === 'soon' || state === 'today' ? (thirstOn(water, date) ?? 'dry') : state;
}

function useNodes(scene: Scene) {
  const { status, beds: waters } = usePlotWater();
  const { layout, nodes, date } = scene;
  return useMemo(() => {
    if (status === 'loading') return [];
    return layout.beds.flatMap((bed) => {
      const water = waters.get(bed.id);
      const look = water && moistureOn(water, date);
      if (!look) return blankBed({ nodes }, bed);
      const { fill, word } = looks[look];
      const isAsked = look === 'soon' || look === 'today';
      return [
        paintBed(bed, fill),
        ...writePlate({ nodes }, bed, {
          text: word,
          ...(isAsked && { moisture: look, short: look === 'soon' ? 'Soon' : 'Today' }),
          // The map says by itself which beds need water.
          ...(!isAsked && { spoken: word.toLowerCase() }),
        }),
      ];
    });
  }, [status, waters, layout, nodes, date]);
}

function Legend() {
  const { status, beds: waters } = usePlotWater();
  const date = useDrawnDate();
  if (status === 'loading') return null;
  if (status === 'no-location')
    return <Line>Add your plot’s location in Settings to see this.</Line>;
  if (status === 'no-weather') return <Line>There is no recent weather to work from.</Line>;
  const all = [...waters.values()];
  const present = new Set(all.map((water) => moistureOn(water, date)));
  const series = all[0]?.series;
  const [first, last] = [series?.at(0)?.date, series?.at(-1)?.date];
  if (present.size === 0) return <Line>Draw your beds first, to see how wet each one is.</Line>;
  if (present.has(null) && first && last) {
    return (
      <Line>
        Only known from {onDay(first)} to {onDay(last)}.
      </Line>
    );
  }
  return (
    <MapKey>
      {(Object.keys(looks) as Look[])
        .filter((look) => present.has(look))
        .map((look) => (
          <MapKeyItem key={look} fill={looks[look].fill}>
            {looks[look].word}
          </MapKeyItem>
        ))}
    </MapKey>
  );
}

const onDay = (date: ISODate) => formatRange({ from: date, to: date });
const Line = ({ children }: { children: ReactNode }) => <p className="text-small">{children}</p>;

/** As in the sheet of the bed: 'Water soon in about 3 days'. */
function stampOf(water: AdvisedBedWater, defaults: Plot['defaults']) {
  const canWait = canWaitForRain(water);
  const detail = stateDetail(water, defaults, canWait);
  return <StateBadge level={water.state} canWait={canWait} detail={detail} />;
}

const useLines: MapLayer['useLines'] = ({ beds }) => {
  const { status, beds: waters } = usePlotWater();
  const defaults = usePlot()?.defaults;
  return useMemo(() => {
    if (status === 'loading' || !defaults) return undefined;
    const known = byDryness(beds.flatMap(({ id }) => waters.get(id) ?? []));
    const missing = beds.filter(({ id }) => !waters.has(id));
    return [
      ...known.map((water) => ({ bedId: water.bedId, words: stampOf(water, defaults) })),
      ...missing.map(({ id }) => ({ bedId: id, words: 'Not known' })),
    ];
  }, [status, beds, waters, defaults]);
};

export const moisture: MapLayer = {
  id: 'moisture',
  order: 10,
  label: 'Moisture',
  showsRoots: true,
  useNodes,
  Legend,
  useLines,
};
