import { ArrowLeft, CircleHelp } from 'lucide-react';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { useLocation, useMatch, useSearchParams } from 'react-router';
import { repo, useLayout, useSetting } from '../../db';
import { useMapStore } from '../../map';
import { BottomSheet, type SheetSize } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { Section } from '../../ui/Section';
import { Stamp } from '../../ui/Stamp';
import { ErrorBoundary } from '../ErrorBoundary';
import type { MapTarget, SheetAction, SheetSection, TargetRecord } from '../extensions';
import { toastUndo, useExtensions } from '../shell';
import { confirmAll, unchecked } from './check-all';
import { useReportedHeight, useSheetFloor } from './height';
import { useSheetNavigation } from './navigation';
import { applies, describeTarget, parseTarget, useTargetRecord } from './records';
import { useRunAction } from './run-action';

/** The sheet for whatever the address names, such as `#/plot/bed/123`. */
export function ObjectSheet() {
  const match = useMatch('/plot/:kind/:id');
  const target = parseTarget(match?.params.kind, match?.params.id);
  const record = useTargetRecord(target);
  const unit = useSetting('lengthUnit') ?? 'm';
  const { close, closeIfAt, openAction, closeAction } = useSheetNavigation();
  const onHeightChange = useReportedHeight('object');
  const floorPx = useSheetFloor();
  const mode = useMapStore((s) => s.mode);
  const turn = useMapStore((s) => s.turn);
  const { key } = useLocation();
  const [params] = useSearchParams();
  // Other pages have a `do` of their own, such as the planting form of a crop.
  const actionId = target && params.get('do');
  const [size, setSize] = useState<SheetSize>(actionId ? 'half' : 'peek');
  const allSections = useExtensions('sheetSections');
  const allActions = useExtensions('sheetActions');

  // An address left over from something deleted.
  const isGone = target !== null && record === null;
  const leave = useEffectEvent(() => target && closeIfAt(target));
  useEffect(() => {
    if (isGone) leave();
  }, [isGone]);

  const [open, setOpen] = useState(false);
  const sizeBefore = useRef<SheetSize | null>(null);
  // Another mode has other things to show, about a map that must be in view. An action that was open
  // closes with it, and does not bring back the height that the sheet had.
  const sizedIn = useRef(mode);
  useEffect(() => {
    if (sizedIn.current === mode) return;
    sizedIn.current = mode;
    sizeBefore.current = null;
    setSize('peek');
  }, [mode]);
  // Choices need room, and so does the map when they show on it. Afterwards the sheet goes back to
  // the height it had.
  const onActionChange = useEffectEvent((isOpen: boolean) => {
    if (isOpen) {
      // One action can lead to another, as "Log" does. One that a link opened had no sheet before
      // it, and what it did is worth seeing.
      sizeBefore.current ??= open ? size : 'half';
      const action = allActions.find((a) => a.id === actionId);
      setSize(size === 'full' && !action?.showsOnMap ? 'full' : 'half');
    } else {
      if (sizeBefore.current && target) setSize(sizeBefore.current);
      sizeBefore.current = null;
    }
  });
  useEffect(() => onActionChange(actionId !== null), [actionId]);
  /** For what an action has done to the bed, such as a new planting: that is under the head. */
  const showResult = () => {
    if (sizeBefore.current === 'peek') sizeBefore.current = 'half';
  };
  /** For what an action has done on the map. */
  const showMap = () => {
    // Its choices close a moment later, which must not bring the sheet up again.
    if (sizeBefore.current) sizeBefore.current = 'peek';
    setSize('peek');
  };

  // What it showed last stays while the sheet slides away, and until the next record has loaded.
  const [shown, setShown] = useState<Shown | null>(null);
  const isShown =
    shown?.record === record && shown?.actionId === actionId && shown?.historyKey === key;
  if (target && record && !isShown) setShown({ target, record, actionId, historyKey: key });
  const isLoading = record === undefined;
  const shouldOpen = Boolean(target) && (isLoading ? open : record !== null);
  if (shouldOpen !== open) setOpen(shouldOpen);
  useEffect(() => {
    // The next one starts low again.
    if (open) return () => setSize('peek');
  }, [open]);

  const shownKey = shown && `${shown.target.kind}:${shown.target.id}`;
  const { name, size: dimensions } = shown
    ? // The fields for editing are about the bed as it lies on the map.
      describeTarget(shown.record, unit, mode === 'edit' ? turn : undefined)
    : { name: '', size: '' };

  return (
    <BottomSheet
      open={open}
      onClose={close}
      title={name}
      size={size}
      onSizeChange={setSize}
      onHeightChange={onHeightChange}
      floorPx={floorPx}
      about={shownKey ? `${shownKey}:${mode}` : undefined}
      instead={shown?.actionId ?? undefined}
      peek={
        shown && (
          <div className="flex flex-col gap-1">
            <p className="text-small text-ink-muted">{dimensions}</p>
            {/* The layout is edited with an eye on the map, so then they are further down. */}
            {!shown.actionId && mode !== 'edit' && (
              <MainActions
                key={shownKey}
                {...shown}
                onOpenAction={(id) => openAction(shown.historyKey, shown.target, id)}
                onShowMap={showMap}
              />
            )}
            {allSections.map(
              (section) =>
                section.Peek &&
                applies(section, shown.target.kind, shown.record, mode) && (
                  <ErrorBoundary key={`${section.id}:${shownKey}`} inline>
                    <section.Peek target={shown.target} />
                  </ErrorBoundary>
                ),
            )}
          </div>
        )
      }
    >
      {shown && (
        <SheetBody
          key={shownKey}
          {...shown}
          isLow={size === 'peek'}
          onOpenAction={(id) => openAction(shown.historyKey, shown.target, id)}
          onCloseAction={() => closeAction(shown.historyKey, shown.target)}
          onShowMap={showMap}
          onShowResult={showResult}
        />
      )}
    </BottomSheet>
  );
}

