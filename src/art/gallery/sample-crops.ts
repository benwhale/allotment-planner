/**
 * A few crops for each archetype, in the colours the crop data gives them, for the gallery and
 * for the browser tests. A drawing that only ever meets its own default colour hides problems: a
 * courgette is as green as its leaf, and garlic is nearly white. This is not the crop list, which
 * lives in `src/data/crops`; these are stand-ins so that the art can be judged on its own.
 */
import type { GlyphKey } from '@/domain/types';

export interface SampleCrop {
  glyph: GlyphKey;
  name: string;
  /** As `Crop.colour` is written: a hex colour, seen in daylight. */
  colour: string;
}

export const SAMPLE_CROPS: readonly SampleCrop[] = [
  { glyph: 'allium', name: 'Onion', colour: '#C98A3A' },
  { glyph: 'allium', name: 'Garlic', colour: '#E6DDE6' },
  { glyph: 'allium', name: 'Red onion', colour: '#8E3A5E' },
  { glyph: 'artichoke', name: 'Green globe artichoke', colour: '#7C9A5B' },
  { glyph: 'beet', name: 'Beetroot', colour: '#8E1F45' },
  { glyph: 'beet', name: 'Rainbow chard', colour: '#E8B23A' },
  { glyph: 'brassica', name: 'Purple sprouting broccoli', colour: '#6B3E75' },
  { glyph: 'brassica', name: 'Cauliflower', colour: '#F1E9D2' },
  { glyph: 'brassica', name: 'Calabrese', colour: '#4F8A4B' },
  { glyph: 'cane-fruit', name: 'Raspberry', colour: '#C2334F' },
  { glyph: 'cane-fruit', name: 'Blackberry', colour: '#3B2A4A' },
  { glyph: 'cucurbit', name: 'Courgette', colour: '#3F7D3A' },
  { glyph: 'cucurbit', name: 'Pumpkin', colour: '#E0842C' },
  { glyph: 'flower', name: 'Calendula', colour: '#F0A02B' },
  { glyph: 'green-manure', name: 'Phacelia', colour: '#7C84C9' },
  { glyph: 'green-manure', name: 'Mustard', colour: '#E9CE3F' },
  { glyph: 'herb', name: 'Chives', colour: '#B08AC9' },
  { glyph: 'herb', name: 'Parsley', colour: '#DDE8B0' },
  { glyph: 'leek', name: 'Leek', colour: '#5E8C7A' },
  { glyph: 'legume-bush', name: 'Broad bean', colour: '#7FA65A' },
  { glyph: 'legume-climbing', name: 'Runner bean', colour: '#D6452F' },
  { glyph: 'legume-climbing', name: 'Climbing French bean', colour: '#F3EFE2' },
  { glyph: 'potato', name: 'First early potato', colour: '#D9BE8B' },
  { glyph: 'rhubarb', name: 'Rhubarb', colour: '#C2405A' },
  { glyph: 'root', name: 'Carrot', colour: '#E8792B' },
  { glyph: 'root', name: 'Parsnip', colour: '#EBDDB4' },
  { glyph: 'salad', name: 'Hearting lettuce', colour: '#A5CF63' },
  { glyph: 'salad', name: 'Red lettuce', colour: '#8E2F4C' },
  { glyph: 'soft-fruit', name: 'Blackcurrant', colour: '#3A2E52' },
  { glyph: 'soft-fruit', name: 'Gooseberry', colour: '#9DBB5A' },
  { glyph: 'strawberry', name: 'Strawberry', colour: '#D3202F' },
  { glyph: 'sweetcorn', name: 'Sweetcorn', colour: '#F0C73C' },
  { glyph: 'tomato', name: 'Tomato', colour: '#C8352B' },
  { glyph: 'tomato', name: 'Green pepper', colour: '#4E8B3F' },
  { glyph: 'tree', name: 'Apple', colour: '#B8392E' },
  { glyph: 'tree', name: 'Cooking apple', colour: '#8FB04E' },
  { glyph: 'tree', name: 'Plum', colour: '#6A3A6E' },
];
