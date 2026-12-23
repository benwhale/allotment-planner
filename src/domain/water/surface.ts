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

/** The repository writes a new bed and its first cover in one go. */
const TOGETHER_MS = 1000;

/**
 * A lookup of cover and mulch by date. A bed whose ledger never mentions a cover (or a mulch) has
 * always had its current one. Otherwise it lay open before the first line, unless the bed was added
 * to the app with that cover on: then the cover was there all along.
 */
export function surfaceHistory(
  bed: Pick<Bed, 'id' | 'cover' | 'mulch' | 'createdAt'>,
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
  const latest = (lines: Amendment[], date: ISODate) => {
    const first = lines[0];
    const cameWithBed = first && Math.abs(first.createdAt - bed.createdAt) < TOGETHER_MS;
    return lines.findLast((a) => a.date <= date) ?? (cameWithBed ? first : undefined);
  };

  return (date) => ({
    cover: covering.length === 0 ? bed.cover : (latest(covering, date)?.cover ?? 'open'),
    mulch: mulching.length === 0 ? bed.mulch : (latest(mulching, date)?.mulch ?? 'none'),
  });
}
