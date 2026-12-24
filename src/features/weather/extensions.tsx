import type { SettingsSection } from '@/app/extensions';
import { FrostSection } from './FrostSection';
import { WeatherSection } from './WeatherSection';

/** Straight after the location, which both depend on. */
export const settingsSections: SettingsSection[] = [
  { id: 'weather', order: 14, title: 'Weather', Component: WeatherSection },
  { id: 'frost', order: 16, title: 'Frost dates', Component: FrostSection },
];
