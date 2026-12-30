import { Map as MapIcon } from 'lucide-react';
import {
  type RefObject,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { useMatch, useNavigate, useSearchParams } from 'react-router';
import { create } from 'zustand';
import type { MapTarget, MapTool } from '@/app/extensions';
import {
  ErrorBoundary,
  openQuickActions,
  Screen,
  StandingColumn,
  useExtensions,
  useIsComputer,
  useIsFormBeside,
  useOpenAction,
  usePlotSheet,
  useSheet,
  useSheetHeight,
  useToday,
} from '@/app/shell';
import { type Layout, useLayout, useSetting } from '@/db';
import { isForLooking, PlotMap, useMapStore } from '@/map';
import { IconButton } from '@/ui/Button';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { takeFocus } from '@/ui/focus';
import { CheckAll } from './CheckAll';
import { LayerKey } from './LayerKey';
import { MapControls } from './MapControls';
import { PlotList } from './PlotList';
import { useKeptMarks } from './use-marks';
import { useTurnThatFits } from './use-turn';
import { ViewSheet } from './ViewSheet';

/** Kept while the app is open, so that the tab comes back as it was left. */
const useView = create<{ view: 'map' | 'list'; toggle(): void }>((set) => ({
  view: 'map',
  toggle: () => set((s) => ({ view: s.view === 'map' ? 'list' : 'map' })),
}));

export function PlotScreen() {
  const layout = useLayout();
  const view = useView((s) => s.view);
  const toggle = useView((s) => s.toggle);
  const [isSwitched, setSwitched] = useState(false);
  const isEditing = useMapStore((s) => s.mode === 'edit');
  const toolId = useToolInAddress();
  const layers = useExtensions('mapLayers');
  const panels = useExtensions('plotPanels');
  const tools = useExtensions('mapTools');
  const isComputer = useIsComputer();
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
  // Editing and sketching have panels of their own to work with.
  const toolMode = tools.find(({ id }) => id === toolId)?.mode;
  const isAlone = isEditing || (toolId !== null && toolMode !== 'date');
  const Panel = isComputer && !isAlone ? panels[0]?.Component : undefined;
  // Editing needs the map, also when it was started from the list. Done goes back to that. So does
  // a tool that other screens lead to.
  const shown =
    view === 'list' && !isEditing && !toolId ? (
      <PlotList
        layout={layout}
        layers={layers}
        aside={
          <IconButton
            ref={isSwitched ? takeLostFocus : undefined}
            icon={MapIcon}
            label="Show the map"
            onClick={toggle}
          />
        }
      />
    ) : (
      <PlotMapView
        layout={layout}
        toolId={toolId}
        isBesidePanel={isComputer}
        onShowList={() => {
          setSwitched(true);
          toggle();
        }}
      />
    );
  return (
    <>
      {shown}
      {isComputer && <StandingColumn />}
      {Panel && (
        <ErrorBoundary inline>
          <Panel />
        </ErrorBoundary>
      )}
    </>
  );
}

/** The sheet that led here has gone, and the focus with it. */
const takeLostFocus = (button: HTMLButtonElement | null) => {
  if (document.activeElement === document.body) takeFocus(button);
};

/**
 * The tool that the address has on, `#/plot?tool=<id>`, if there is one of that name. Some stay on
 * under the sheet of a bed.
 */
function useToolInAddress(): string | null {
  const [params] = useSearchParams();
  const isOnPlot = useMatch('/plot') !== null;
  const isOnSheet = useMatch('/plot/:kind/:id') !== null;
  const tool = useExtensions('mapTools').find(({ id }) => id === params.get('tool'));
  return tool && (isOnPlot || (isOnSheet && tool.staysUnderSheets)) ? tool.id : null;
}

function PlotMapView({
  layout,
  toolId,
  isBesidePanel,
  onShowList,
}: {
  layout: Layout;
  toolId: string | null;
  isBesidePanel: boolean;
  onShowList: () => void;
}) {
  const navigate = useNavigate();
  const tools = useExtensions('mapTools');
  // Before the first picture, so that the mode does not come in a moment later.
  useLayoutEffect(() => {
    if (!toolId) return;
    const { setTool, setMode } = useMapStore.getState();
    const mode = tools.find(({ id }) => id === toolId)?.mode;
    if (mode) setMode(mode);
    setTool(toolId);
    return () => {
      setTool(null);
      if (mode) setMode('view');
    };
  }, [toolId, tools]);
  const today = useToday();
  const unit = useSetting('lengthUnit') ?? 'm';
  const hasTextures = useSetting('textures') ?? true;
  const sources = useExtensions('mapSources');
  const layers = useExtensions('mapLayers');
  const lastPressed = useRef<string>(null);
  const frame = useRef<HTMLDivElement>(null);
  const viewButton = useRef<HTMLButtonElement>(null);
  const coveredPx = useCoveredBySheet(frame);
  const viewSheet = useViewSheet();
  // In place of View, or Back from the tool would open that again.
  const switchOn = (id: string) => navigate(`/plot?tool=${id}`, { replace: viewSheet.isOpen });
  useSelectionInAddress();
  useTurnThatFits();
  useKeptMarks();
  const { plot } = layout;
  const Strip = tools.find((tool) => tool.Strip)?.Strip;
  const isInOtherMode = useMapStore((s) => !isForLooking(s));
  // By the address, which is ahead of the store: a line that goes a moment later moves the map.
  const toolOn = tools.find(({ id }) => id === toolId);
  const hasRoomToCheck = !isInOtherMode && (!toolOn || toolOn.mode === 'date');
  // Another day would take the form away that is open beside the map, with what is typed in it.
  const isFormBeside = useIsFormBeside();
  const hidesStrip = useOpenAction() !== null || isFormBeside || isInOtherMode;

  return (
    <Screen
      title={plot.name}
      aside={tools.map(
        ({ id, entry }) =>
          entry && (
            <ToolButton
              key={id}
              id={id}
              entry={{ onPress: () => switchOn(id), ...entry }}
              lastPressed={lastPressed}
            />
          ),
      )}
      fill
      strip={Strip && <Strip />}
      hidesStrip={hidesStrip}
    >
      <div className="absolute inset-0 flex flex-col">
        <LayerKey
          layers={layers}
          onHide={() => viewButton.current?.focus({ preventScroll: true })}
        />
        {hasRoomToCheck && (
          <CheckAll
            layout={layout}
            onDone={() => viewButton.current?.focus({ preventScroll: true })}
          />
        )}
        <div ref={frame} className="relative min-h-0 flex-1">
          <PlotMap
            className="h-full"
            layout={layout}
            today={today}
            sources={sources}
            layers={layers}
            tools={tools}
            onLongPress={openQuickActions}
            isAtEdge
            isBesidePanel={isBesidePanel}
            hasTextures={hasTextures}
            unit={unit}
          >
            <MapControls
              northBearingDeg={plot.northBearingDeg}
              unit={unit}
              coveredPx={coveredPx}
              viewButton={viewButton}
              isViewOpen={viewSheet.isOpen}
              onPressView={viewSheet.toggle}
            />
          </PlotMap>
        </div>
      </div>
      <ViewSheet
        open={viewSheet.isOpen}
        onClose={viewSheet.close}
        layers={layers}
        onShowList={() => {
          viewSheet.close();
          onShowList();
        }}
      />
    </Screen>
  );
}

/**
 * Switches a tool on. If that starts a mode, the title bar goes to the mode, and this button goes
 * with the old one. When the mode ends the button comes back, and takes the focus that the mode's
 * own buttons have left behind.
 */
export function ToolButton({
  id,
  entry,
  lastPressed,
}: {
  id: string;
  entry: Required<NonNullable<MapTool['entry']>>;
  /** Outlives the button. */
  lastPressed: RefObject<string | null>;
}) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (lastPressed.current !== id) return;
    lastPressed.current = null;
    if (document.activeElement === document.body) button.current?.focus({ preventScroll: true });
  }, [id, lastPressed]);
  return (
    <IconButton
      ref={button}
      icon={entry.icon}
      label={entry.label}
      onClick={() => {
        lastPressed.current = id;
        entry.onPress();
      }}
    />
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

/**
 * The choices about the view. They make way for the sheet of whatever is selected, and there are none
 * in a mode that shows the plot its own way.
 */
function useViewSheet() {
  const { isOpen: isInAddress, open, close } = usePlotSheet('view');
  const hasSelection = useMapStore((s) => s.selection !== null);
  const isInMode = useMapStore((s) => !isForLooking(s));
  const leave = useEffectEvent(close);
  useEffect(() => {
    if (isInMode) leave(); // or it would be back when the mode ends
  }, [isInMode]);
  const isOpen = isInAddress && !hasSelection && !isInMode;
  const show = () => {
    // Not left to the address: it may never be drawn with a bed that was tapped only just before.
    useMapStore.getState().select(null);
    open();
  };
  return { isOpen, close, toggle: isInMode ? undefined : isOpen ? close : show };
}

/** How much of the map the sheet covers, in pixels. */
function useCoveredBySheet(frame: RefObject<HTMLElement | null>): number {
  const sheetHeight = useSheetHeight();
  const [coveredPx, setCoveredPx] = useState(0);
  useLayoutEffect(() => {
    // The sheet starts at the bottom of the window, and the map ends above the tab bar.
    const below = window.innerHeight - (frame.current?.getBoundingClientRect().bottom ?? 0);
    setCoveredPx(Math.max(0, sheetHeight - below));
  }, [frame, sheetHeight]);
  return coveredPx;
}
