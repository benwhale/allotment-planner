import { useRow } from '../../db';
import { nameOf } from '../../domain/names';
import type { MapState, MapTurn } from '../../map';
import { formatLength, formatSize, type LengthUnit } from '../../ui/format';
import type { MapTarget, SheetAction, SheetSection, TargetRecord } from '../extensions';

const tables = {
  bed: 'beds',
  tree: 'trees',
  structure: 'structures',
  area: 'areas',
} as const satisfies Record<MapTarget['kind'], string>;

const isKind = (kind: string | undefined): kind is MapTarget['kind'] =>
  kind !== undefined && Object.hasOwn(tables, kind);

export function parseTarget(kind?: string, id?: string): MapTarget | null {
  return isKind(kind) && id ? { kind, id } : null;
}

/** The record behind a target; null when there is none (any more). */
export function useTargetRecord(target: MapTarget | null): TargetRecord | null | undefined {
  return useRow(tables[target?.kind ?? 'bed'], target?.id);
}

/** Whether a section or an action belongs in the sheet of this thing, in this mode of the map. */
export function applies(
  item: Pick<SheetSection | SheetAction, 'appliesTo' | 'onlyIf' | 'mode'>,
  kind: MapTarget['kind'],
  record: TargetRecord,
  mode: MapState['mode'],
): boolean {
  const { appliesTo, onlyIf, mode: shownIn = 'view' } = item;
  const kinds = typeof appliesTo === 'string' ? [appliesTo] : appliesTo;
  const modes = typeof shownIn === 'string' ? [shownIn] : shownIn;
  return modes.includes(mode) && kinds.includes(kind) && (onlyIf?.(record) ?? true);
}

/** Its name and its size, which with `turn` is across and down as they are seen on the map. */
export function describeTarget(record: TargetRecord, unit: LengthUnit, turn?: MapTurn) {
  if ('canopyRadiusCm' in record) {
    return {
      name: nameOf(record),
      size: `${formatLength(record.canopyRadiusCm * 2, unit)} wide, ${formatLength(record.heightCm, unit)} tall`,
    };
  }
  return { name: nameOf(record), size: formatSize(record.shape, unit, turn) };
}
