import type { LucideIcon } from 'lucide-react';
import type { Conditions } from '../domain/weather';
import { cn } from './cn';
import { TodayIcon } from './icons';
import {
  CloudyIcon,
  DrizzleIcon,
  FogIcon,
  RainIcon,
  ShowersIcon,
  SleetIcon,
  SnowIcon,
  SunnySpellsIcon,
  ThunderIcon,
} from './icons/weather';

/** Blue is water, so a day that brings some is blue. The rest are ink. */
const icons: Record<Conditions, [icon: LucideIcon, colour: string]> = {
  sunny: [TodayIcon, 'text-ink'],
  bright: [SunnySpellsIcon, 'text-ink'],
  cloudy: [CloudyIcon, 'text-ink'],
  fog: [FogIcon, 'text-ink'],
  drizzle: [DrizzleIcon, 'text-water'],
  rain: [RainIcon, 'text-water'],
  showers: [ShowersIcon, 'text-water'],
  sleet: [SleetIcon, 'text-water'],
  snow: [SnowIcon, 'text-water'],
  thunder: [ThunderIcon, 'text-water'],
};

/** A picture of a day's weather. The word for it stands beside it, so it is never read alone. */
export function WeatherIcon({
  conditions,
  className = 'size-6',
}: {
  conditions: Conditions;
  className?: string;
}) {
  const [Icon, colour] = icons[conditions];
  return <Icon aria-hidden className={cn('shrink-0', colour, className)} />;
}
