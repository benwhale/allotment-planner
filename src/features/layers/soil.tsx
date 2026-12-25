/** The layer "Soil": what last went on each bed, and when. */
import { useMemo } from 'react';
import { useLayout } from '@/db';
import type { Bed, ISODate } from '@/domain/types';
import { blankBed, type MapLayer, paintBed, type Scene, writePlate } from '@/map';
import { MapKey, MapKeyItem } from '@/ui/MapKey';
import { useDrawnDate, useGrown, useLedger } from './data';
import { type BedSoil, SOIL_KINDS, soilLooks, soilOn, soilWords } from './model/soil';

function useSoils(
  beds: readonly Bed[] | undefined,
  date: ISODate,
): ReadonlyMap<string, BedSoil> | undefined {
  const ledger = useLedger(beds, useGrown());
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
  const soils = useSoils(useLayout()?.beds, useDrawnDate());
  if (!soils) return null;
  const present = new Set([...soils.values()].map(({ kind }) => kind));
  if (present.size === 0 || (present.size === 1 && present.has(null))) {
    return (
      <p className="text-small">
        No manure, compost or lime in the past year. Tap a bed and then Condition, to add some.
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
      {present.has(null) && <MapKeyItem>None in the past year</MapKeyItem>}
    </MapKey>
  );
}

const useLines: MapLayer['useLines'] = ({ beds }, date) => {
  const soils = useSoils(beds, date);
  return useMemo(
    () =>
      soils &&
      beds
        .map(({ id }) => ({ bedId: id, kind: null, labels: [], ...soils.get(id) }))
        // Those that have had none are the ones to see to.
        .sort((a, b) => Number(a.kind !== null) - Number(b.kind !== null))
        .map(({ bedId, labels }) => ({
          bedId,
          words: labels.length > 0 ? labels.join(', ') : 'Nothing added in the past year',
        })),
    [soils, beds],
  );
};

export const soil: MapLayer = { id: 'soil', order: 30, label: 'Soil', useNodes, Legend, useLines };
