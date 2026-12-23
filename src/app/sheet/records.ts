import { useRow } from '../../db';
import type { Area, Bed, Structure, Tree } from '../../domain/types';
import { formatLength, formatSize, type LengthUnit } from '../../ui/format';
import type { MapTarget } from '../extensions';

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

export type TargetRecord = Bed | Tree | Structure | Area;

/** The record behind a target; null when there is none (any more). */
export function useTargetRecord(target: MapTarget | null): TargetRecord | null | undefined {
  return useRow(tables[target?.kind ?? 'bed'], target?.id);
}

const areaWords: Record<Area['kind'], string> = {
  path: 'Path',
  grass: 'Grass',
  hedge: 'Hedge',
  fence: 'Fence',
  pond: 'Pond',
  other: 'Area',
};

export function describeTarget(record: TargetRecord, unit: LengthUnit) {
  if ('canopyRadiusCm' in record) {
    return {
      name: record.name,
      size: `${formatLength(record.canopyRadiusCm * 2, unit)} wide, ${formatLength(record.heightCm, unit)} tall`,
    };
  }
  const name = record.name ?? ('kind' in record ? areaWords[record.kind as Area['kind']] : 'Area');
  return { name, size: formatSize(record.shape, unit) };
}
