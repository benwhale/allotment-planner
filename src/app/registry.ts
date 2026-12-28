/** Finds what features export. Nothing here names a feature. */
import { localKey } from '../env';
import type { AppRoute, Extensions } from './extensions';

type RouteModule = { routes?: AppRoute[] };
type ExtensionModule = Partial<Extensions>;

const routeModules = import.meta.glob<RouteModule>('../features/*/routes.tsx', { eager: true });
const devRouteModules = import.meta.glob<RouteModule>('../**/dev-routes.tsx', { eager: true });
const extensionModules = import.meta.glob<ExtensionModule>('../features/*/extensions.tsx', {
  eager: true,
});

const EXAMPLES_KEY = localKey('examples');
const isExample = (path: string) => path.includes('/features/example/');

/** The example feature stays out of the app unless this device turns it on in the gallery. */
export function examplesOn(): boolean {
  try {
    return localStorage.getItem(EXAMPLES_KEY) === '1';
  } catch {
    return false;
  }
}

export function setExamplesOn(on: boolean): void {
  if (on) localStorage.setItem(EXAMPLES_KEY, '1');
  else localStorage.removeItem(EXAMPLES_KEY);
}

const visible = <T>(modules: Record<string, T>, examples: boolean): [string, T][] =>
  Object.entries(modules).filter(([path]) => examples || !isExample(path));

export function collectRoutes(
  modules: Record<string, RouteModule> = { ...routeModules, ...devRouteModules },
  examples = examplesOn(),
): AppRoute[] {
  return visible(modules, examples).flatMap(([, m]) => m.routes ?? []);
}

export function collectExtensions(
  modules: Record<string, ExtensionModule> = extensionModules,
  examples = examplesOn(),
): Extensions {
  const found: Extensions = {
    todayCards: [],
    plotPanels: [],
    sheetSections: [],
    sheetActions: [],
    mapSources: [],
    mapLayers: [],
    mapTools: [],
    plantingSections: [],
    settingsSections: [],
    planViews: [],
    overlays: [],
  };
  for (const [path, module] of visible(modules, examples)) {
    for (const key of Object.keys(found) as (keyof Extensions)[]) {
      const items = module[key] ?? [];
      const list = found[key] as { id: string; order: number }[];
      for (const item of items) {
        if (list.some((other) => other.id === item.id)) {
          throw new Error(`Two ${key} share the id "${item.id}" (second one in ${path})`);
        }
        list.push(item);
      }
    }
  }
  for (const list of Object.values(found) as { id: string; order: number }[][]) {
    list.sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
  }
  return found;
}

let cached: Extensions | undefined;

export function extensions(): Extensions {
  cached ??= collectExtensions();
  return cached;
}
