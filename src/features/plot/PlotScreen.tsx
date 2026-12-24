import { List, Map as MapIcon, Maximize, Minus, Plus } from 'lucide-react';
import { type RefObject, useEffect, useRef } from 'react';
import { useMatch } from 'react-router';
import { create } from 'zustand';
import type { MapTarget } from '@/app/extensions';
import {
  openQuickActions,
  Screen,
  useExtensions,
  useSheet,
  useSheetHeight,
  useToday,
} from '@/app/shell';
import { type Layout, useLayout, useSetting } from '@/db';
import { PlotMap, useMapStore } from '@/map';
import { IconButton } from '@/ui/Button';
import { cn } from '@/ui/cn';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { formatLength } from '@/ui/format';
import { PlotList } from './PlotList';

/** Kept while the app is open, so that the tab comes back as it was left. */
const useView = create<{ view: 'map' | 'list'; toggle(): void }>((set) => ({
  view: 'map',
  toggle: () => set((s) => ({ view: s.view === 'map' ? 'list' : 'map' })),
}));

export function PlotScreen() {
  const layout = useLayout();
  const view = useView((s) => s.view);
  const toggle = useView((s) => s.toggle);
  if (!layout) {
    return (
      <Screen title="Plot">
        {layout === undefined ? (
          <Loading />
        ) : (
          <EmptyState icon={MapIcon} title="No plot yet">
            Bring one back from a backup in Settings.
          </EmptyState>
        )}
      </Screen>
    );
  }
  return view === 'list' ? (
    <PlotList
      layout={layout}
      aside={<IconButton icon={MapIcon} label="Show the map" onClick={toggle} />}
    />
  ) : (
    <PlotMapView layout={layout} onShowList={toggle} />
  );
}

function PlotMapView({ layout, onShowList }: { layout: Layout; onShowList: () => void }) {
  const today = useToday();
  const unit = useSetting('lengthUnit') ?? 'm';
  const sources = useExtensions('mapSources');
  const layers = useExtensions('mapLayers');
  const tools = useExtensions('mapTools');
  const frame = useRef<HTMLDivElement>(null);
  useSelectionInAddress();
  useSheetInset(frame);
  const { plot } = layout;

  return (
    <Screen
      title={plot.name}
      subtitle={`${formatLength(plot.widthCm, unit)} by ${formatLength(plot.heightCm, unit)}`}
      aside={<IconButton icon={List} label="Show as a list" onClick={onShowList} />}
      fill
    >
      <div ref={frame} className="absolute inset-0">
        <PlotMap
          className="h-full"
          layout={layout}
          today={today}
          sources={sources}
          layers={layers}
          tools={tools}
          onLongPress={openQuickActions}
        >
          <ZoomButtons />
        </PlotMap>
      </div>
    </Screen>
  );
}

const ZOOM_STEP = 1.5;

/** Three buttons, the gaps between them and a margin at both ends. */
const ZOOM_COLUMN_PX = 3 * 48 + 2 * 12 + 2 * 16;

/** Everything a pinch does, for one thumb. They ride above the sheet, side by side if it is high. */
function ZoomButtons() {
  const { zoomBy, fit } = useMapStore.getState();
  const bottom = useMapStore((s) => s.insets.bottom);
  const isShort = useMapStore((s) => s.viewport.height - s.insets.bottom < ZOOM_COLUMN_PX);
  return (
    <div
      className={cn(
        'absolute right-4 flex gap-3 transition-[bottom] duration-250 ease-ui',
        isShort ? 'flex-row-reverse' : 'flex-col',
      )}
      style={{ bottom: bottom + 16 }}
    >
      <IconButton raised icon={Plus} label="Zoom in" onClick={() => zoomBy(ZOOM_STEP)} />
      <IconButton raised icon={Minus} label="Zoom out" onClick={() => zoomBy(1 / ZOOM_STEP)} />
      <IconButton raised icon={Maximize} label="Show the whole plot" onClick={fit} />
    </div>
  );
}

const isSame = (a: MapTarget | null, b: MapTarget | null) => a?.kind === b?.kind && a?.id === b?.id;
const kinds: readonly string[] = ['bed', 'tree', 'structure', 'area'] satisfies MapTarget['kind'][];

/** The open sheet and the map's selection are one thing: when either changes, the other follows. */
function useSelectionInAddress(): void {
  const { kind = '', id } = useMatch('/plot/:kind/:id')?.params ?? {};
  const target = kinds.includes(kind) && id ? ({ kind, id } as MapTarget) : null;
  const sheet = useSheet();
  const latest = useRef({ target, sheet });
  useEffect(() => {
    latest.current = { target, sheet };
  });

  // biome-ignore lint/correctness/useExhaustiveDependencies: `target` is new every time
  useEffect(() => {
    const { selection, select } = useMapStore.getState();
    if (!isSame(selection, target)) select(target);
  }, [target?.kind, target?.id]);

  useEffect(
    () =>
      useMapStore.subscribe(({ selection }, before) => {
        const { target, sheet } = latest.current;
        if (selection === before.selection || isSame(selection, target)) return;
        // The next tap may come before the new address has been drawn.
        latest.current = { target: selection, sheet };
        if (selection) sheet.open(selection);
        else sheet.close();
      }),
    [],
  );
}

/** Tells the map how much of it the sheet covers. The sheet starts at the bottom of the window. */
function useSheetInset(frame: RefObject<HTMLElement | null>): void {
  const sheetHeight = useSheetHeight();
  useEffect(() => {
    const below = window.innerHeight - (frame.current?.getBoundingClientRect().bottom ?? 0);
    useMapStore.getState().setInsets('sheet', { bottom: Math.max(0, sheetHeight - below) });
  }, [frame, sheetHeight]);
  useEffect(() => () => useMapStore.getState().setInsets('sheet', null), []);
}
