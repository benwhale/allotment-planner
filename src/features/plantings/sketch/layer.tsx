/** What the sketch adds to the plot: a tile for each crop, and a sign on each bed. */
import { useMemo } from 'react';
import { regionToWorld } from '@/domain/geometry';
import { cased, paintBed, useMapStore, useTextMeasure } from '@/map';
import type { MapLayer, MapSource, SceneNode } from '@/map/types';
import { usePlantings } from '../data';
import { CropMark, SignMark } from './components/marks';
import { groupOf } from './flags';
import { signFills, signWords } from './signs';
import { useSketch } from './store';
import { marksOn, tileOf } from './tiles';

/** The id of the tool, which is also its name in the address. */
export const SKETCH = 'sketch';

const none: readonly never[] = [];

export const sketchMarks: MapLayer = {
  id: 'sketch-marks',
  order: 95,
  label: 'Sketch',
  kind: 'always',
  useNodes(scene) {
    const isOn = useMapStore((s) => s.toolId === SKETCH);
    const zoom = useMapStore((s) => s.camera.zoom);
    const turn = useMapStore((s) => s.turn);
    const measure = useTextMeasure();
    const all = usePlantings();
    const signs = useSketch((s) => s.signs);
    const flags = useSketch((s) => s.flags);
    const held = useSketch((s) => s.held);
    const picked = useSketch((s) => (s.open?.what === 'plan' ? s.open.id : undefined));
    return useMemo((): readonly SceneNode[] => {
      if (!isOn || !all) return none;
      const known = new Map(all.map((grown) => [grown.row.id, grown]));
      const picking = known.get((held?.kind === 'plan' ? held.id : picked) ?? '');
      const chosen = picking && tileOf(picking, all);
      const marks = marksOn(scene, all, { zoom, turn, measure, hasSigns: signs !== null });
      return marks.flatMap(({ bed, label, looks, name, px, tiles, sign }): SceneNode[] => {
        const { short: _, moisture: __, ...plate } = label;
        const kind = signs?.[bed.id];
        const fill = kind && signFills[kind];
        return [
          name === null
            ? { key: label.key, band: 'labels', type: 'custom', content: null }
            : { ...plate, text: name },
          ...(fill ? [paintBed(bed, fill)] : []),
          // The dashes of a bed that is free would only be more to look at beside its sign.
          ...(kind
            ? [
                {
                  key: `bed:${bed.id}:empty`,
                  band: 'plants',
                  type: 'custom',
                  content: null,
                } as const,
              ]
            : []),
          ...tiles.flatMap(({ id, x, y }): SceneNode[] => {
            const [look, grown] = [looks.get(id), known.get(id)];
            if (!look || !grown) return [];
            const isChosen = tileOf(grown, all) === chosen;
            const flag = grown.status === 'planned' ? flags[groupOf(grown.row)] : undefined;
            return [
              ...(isChosen
                ? cased(
                    {
                      key: `sketch:${id}:ground`,
                      band: 'overlay',
                      type: 'shape',
                      shape: look.region ? regionToWorld(bed.shape, look.region) : bed.shape,
                    },
                    'var(--map-selection)',
                    { dashPx: [5, 4] },
                  )
                : []),
              {
                key: `sketch:${id}`,
                band: 'badges',
                type: 'mark',
                at: { x, y },
                content: (
                  <CropMark
                    crop={grown.crop}
                    px={px}
                    others={look.others}
                    isPlanned={look.planned}
                    isInHand={isChosen}
                    // The signs of the beds are for what is in hand, and these are not.
                    flag={signs ? undefined : flag}
                  />
                ),
              },
            ];
          }),
          ...(kind && sign
            ? [
                {
                  key: `sketch:${bed.id}:sign`,
                  band: 'badges',
                  type: 'mark',
                  at: sign,
                  content: <SignMark sign={kind} px={px} />,
                } as const,
              ]
            : []),
        ];
      });
    }, [scene, all, isOn, zoom, turn, measure, signs, flags, held, picked]);
  },
};

/** Says the sign of each bed with its name, for whoever goes from bed to bed without seeing them. */
export const sketchWords: MapSource = {
  id: 'sketch-signs',
  order: 90,
  useLooks: () => {
    const signs = useSketch((s) => s.signs);
    return useMemo(
      () => ({
        beds: Object.fromEntries(
          Object.entries(signs ?? {}).map(([id, sign]) => [
            id,
            { spoken: [signWords[sign].toLowerCase()] },
          ]),
        ),
      }),
      [signs],
    );
  },
};