interface Shown {
  target: MapTarget;
  record: TargetRecord;
  /** The action whose choices are open. */
  actionId: string | null;
  /** The entry of the browser history that all this belongs to. */
  historyKey: string;
}

function SheetBody({
  target,
  record,
  actionId,
  historyKey,
  onOpenAction,
  onCloseAction,
  onShowMap,
  onShowResult,
  isLow,
}: Shown & {
  /** Only the head of the sheet shows, and what is under it cannot take the focus yet. */
  isLow: boolean;
  onOpenAction: (id: string) => void;
  onCloseAction: () => void;
  onShowMap: () => void;
  onShowResult: () => void;
}) {
  const mode = useMapStore((s) => s.mode);
  const isMeant = (item: SheetSection | SheetAction) => applies(item, target.kind, record, mode);
  const sections = useExtensions('sheetSections').filter(isMeant);
  const actions = useExtensions('sheetActions').filter(isMeant);
  const chosen = actions.find((a) => a.id === actionId);
  const [params] = useSearchParams();

  // Opening or leaving an action takes away the button that was pressed, and the focus with it.
  // It goes to that action's button here, unless the action's own fields have taken it.
  const lastAction = useRef(actionId);
  const waitsForFocus = useRef<string | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: tries again once the sheet has come up
  useEffect(() => {
    if (lastAction.current !== actionId) waitsForFocus.current = actionId ?? lastAction.current;
    lastAction.current = actionId;
    const id = waitsForFocus.current;
    if (!id) return;
    if (document.activeElement === document.body) {
      const buttonOf = (action: string) =>
        document.querySelector<HTMLElement>(`[data-action="${CSS.escape(action)}"]`);
      // What was chosen in "Log" has no button of its own in the sheet.
      (buttonOf(id) ?? buttonOf('log'))?.focus({ preventScroll: true });
    }
    if (document.activeElement !== document.body) waitsForFocus.current = null;
  }, [actionId, isLow]);

  const press = usePress(target, { onOpenAction, onShowMap });
  // "Log" offers those that write something down.
  const minor = actions.filter((action) => action.isMinor && !action.log);

  // The address may name an action that is not offered here, or that its own save has ruled out.
  const lostIn = actionId !== null && !chosen?.Component ? historyKey : null;
  const leaveAction = useEffectEvent(onCloseAction);
  useEffect(() => {
    if (lostIn) leaveAction();
  }, [lostIn]);

  if (chosen?.Component) {
    const { Component } = chosen;
    return (
      <div className="flex flex-col gap-3">
        <button
          type="button"
          data-action={chosen.id}
          onClick={onCloseAction}
          className="flex min-h-12 items-center gap-2 text-lead font-semibold"
        >
          <ArrowLeft aria-hidden className="size-5" />
          {isLog(chosen, params) ? chosen.log?.label : chosen.label}
        </button>
        {/* Choosing the same action again starts it afresh. */}
        <ErrorBoundary key={historyKey} inline>
          <Component
            target={target}
            onDone={() => {
              if (chosen.showsOnMap) onShowMap();
              else onShowResult();
              onCloseAction();
            }}
          />
        </ErrorBoundary>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {record.needsConfirm && mode !== 'date' && <CheckMe target={target} />}
      {mode === 'date' && sections.length === 0 && (
        <p>Go back to today to see more about this, or to change it.</p>
      )}
      {mode === 'edit' && (
        <MainActions
          target={target}
          record={record}
          onOpenAction={onOpenAction}
          onShowMap={onShowMap}
        />
      )}
      <div>
        {sections.map(({ id, title, Component }, i) => (
          <Section key={id} title={title} defaultOpen={i === 0}>
            <ErrorBoundary inline>
              <Component target={target} />
            </ErrorBoundary>
          </Section>
        ))}
      </div>
      {minor.map((action) => (
        <Button
          key={action.id}
          variant="secondary"
          icon={action.icon}
          data-action={action.id}
          onClick={() => void press(action)}
        >
          {action.label}
        </Button>
      ))}
    </div>
  );
}

interface ActionProps {
  onOpenAction: (id: string) => void;
  onShowMap: () => void;
}

/** Does what an action does: at once, or by opening its choices. */
function usePress(target: MapTarget, { onOpenAction, onShowMap }: ActionProps) {
  const runAction = useRunAction();
  return async (action: SheetAction) => {
    if (!action.run) return onOpenAction(action.id);
    await runAction(action, target);
    if (action.showsOnMap) onShowMap();
  };
}

/** The buttons right under the name, so that they are in reach at every height of the sheet. */
function MainActions({ target, record, ...props }: Pick<Shown, 'target' | 'record'> & ActionProps) {
  const mode = useMapStore((s) => s.mode);
  const press = usePress(target, props);
  const actions = useExtensions('sheetActions').filter(
    (action) => !action.isMinor && applies(action, target.kind, record, mode),
  );
  if (actions.length === 0) return null;
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(5rem,1fr))] gap-3 py-2">
      {actions.map((action) => (
        <Button
          key={action.id}
          tall
          variant={action.primary ? 'water' : 'secondary'}
          icon={action.icon}
          data-action={action.id}
          onClick={() => void press(action)}
        >
          {action.label}
        </Button>
      ))}
    </div>
  );
}

