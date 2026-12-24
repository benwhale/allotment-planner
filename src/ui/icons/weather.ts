/**
 * The weather, drawn like the app's other icons: a solid cloud, with what it brings under it.
 * `WeatherIcon` picks the one for a day.
 */
import { icon, type Shape, solid } from './draw';

/** High in its box, with room for what falls. */
const highCloud: Shape = [
  'path',
  { d: 'M7 13.5a4.5 4.5 0 0 1-.4-9 6 6 0 0 1 11.3 1.6A3.75 3.75 0 0 1 17.5 13.5z', ...solid },
];

/** Low and to the left, with the sun looking over it. Smaller and higher when it brings rain. */
const cloudAndSun = (transform?: string): Shape[] => {
  const place = transform ? { transform } : {};
  return [
    [
      'path',
      { d: 'M13.5 21.5H7a4.75 4.75 0 1 1 4.7-5.5h1.8a2.75 2.75 0 0 1 0 5.5z', ...solid, ...place },
    ],
    [
      'path',
      {
        d: 'M17.6 13.6a4 4 0 0 0-7-3.4M13.7 3v1.6M6.6 6l1.1 1.1M20.8 6l-1.1 1.1M23 12.2h-1.5',
        ...place,
      },
    ],
  ];
};

export const CloudyIcon = icon('cloudy', [
  ['path', { d: 'M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9z', ...solid }],
]);
export const SunnySpellsIcon = icon('sunny-spells', cloudAndSun());
export const FogIcon = icon('fog', [highCloud, ['path', { d: 'M4.5 17.8h15M7.5 22h9' }]]);
export const DrizzleIcon = icon('drizzle', [
  highCloud,
  ['path', { d: 'M7 18.5h.01M12 21.5h.01M17 18.5h.01', strokeWidth: 3.2 }],
]);
export const RainIcon = icon('rain', [
  highCloud,
  ['path', { d: 'M7.7 17.7 6.3 21.9M12.7 17.7l-1.4 4.2M17.7 17.7l-1.4 4.2' }],
]);
export const ShowersIcon = icon('showers', [
  ...cloudAndSun('translate(1 -1.4) scale(0.9)'),
  ['path', { d: 'M7.8 20.9 7.2 22.6M13 20.9 12.4 22.6' }],
]);
export const SleetIcon = icon('sleet', [
  highCloud,
  ['path', { d: 'M7.7 17.7 6.3 21.9M17.7 17.7l-1.4 4.2' }],
  ['path', { d: 'M12 20h.01', strokeWidth: 3.6 }],
]);
export const SnowIcon = icon('snow', [
  highCloud,
  [
    'path',
    { d: 'M6.5 18.3h.01M12 18.3h.01M17.5 18.3h.01M9.2 22h.01M14.8 22h.01', strokeWidth: 3.6 },
  ],
]);
export const ThunderIcon = icon('thunder', [
  highCloud,
  ['path', { d: 'M13.2 16.8 8.9 20.8h3l-1.3 2.9 4.9-4.4h-3l1.5-2.5z', ...solid, strokeWidth: 1 }],
]);
