import { describe, expect, it } from 'vitest';
import { builtInCrops } from '@/data/crops';
import { packetsIn } from '@/domain/seeds';
import { packetsNamed, suggestionsFor } from './find';
import { aBox, aPacket } from './test-packets';

describe('finding a packet in the box', () => {
  const packets = packetsIn(
    aBox({
      packets: [
        aPacket('carrot', { varietyName: 'Purple Haze' }),
        aPacket('carrot', { varietyName: 'Nantes 2' }),
        aPacket('leek'),
      ],
    }),
  );
  const named = (search: string) => packetsNamed(packets, search).map((p) => p.packet.varietyName);

  it('goes by the crop or the variety, also one that the library does not know', () => {
    expect(named('carrots')).toEqual(['Nantes 2', 'Purple Haze']);
    expect(named('purple')).toEqual(['Purple Haze']);
    expect(named('purpel haze')).toEqual(['Purple Haze']);
    expect(named('leek')).toEqual(['']);
    expect(named('parsnip')).toEqual([]);
    expect(named(' ')).toHaveLength(3);
  });
});

describe('what a new packet is of', () => {
  const found = (typed: string) =>
    suggestionsFor(builtInCrops, typed).map(({ crop, varietyName, isNew }) => [
      crop.id,
      varietyName,
      isNew ?? false,
    ]);

  it('follows from the name of a variety alone', () => {
    expect(found('nantes')[0]).toEqual(['carrot', 'Nantes 2', false]);
    expect(found('musselburgh')).toEqual([['leek', 'Musselburgh', false]]);
    expect(found('zucchini defender')).toEqual([['courgette', 'Defender', false]]);
    // Two crops have a variety of this name, so there is something to choose.
    expect(found('sungold')).toHaveLength(2);
  });

  it('is a crop when no variety was typed', () => {
    expect(found('leek')[0]).toEqual(['leek', undefined, false]);
  });

  it('can be a variety that is new to the library', () => {
    expect(found('carrot purple haze')).toEqual([['carrot', 'Purple Haze', true]]);
    expect(found('purple haze')).toEqual([]);
    expect(found('')).toEqual([]);
  });
});
