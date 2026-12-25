/** The layer "Soil": what last went on each bed, and when. */
import { useMemo } from 'react';
import { useCatalogue, useLayout, useRows } from '@/db';
import { fullLedger } from '@/domain/condition';
import type { Bed, ISODate } from '@/domain/types';
import { blankBed, type MapLayer, paintBed, type Scene, writePlate } from '@/map';
import { MapKey, MapKeyItem } from '@/ui/MapKey';
import { useGrown, useShownDate } from './data';
import { type BedSoil, SOIL_KINDS, soilLooks, soilOn, soilWords } from './model/soil';

function useSoils(
  beds: readonly Bed[] | undefined,
  date: ISODate,
): ReadonlyMap<string, BedSoil> | undefined {
  const grown = useGrown();
  const amendments = useRows('amendments');
  const crops = useCatalogue()?.crop;
  const ledger = useMemo(() => {
    if (!beds || !grown || !amendments || !crops) return undefined;
    const plantings = grown.map(({ planting }) => planting);
    return fullLedger({ beds, plantings, amendments, crops });
  }, [beds, grown, amendments, crops]);
  return useMemo(
    () => beds && ledger && new Map(beds.map((bed) => [bed.id, soilOn(bed, ledger, date)])),
    [beds, ledger, date],
  );
}

function useNodes({ layout, nodes, date }: Scene) {
  const soils = useSoils(layout.beds, date);
  return useMemo(() => {
    if (!soils) return [];
    return layout.beds.flatMap((bed) => {
      const soil = soils.get(bed.id);
      const words = soil && soilWords(soil);
      if (!soil?.kind || !words) return blankBed({ nodes }, bed);
      const [text, short, shortest] = words;
      const spoken = soil.labels.join(', ');
      return [
        paintBed(bed, soilLooks[soil.kind].fill),
        ...writePlate({ nodes }, bed, { text, short, shortest, spoken }),
      ];
    });
  }, [soils, layout, nodes]);
}

function Legend() {
  const soils = useSoils(useLayout()?.beds, useShownDate());
  if (!soils) return null;
  const present = new Set([...soils.values()].map(({ kind }) => kind));
  if (present.size === 0 || (present.size === 1 && present.has(null))) {
    return (
      <p className="text-small">
        Nothing is written down yet. Tap a bed and then Condition, to say what went on it.
      </p>
    );
  }
  return (
    <MapKey>
      {SOIL_KINDS.filter((kind) => present.has(kind)).map((kind) => (
        <MapKeyItem key={kind} fill={soilLooks[kind].fill} letter={soilLooks[kind].letter}>
          {soilLooks[kind].name}
        </MapKeyItem>
      ))}
      {present.has(null) && <MapKeyItem>Nothing this year</MapKeyItem>}
    </MapKey>
  );
}

const useLines: MapLayer['useLines'] = ({ beds }, date) => {
  const soils = useSoils(beds, date);
  return useMemo(
    () =>
      soils &&
      beds
        .map(({ id }) => ({ bedId: id, labels: soils.get(id)?.labels ?? [] }))
        // Those that have had nothing are the ones to see to.
        .sort((a, b) => Number(a.labels.length > 0) - Number(b.labels.length > 0))
        .map(({ bedId, labels }) => ({
          bedId,
          words: labels.length > 0 ? labels.join(', ') : 'Nothing in the past year',
        })),
    [soils, beds],
  );
};

export const soil: MapLayer = { id: 'soil', order: 30, label: 'Soil', useNodes, Legend, useLines };
