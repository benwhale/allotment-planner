/** Crop names as they read inside a sentence. For dates see domain/reasons. */
import type { Crop } from '../types';

const PROPER =
  /^(Brussels|French|Florence|Jerusalem|Chinese|New Zealand|Japanese|Swiss|Savoy|Welsh|Egyptian|English|Spanish|African|Mexican|Italian|Greek|Thai|Russian|Hamburg)\b/;

const UNCOUNTED =
  /(garlic|beetroot|sweetcorn|rhubarb|kohlrabi|salsify|horseradish|corn salad|borage|comfrey|tarragon|savory|balm|lavender|trefoil|fenugreek|kale|nero|spinach|lettuce|chard|celery|celeriac|rocket|asparagus|parsley|coriander|dill|chervil|fennel|broccoli|calabrese|endive|chicory|radicchio|purslane|claytonia|basil|mint|thyme|sage|rosemary|oregano|marjoram|phacelia|mustard|rye|clover|buckwheat|choi|mizuna|mangetout|chives|sprouts|tares|cosmos|calendula|cabbage greens|okra|sorrel|lovage|cress|komatsuna|tatsoi|raab)$/i;

/** 'Broad bean' becomes 'broad beans', and 'Garlic' stays 'garlic'. */
export function cropNoun(crop: Pick<Crop, 'name'>): string {
  // 'Tomato (outdoor)' and 'Potato, first early' name the kind after the crop.
  const [, base = crop.name, kind = ''] =
    /^([^(,]+?)\s*(?:[(,]\s*([^)]*)\)?)?$/.exec(crop.name) ?? [];
  const lower = PROPER.test(base) ? base : base.charAt(0).toLowerCase() + base.slice(1);
  const noun = UNCOUNTED.test(lower) || lower.endsWith('s') ? lower : plural(lower);
  if (!kind) return noun;
  const words = kind.charAt(0).toLowerCase() + kind.slice(1);
  return /^(sets|seed|from|grown)/.test(words) ? `${noun} (${words})` : `${words} ${noun}`;
}

function plural(word: string): string {
  if (/(tomato|potato|chilli)$/.test(word)) return `${word}es`;
  if (/(s|x|ch|sh)$/.test(word)) return `${word}es`;
  if (/[^aeiou]y$/.test(word)) return `${word.slice(0, -1)}ies`;
  if (/leaf$/.test(word)) return `${word.slice(0, -4)}leaves`;
  return `${word}s`;
}
