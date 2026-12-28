import { describe, expect, it } from 'vitest';
import { builtInCatalogue } from '@/data/crops';
import { frost } from '@/domain/schedule/test-crops';
import { type Packet, packetsFor } from '@/domain/seeds';
import type { Crop, CropMethod, SeedPacket } from '@/domain/types';
import type { VarietyChoice } from './known';
import { takenFrom } from './packet';

const cropOf = (id: string) => builtInCatalogue.crop(id) as Crop;
const [leek, onion] = [cropOf('leek'), cropOf('onion')];
const wayOf = (crop: Crop, id: CropMethod['id']) => crop.methods.find((m) => m.id === id);

const aPacket = (id: string, crop: Crop, over: Partial<SeedPacket> = {}): SeedPacket => ({
  id,
  cropId: crop.id,
  varietyName: '',
  packedYear: 2027,
  createdAt: 0,
  updatedAt: 0,
  deletedAt: null,
  rev: 1,
  ...over,
});
const inBox = (crop: Crop, packets: SeedPacket[]): Packet[] =>
  packetsFor({ packets, crops: builtInCatalogue.crop, frost, today: '2027-01-05' }, crop);

const musselburgh = aPacket('p1', leek, { varietyId: 'musselburgh', varietyName: 'Musselburgh' });
const typed = aPacket('p2', leek, { varietyName: 'Dad’s own' });
const noName = aPacket('p3', leek);
const old = aPacket('p4', leek, { varietyName: 'Worn', packedYear: 2019 });

describe('what a planting is started from', () => {
  const take = (
    choice: VarietyChoice,
    packets: SeedPacket[],
    { mayPick = true, method }: { mayPick?: boolean; method?: CropMethod | undefined } = {},
    crop = leek,
  ) => {
    const { variety, packet } = takenFrom(choice, crop, inBox(crop, packets), { method, mayPick });
    expect(packet?.packet.id).toBe(variety.packetId);
    return variety;
  };
  const fromP1 = { id: 'musselburgh', name: 'Musselburgh', packetId: 'p1' };

  it('is the packet that goes without saying, with its variety', () => {
    expect(take({}, [musselburgh])).toEqual(fromP1);
    expect(take({}, [musselburgh, old])).toEqual(fromP1);
    expect(take({ name: 'musselburgh' }, [musselburgh, typed])).toEqual(fromP1);
    // Nobody knows which of two varieties it is to be, and old seed is a choice to make.
    expect(take({}, [musselburgh, typed])).toEqual({});
    expect(take({}, [old])).toEqual({});
    expect(take({ id: 'oarsman', name: 'Oarsman' }, [musselburgh])).toEqual({
      id: 'oarsman',
      name: 'Oarsman',
    });
  });

  it('is none when somebody said so, or when the app is not to choose', () => {
    expect(take({ packetId: null }, [musselburgh])).toEqual({});
    expect(take({}, [musselburgh], { mayPick: false })).toEqual({});
    expect(take({ packetId: 'p1' }, [musselburgh], { mayPick: false })).toEqual(fromP1);
  });

  it('is the packet that somebody chose, which says what variety that is', () => {
    const packets = [musselburgh, typed, noName, old];
    expect(take({ packetId: 'p2' }, packets)).toEqual({ name: 'Dad’s own', packetId: 'p2' });
    expect(take({ id: 'oarsman', name: 'Oarsman', packetId: 'p4' }, packets)).toEqual({
      name: 'Worn',
      packetId: 'p4',
    });
    // A packet without a name can hold any variety.
    expect(take({ id: 'oarsman', name: 'Oarsman', packetId: 'p3' }, packets)).toEqual({
      id: 'oarsman',
      name: 'Oarsman',
      packetId: 'p3',
    });
  });

  it('is another packet when the one that the list names is not there any more', () => {
    expect(take({ packetId: 'gone' }, [musselburgh])).toEqual(fromP1);
    const empty = { ...musselburgh, id: 'empty', amount: 'empty' as const };
    expect(take({ ...fromP1, packetId: 'empty' }, [empty, musselburgh])).toEqual(fromP1);
    expect(take({ packetId: 'gone' }, [musselburgh], { mayPick: false })).toEqual({});
  });

  it('is only for the way of growing that starts from it', () => {
    const seed = aPacket('seed', onion);
    const sets = aPacket('sets', onion, { unit: 'sets', varietyName: 'Sturon' });
    const [fromSets, fromSeed] = [wayOf(onion, 'sets'), wayOf(onion, 'indoor-sow')];
    const { id, name } = onion.varieties.find((v) => v.name === 'Sturon') ?? { name: 'Sturon' };
    const sturon = { id, name, packetId: 'sets' };
    expect(take({}, [seed, sets], { method: fromSets }, onion)).toEqual(sturon);
    expect(take({}, [seed, sets], { method: fromSeed }, onion)).toEqual({ packetId: 'seed' });
    expect(take({ packetId: 'sets' }, [seed, sets], {}, onion)).toEqual(sturon);
    // It was ticked before, and then the user turned to another way.
    expect(take({ packetId: 'sets' }, [seed, sets], { method: fromSeed }, onion)).toEqual({});
  });
});

describe('what was started today', () => {
  const garlic = cropOf('garlic');
  const date = '2027-03-20';
  const took = (crop: Crop, as: 'sown' | 'planted', packets: SeedPacket[]) =>
    takenFrom({}, crop, inBox(crop, packets), {
      method: undefined,
      started: { as, date },
      mayPick: true,
    }).variety.packetId;
  it('came out of the box as seed when it was sown, and as sets or cloves when it was planted', () => {
    expect(took(leek, 'sown', [noName])).toBe('p3');
    expect(took(leek, 'planted', [noName])).toBeUndefined();
    expect(took(garlic, 'planted', [aPacket('g', garlic)])).toBe('g');
    const seed = aPacket('seed', onion, { unit: 'seeds' });
    const sets = aPacket('sets', onion, { unit: 'sets' });
    expect(took(onion, 'planted', [sets])).toBe('sets');
    expect(took(onion, 'planted', [seed])).toBeUndefined();
    expect(took(onion, 'sown', [sets])).toBeUndefined();
    expect(took(onion, 'sown', [sets, seed])).toBe('seed');
  });
});
