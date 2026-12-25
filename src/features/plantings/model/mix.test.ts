import { describe, expect, it } from 'vitest';
import { companyFor, fitOf, gainWords, matesOf } from '@/domain/sharing';
import type { Grown } from './grown';
import { looksOn } from './looks';
import { leaderOf, mixesIn } from './mix';
import { aBed, day, mixGround, onMixGround, threeSisters } from './test-grown';

const today = '2027-01-05';
const [corn, beans, squash] = threeSisters(today);
const leeks = onMixGround(today, 'leek', { region: { ...mixGround, x: 240, w: 60 } });
const sisters = [beans, leeks, squash, corn];

describe('crops that grow among each other', () => {
  it('are found, with the main crop first', () => {
    const idsOf = (some: readonly Grown[]) => some.map((g) => g.row.id);
    expect(mixesIn(sisters).map(idsOf)).toEqual([
      ['sweetcorn', 'winter-squash', 'climbing-french-bean'],
      ['leek'],
    ]);
    expect(idsOf(matesOf(squash, sisters))).toEqual(['sweetcorn', 'climbing-french-bean']);
    expect(matesOf(leeks, sisters)).toEqual([]);
  });

  it('are set out round each other, each with a count of its own', () => {
    const counts = [corn, beans, squash, leeks].map((g) => fitOf(g, aBed, sisters).count);
    expect(counts).toEqual([18, 18, 2, 16]);
  });

  it('are drawn like that, also while all of them are only planned', () => {
    const spots = (date: string) =>
      looksOn(sisters, [aBed], date).map((look) => [
        look.plantingId,
        look.positions.length,
        look.planned ?? false,
      ]);
    expect(spots(today)).toEqual([
      ['winter-squash', 2, true],
      ['climbing-french-bean', 18, true],
      ['sweetcorn', 18, true],
      ['leek', 16, true],
    ]);
    // What is tall is drawn over what grows below it.
    expect(spots('2027-07-10')).toEqual([
      ['winter-squash', 2, false],
      ['climbing-french-bean', 18, false],
      ['sweetcorn', 18, false],
      ['leek', 16, false],
    ]);
  });
});

describe('what stands for a crop among others', () => {
  const [sown, failed] = [{ actual: { sowIndoors: '2027-01-02' } }, { failed: true }].map((over) =>
    onMixGround(today, 'sweetcorn', { ...corn.row, ...over }),
  );

  it('is the main crop, for as long as the two go together', () => {
    expect(leaderOf(beans, sisters)).toBe(corn);
    expect(leaderOf(corn, sisters)).toBe(corn);
    expect(leaderOf(leeks, sisters)).toBe(leeks);
    // Beans that are still to come can go elsewhere once the sweetcorn has been sown.
    expect(leaderOf(beans, [sown as Grown, beans])).toBe(beans);
    expect(leaderOf(beans, [failed as Grown, beans])).toBe(beans);
    expect(leaderOf(beans, [beans])).toBe(beans);
  });
});

describe('what there is to say about a crop among others', () => {
  const lettuces = onMixGround(today, 'lettuce-loose-leaf', {
    hostId: 'sweetcorn',
    methodId: 'direct-sow',
    plan: {
      sowDirect: day('2027-06-01'),
      firstHarvest: day('2027-07-10'),
      lastHarvest: day('2027-09-05'),
    },
  });
  const factsOf = (grown: Grown, all: readonly Grown[]) =>
    companyFor(grown, all)?.reasons.map(({ fact, cropId }) => [fact, cropId]);

  it('goes by its host, and by what creeps over the ground among them', () => {
    expect(factsOf(lettuces, [corn, beans, lettuces])).toEqual([['cooler', 'sweetcorn']]);
    expect(factsOf(lettuces, [...sisters, lettuces])).toEqual([
      ['crowded', 'winter-squash'],
      ['cooler', 'sweetcorn'],
    ]);
    const lost = onMixGround(today, 'winter-squash', { ...squash.row, failed: true });
    expect(factsOf(lettuces, [corn, lost, lettuces])).toEqual([['cooler', 'sweetcorn']]);
  });

  it('leaves out the squash for beans, which climb away from it', () => {
    expect(factsOf(beans, sisters)).toEqual([['climbs', 'sweetcorn']]);
    expect(companyFor(corn, sisters)).toBeUndefined();
    expect(companyFor(leeks, sisters)).toBeUndefined();
  });

  it('calls each crop by its own name', () => {
    const company = companyFor(lettuces, [...sisters, lettuces]);
    expect(company?.nounOf('winter-squash')).toBe('winter squashes');
    expect(gainWords(lettuces.crop, corn.crop, company)).toBe(
      'The sweetcorn will shade them in summer, which suits them.',
    );
  });
});
