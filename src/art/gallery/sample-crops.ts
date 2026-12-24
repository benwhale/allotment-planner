/**
 * A few crops for each archetype, in the colours the crop data gives them, for looking at in the
 * gallery. A drawing that only ever meets its own default colour hides problems: a courgette is as
 * green as its leaf, and garlic is nearly white. This is not the crop list, which lives in
 * `src/data/crops` and which `e2e/art.spec.ts` measures in full.
 */
import type { GlyphKey } from '@/domain/types';
import type { Stage } from '../core/glyph';

export interface SampleCrop {
  glyph: GlyphKey;
  name: string;
  /** As `Crop.colour` is written: a hex colour, seen in daylight. */
  colour: string;
  /** For a crop that never looks like the last stage of its glyph (see `stageToDraw`). */
  matureOnly?: true;
}

export const SAMPLE_CROPS: readonly SampleCrop[] = [
  { glyph: 'allium', name: 'Onion', colour: '#C98A3A' },
  { glyph: 'allium', name: 'Garlic', colour: '#E6DDE6' },
  { glyph: 'allium', name: 'Red onion', colour: '#8E3A5E' },
  { glyph: 'artichoke', name: 'Green globe artichoke', colour: '#7C9A5B' },
  { glyph: 'beet', name: 'Beetroot', colour: '#8E1F45' },
  { glyph: 'beet', name: 'Rainbow chard', colour: '#E8B23A', matureOnly: true },
  { glyph: 'brassica', name: 'Purple sprouting broccoli', colour: '#6B3E75' },
  { glyph: 'brassica', name: 'Cauliflower', colour: '#D9D3B0' },
  { glyph: 'brassica', name: 'Calabrese', colour: '#4E8A5E' },
  { glyph: 'cane-fruit', name: 'Raspberry', colour: '#C2334F' },
  { glyph: 'cane-fruit', name: 'Blackberry', colour: '#3B2A4A' },
  { glyph: 'cucurbit', name: 'Courgette', colour: '#3F7D3A' },
  { glyph: 'cucurbit', name: 'Pumpkin', colour: '#E2711D' },
  { glyph: 'flower', name: 'Calendula', colour: '#EE8A22' },
  { glyph: 'green-manure', name: 'Phacelia', colour: '#8C86C9' },
  { glyph: 'green-manure', name: 'Mustard', colour: '#E9CE3F' },
  { glyph: 'herb', name: 'Chives', colour: '#9A7BB8' },
  { glyph: 'herb', name: 'Parsley', colour: '#4E9A52' },
  { glyph: 'leek', name: 'Leek', colour: '#5E8C7A' },
  { glyph: 'legume-bush', name: 'Broad bean', colour: '#7FA65A' },
  { glyph: 'legume-climbing', name: 'Runner bean', colour: '#D6452F' },
  { glyph: 'legume-climbing', name: 'Climbing French bean', colour: '#6E9F4F' },
  { glyph: 'potato', name: 'First early potato', colour: '#D9BE8B' },
  { glyph: 'rhubarb', name: 'Rhubarb', colour: '#C2405A' },
  { glyph: 'root', name: 'Carrot', colour: '#E8792B' },
  { glyph: 'root', name: 'Parsnip', colour: '#EBDDB4' },
  { glyph: 'salad', name: 'Hearting lettuce', colour: '#A5CF63' },
  { glyph: 'salad', name: 'Red lettuce', colour: '#8E2F4C' },
  { glyph: 'soft-fruit', name: 'Blackcurrant', colour: '#3B2A4A' },
  { glyph: 'soft-fruit', name: 'Gooseberry', colour: '#9DBF57' },
  { glyph: 'strawberry', name: 'Strawberry', colour: '#D3202F' },
  { glyph: 'sweetcorn', name: 'Sweetcorn', colour: '#F0C73C' },
  { glyph: 'tomato', name: 'Tomato', colour: '#C8352B' },
  { glyph: 'tomato', name: 'Green pepper', colour: '#4E8B3F' },
  { glyph: 'tree', name: 'Apple', colour: '#B8392E' },
  { glyph: 'tree', name: 'Cooking apple', colour: '#8FB04E' },
  { glyph: 'tree', name: 'Plum', colour: '#6A3A6E' },
];

/** The stages that show what a crop looks like once it is grown: mature, then its last stage. */
export const grownStages = (crop: SampleCrop): readonly Stage[] => (crop.matureOnly ? [3] : [3, 4]);
