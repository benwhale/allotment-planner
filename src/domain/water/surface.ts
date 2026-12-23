/** What lay on a bed on any day, read from its ledger (docs/03-architecture.md §4.6). */
import type { Amendment, Bed, Cover, ISODate, Mulch } from '../types';

export interface BedSurface {
  cover: Cover;
  mulch: Mulch;
}

/** Covers that keep rain out. Fleece and mesh let it through. */
export function blocksRain(cover: Cover): boolean {
  return (
    cover === 'cloche' || cover === 'coldframe' || cover === 'polytunnel' || cover === 'greenhouse'
  );
}

/**
 * A lookup of cover and mulch by date. A bed whose ledger never mentions a cover (or a mulch) has
 * always had its current one; before the first line it lay open.
 */
export function surfaceHistory(
  bed: Pick<Bed, 'id' | 'cover' | 'mulch'>,
  amendments: Amendment[],
): (date: ISODate) => BedSurface {
  const ledger = amendments
    .filter((a) => a.bedId === bed.id)
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) || a.createdAt - b.createdAt || a.id.localeCompare(b.id),
    );
  const covering = ledger.filter((a) => a.kind === 'covered' || a.kind === 'uncovered');
  const mulching = ledger.filter((a) => a.kind === 'mulch' || a.kind === 'mulch-removed');
  const latest = (lines: Amendment[], date: ISODate) => lines.findLast((a) => a.date <= date);

  return (date) => ({
    cover: covering.length === 0 ? bed.cover : (latest(covering, date)?.cover ?? 'open'),
    mulch: mulching.length === 0 ? bed.mulch : (latest(mulching, date)?.mulch ?? 'none'),
  });
}
