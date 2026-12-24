import { describe, expect, it } from 'vitest';
import type { Crop, Variety } from '../../../domain/types';
import { buildCatalogue, builtInCatalogue, searchCrops, withVariety } from '..';

const leek = builtInCatalogue.crop('leek') as Crop;
const oca: Crop = { ...leek, id: 'oca', name: 'Oca', aliases: ['new zealand yam'], varieties: [] };
const heirloom: Variety = { id: 'grandads', name: "Grandad's" };

describe('catalogue', () => {
  it('looks up crops and varieties, sorted by name', () => {
    expect(leek.name).toBe('Leek');
    expect(builtInCatalogue.variety('leek', 'musselburgh')?.name).toBe('Musselburgh');
    expect(builtInCatalogue.variety('leek', undefined)).toBeUndefined();
    expect(builtInCatalogue.crop('triffid')).toBeUndefined();
    const names = builtInCatalogue.crops.map((c) => c.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, 'en-GB')));
  });

  it("treats the user's own crop like any other", () => {
    const catalogue = buildCatalogue([{ crop: oca }], [{ cropId: 'oca', variety: heirloom }]);
    expect(catalogue.crop('oca')?.varieties).toEqual([heirloom]);
    expect(catalogue.crops).toContainEqual({ ...oca, varieties: [heirloom] });
    expect(catalogue.isCustom('oca')).toBe(true);
    expect(catalogue.isCustom('leek')).toBe(false);
    expect(searchCrops(catalogue.crops, 'yam')[0]?.crop.id).toBe('oca');
  });

  it("adds the user's varieties after the built-in ones", () => {
    const catalogue = buildCatalogue([], [{ cropId: 'leek', variety: heirloom }]);
    expect(catalogue.crop('leek')?.varieties.map((v) => v.id)).toEqual([
      ...leek.varieties.map((v) => v.id),
      'grandads',
    ]);
    expect(leek.varieties).not.toContain(heirloom); // the built-in library is untouched
  });

  it('lets an edited crop or variety replace the built-in one', () => {
    const catalogue = buildCatalogue(
      [{ crop: { ...leek, notes: 'Mine' } }],
      [{ cropId: 'leek', variety: { id: 'musselburgh', name: 'Musselburgh', notes: 'Tough' } }],
    );
    expect(catalogue.crop('leek')?.notes).toBe('Mine');
    expect(catalogue.variety('leek', 'musselburgh')?.notes).toBe('Tough');
    expect(catalogue.crops).toHaveLength(builtInCatalogue.crops.length);
  });

  it('ignores a variety whose crop has gone', () => {
    const catalogue = buildCatalogue([], [{ cropId: 'triffid', variety: heirloom }]);
    expect(catalogue.crop('triffid')).toBeUndefined();
  });

  it("applies a variety's own size over the crop's", () => {
    const courgette = builtInCatalogue.crop('courgette') as Crop;
    const compact = withVariety(courgette, builtInCatalogue.variety('courgette', 'astia'));
    expect(compact.spacing.inRowCm).toBeLessThan(courgette.spacing.inRowCm);
    expect(compact.height).toEqual(courgette.height);
    expect(withVariety(courgette, undefined)).toBe(courgette);
  });
});
