import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { frost } from '@/domain/schedule/test-crops';
import { companionsOf, guestOptions, pickedOf } from './model/guests';
import { asPlanting } from './model/mix';
import { proposalFor } from './model/subject';
import { aBed, libraryCrop, threeSisters } from './model/test-grown';
import { previewOf } from './preview';

const today = '2027-01-05';
const place = { bed: aBed, neighbours: [], frost, today };
const idsOf = (some: readonly { plantingId: string }[]) => some.map((look) => look.plantingId);

describe('what is shown on the map before it is saved', () => {
  it('has the crops that are ticked with it round its plants, and what is tall over the rest', () => {
    const corn = proposalFor({ crop: libraryCrop('sweetcorn'), variety: undefined }, {}, place);
    const main = asPlanting(corn, place, { id: 'main', plotId: 'plot', bedId: 'bed' });
    if (!main) throw new Error('no sweetcorn');
    const ticked = ['climbing-french-bean', 'winter-squash'];
    const guests = pickedOf(guestOptions([main], ticked, place, { cropOf: builtInCatalogue.crop }));
    const { looks, outlines } = previewOf(corn, aBed, { companions: companionsOf(guests) });
    expect(idsOf(looks)).toEqual([
      'preview-new-winter-squash',
      'preview-new-climbing-french-bean',
      'preview-0',
    ]);
    expect(looks.map((look) => look.positions.length)).toEqual([3, 21, 21]);
    expect(outlines).toEqual([aBed.shape]);
  });

  it('leaves what it grows among in sight, and is drawn below what is taller', () => {
    const [corn, beans, squash] = threeSisters(today);
    const lettuces = proposalFor(
      { crop: libraryCrop('lettuce-hearting'), variety: undefined },
      { among: [corn, beans, squash] },
      place,
    );
    const { among, below, instead, looks } = previewOf(lettuces, aBed);
    expect([...among]).toEqual(['sweetcorn', 'climbing-french-bean', 'winter-squash']);
    expect(below).toBe('winter-squash');
    expect([...instead]).toEqual([]);
    expect(looks[0]?.positions).toEqual(lettuces.sowings[0]?.fit.positions);
  });

  it('takes the place of a plan and of what goes along with it', () => {
    const [corn, beans] = threeSisters(today);
    const proposal = proposalFor(corn, {}, place);
    const fit = proposal.sowings[0]?.fit;
    if (!fit) throw new Error('no sowing');
    const { instead } = previewOf(proposal, aBed, {
      instead: [corn],
      companions: [{ grown: beans, fit }],
    });
    expect([...instead]).toEqual(['sweetcorn', 'climbing-french-bean']);
  });
});