/** Whether an action was opened from "Log", to write down what was done already. */
const isLog = ({ log }: SheetAction, params: URLSearchParams): boolean =>
  Object.entries(log?.params ?? {}).some(([name, value]) => params.get(name) === value);

/** Things read off a screenshot are guesses until the owner says they are right. */
function CheckMe({ target }: { target: MapTarget }) {
  const table = ({ bed: 'beds', tree: 'trees', structure: 'structures', area: 'areas' } as const)[
    target.kind
  ];
  const layout = useLayout();
  const all = layout ? unchecked(layout) : [];
  const confirm = async () => {
    const { historyId } = await repo.update(
      table,
      target.id,
      { needsConfirm: undefined },
      'Confirm',
    );
    toastUndo('Marked as right', historyId);
  };
  return (
    <div className="flex flex-col items-start gap-3">
      <Stamp
        tone="soon"
        icon={CircleHelp}
        detail="It was read from a picture, so it may be wrong. Is it about right?"
      >
        Check this.
      </Stamp>
      <div className="flex flex-wrap gap-3">
        <Button variant="secondary" onClick={() => void confirm()}>
          It’s right
        </Button>
        {all.length > 1 && (
          <Button variant="secondary" onClick={() => void confirmAll(all)}>
            All {all.length} are right
          </Button>
        )}
      </div>
    </div>
  );
}
