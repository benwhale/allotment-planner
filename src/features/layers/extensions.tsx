/** Ways to look at the beds on the map, one at a time (docs/02-design.md §3.3). */
import type { MapLayer } from '@/app/extensions';
import { gaps } from './gaps';
import { harvest } from './harvest';
import { moisture } from './moisture';
import { rotation } from './rotation';
import { soil } from './soil';

export const mapLayers: MapLayer[] = [moisture, rotation, soil, harvest, gaps];
