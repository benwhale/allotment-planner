import { useEffect, useMemo, useState } from 'react';
import { saved } from '@/app/shell';
import { useSetting } from '@/db';
import { regionToWorld } from '@/domain/geometry';
import { cropCount } from '@/domain/schedule';
import { hostOf } from '@/domain/sharing';
import type { Bed, Rect } from '@/domain/types';
import { Button } from '@/ui/Button';
import { SwitchRow } from '@/ui/Fields';
import { SaveBar } from '@/ui/SaveBar';
import { type Grown, nameOf } from '../model/grown';
import { lookOf, toCome } from '../model/looks';
import { lowFirst } from '../model/mix';
import { canSplit, othersOn, reshape, togetherWith } from '../model/reshape';
import { LEAST_CM, spaceOf } from '../model/space';
import { cropLabel, cropsWords, fitWords, nounsOf } from '../model/words';
import { usePreview } from '../preview';
import { saveSpace } from '../writes';
import { SpaceFields } from './SpaceFields';

/**
 * Where in its bed something stands that is there already, or that is planned: marked out on the map
 * or in figures, and split in two when only a part of it is to be cleared or moved.
 */
export function SpaceForm({
  grown,
  bed,
  all,
  onSaved,
}: {
  grown: Grown;
  bed: Bed;
  all: readonly Grown[];
  onSaved: () => void;
}) {
  const unit = useSetting('lengthUnit') ?? 'm';
  const mix = useMemo(() => togetherWith(grown, all), [grown, all]);
  const [space, setSpace] = useState<Rect>(() =>
    spaceOf({ sowings: [{ region: grown.row.region }], room: null }, bed),
  );
  const [isSplit, setSplit] = useState(false);
  const [isSaving, setSaving] = useState(false);
  const parts = useMemo(() => reshape(mix, space, bed, { isSplit }), [mix, space, bed, isSplit]);
  const others = useMemo(() => othersOn(mix, space, bed, all), [mix, space, bed, all]);

  const showOnMap = usePreview((s) => s.show);
  useEffect(() => {
    const looks = parts.flatMap((part, n) =>
      lowFirst(part.map((one) => ({ ...one, crop: one.before.crop, row: one.before.row }))).map(
        ({ row, crop, region, rowDirectionDeg, plantCount, fit }) =>
          lookOf(
            { ...row, id: `preview-${n}-${row.id}`, region, rowDirectionDeg, plantCount },
            crop,
            bed,
            toCome(crop),
            cropLabel(crop),
            fit.pattern === 'scatter' ? undefined : fit,
          ),
      ),
    );
    const outlines = parts.length > 1 ? parts.flatMap(([one]) => one?.region ?? []) : [];
    showOnMap({
      looks,
      outlines: outlines.map((region) => regionToWorld(bed.shape, region)),
      instead: new Set(mix.map(({ row }) => row.id)),
      among: new Set(),
    });
  }, [showOnMap, parts, mix, bed]);
  useEffect(() => () => showOnMap(null), [showOnMap]);

  const save = async () => {
    setSaving(true);
    const title = isSplit ? `${nameOf(grown)} split in two` : `${nameOf(grown)}: space changed`;
    if (await saved(title, saveSpace(parts, title))) onSaved();
    else setSaving(false);
  };
  const mates = mix.filter((g) => g !== grown).map(({ crop }) => crop);
  const isPossible = Math.max(space.w, space.h) >= 2 * LEAST_CM && canSplit(mix, bed);
  const halves = parts.map((part, n) => ({
    half: parts.length === 1 ? '' : n === 0 ? 'First half: ' : 'Second half: ',
    part,
  }));
  return (
    <div className="flex flex-col gap-4">
      <h3 className="text-heading">{nameOf(grown)}</h3>
      {mates.length > 0 && <p>What shares its ground goes with it: the {cropsWords(mates)}.</p>}
      <SpaceFields space={space} bed={bed} onChange={setSpace} />
      <SwitchRow
        label="Split it in two"
        detail="Two halves side by side, so that one can be cleared or changed by itself."
        checked={isSplit}
        disabled={!isPossible && !isSplit}
        onChange={setSplit}
      />
      <ul className="flex flex-col gap-2">
        {halves.flatMap(({ half, part }) =>
          part.map(({ before, fit }) => (
            <li key={`${half}${before.row.id}`}>
              <span className="font-semibold">
                {half}
                {fit.pattern === 'scatter'
                  ? cropLabel(before.crop)
                  : cropCount(before.crop, fit.count)}
                .
              </span>{' '}
              {fitWords(fit, unit, hostOf(before, mix)?.crop)}.
            </li>
          )),
        )}
      </ul>
      {others.length > 0 && <p>This ground has {nounsOf(others)} in it too.</p>}
      <SaveBar>
        <Button block disabled={isSaving} onClick={() => void save()}>
          {isSplit ? 'Split it in two' : 'Save the space'}
        </Button>
      </SaveBar>
    </div>
  );
}
