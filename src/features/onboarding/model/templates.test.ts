import { describe, expect, it } from 'vitest';
import { BedSchema } from '@/domain/types';
import { bedsOf, templates } from './templates';

describe('what a new plot can start from', () => {
  it('has its beds on the plot, clear of each other, with paths for a barrow', () => {
    for (const { widthCm, heightCm, beds, title } of templates) {
      for (const [i, { x, y, w, h }] of beds.entries()) {
        expect(x, title).toBeGreaterThanOrEqual(0);
        expect(x + w, title).toBeLessThanOrEqual(widthCm);
        expect(y + h, title).toBeLessThanOrEqual(heightCm);
        for (const other of beds.slice(i + 1)) {
          const across = Math.max(other.x - (x + w), x - (other.x + other.w));
          const down = Math.max(other.y - (y + h), y - (other.y + other.h));
          expect(Math.max(across, down), title).toBeGreaterThanOrEqual(60);
        }
      }
    }
  });

  it('says how many beds it has', () => {
    for (const { beds, detail } of templates) {
      if (beds.length > 0) expect(detail).toContain(`${beds.length} beds`);
    }
  });

  it('makes beds that can be stored', () => {
    const stored = { id: 'bed', createdAt: 0, updatedAt: 0, deletedAt: null, rev: 0 };
    for (const bed of templates.flatMap((t) => bedsOf(t, 'plot', 'loam'))) {
      expect(() => BedSchema.parse({ ...stored, ...bed })).not.toThrow();
    }
  });
});
