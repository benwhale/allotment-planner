import { ArrowLeft, CircleHelp } from 'lucide-react';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { useLocation, useMatch, useSearchParams } from 'react-router';
import { repo, useSetting } from '../../db';
import { useMapStore } from '../../map';
import { BottomSheet, type SheetSize } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { Section } from '../../ui/Section';
import { ErrorBoundary } from '../ErrorBoundary';
import type { MapTarget, SheetAction, SheetSection, TargetRecord } from '../extensions';
import { toastUndo, useExtensions, useToday } from '../shell';
import { useShellStore } from '../store';
import { useSheetNavigation } from './navigation';
import { applies, describeTarget, parseTarget, useTargetRecord } from './records';
import { runAction } from './run-action';

/** The sheet for whatever the address names, such as `#/plot/bed/123`. */
export function ObjectSheet() {
  const match = useMatch('/plot/:kind/:id');
  const target = parseTarget(match?.params.kind, match?.params.id);
  const record = useTargetRecord(target);
  const unit = useSetting('lengthUnit') ?? 'm';
  const { close, closeIfAt, openAction, closeAction } = useSheetNavigation();
  const setSheetHeight = useShellStore((s) => s.setSheetHeight);
  const modeBarPx = useShellStore((s) => s.modeBarPx);
  const mode = useMapStore((s) => s.mode);
  const { key } = useLocation();
  const [params] = useSearchParams();
  const actionId = params.get('do');
  const [size, setSize] = useState<SheetSize>(actionId ? 'half' : 'peek');
  const allSections = useExtensions('sheetSections');
  const allActions = useExtensions('sheetActions');

  // An address left over from something deleted.
  const isGone = target !== null && record === null;
  const leave = useEffectEvent(() => target && closeIfAt(target));
  useEffect(() => {
    if (isGone) leave();
  }, [isGone]);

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
      sizeBefore.current = size === 'full' ? 'full' : 'half';
      const action = allActions.find((a) => a.id === actionId);
      setSize(action?.showsOnMap ? 'half' : sizeBefore.current);
    } else {
      if (sizeBefore.current && target) setSize(sizeBefore.current);
      sizeBefore.current = null;
    }
  });
  useEffect(() => onActionChange(actionId !== null), [actionId]);

  const onHeightChange = useCallback(
    (px: number) => {
      setSheetHeight(px);
      // Toasts sit above the sheet, except above a full one, where there is no room.
      const lift = px < window.innerHeight * 0.7 ? px : 0;
      document.documentElement.style.setProperty('--sheet-lift', `${lift}px`);
    },
    [setSheetHeight],
  );

  // What it showed last stays while the sheet slides away, and until the next record has loaded.
  const [shown, setShown] = useState<Shown | null>(null);
  const isShown =
    shown?.record === record && shown?.actionId === actionId && shown?.historyKey === key;
  if (target && record && !isShown) setShown({ target, record, actionId, historyKey: key });
  const [open, setOpen] = useState(false);
  const isLoading = record === undefined;
  const shouldOpen = Boolean(target) && (isLoading ? open : record !== null);
  if (shouldOpen !== open) setOpen(shouldOpen);
  useEffect(() => {
    // The next one starts low again.
    if (open) return () => setSize('peek');
  }, [open]);

  const shownKey = shown && `${shown.target.kind}:${shown.target.id}`;
  const { name, size: dimensions } = shown
    ? describeTarget(shown.record, unit)
    : { name: '', size: '' };

  return (
    <BottomSheet
      open={open}
      onClose={close}
      title={name}
      size={size}
      onSizeChange={setSize}
      onHeightChange={onHeightChange}
      floorPx={modeBarPx}
      about={shownKey ?? undefined}
      peek={
        shown && (
          <div className="flex flex-col gap-1">
            <p className="text-small text-ink-muted">{dimensions}</p>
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
          onOpenAction={(id) => openAction(shown.historyKey, shown.target, id)}
          onCloseAction={() => closeAction(shown.historyKey, shown.target)}
          onShowMap={() => setSize('peek')}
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
}: Shown & {
  onOpenAction: (id: string) => void;
  onCloseAction: () => void;
  onShowMap: () => void;
}) {
  const mode = useMapStore((s) => s.mode);
  const isMeant = (item: SheetSection | SheetAction) => applies(item, target.kind, record, mode);
  const sections = useExtensions('sheetSections').filter(isMeant);
  const actions = useExtensions('sheetActions').filter(isMeant);
  const chosen = actions.find((a) => a.id === actionId);
  const today = useToday();
  const body = useRef<HTMLDivElement>(null);

  // Opening or leaving an action takes away the button that was pressed, and the focus with it.
  // It goes to that action's button here, unless the action's own fields have taken it.
  const lastAction = useRef(actionId);
  useEffect(() => {
    const id = actionId ?? lastAction.current;
    const isMove = lastAction.current !== actionId;
    lastAction.current = actionId;
    if (!isMove || !id || document.activeElement !== document.body) return;
    const button = body.current?.querySelector<HTMLElement>(`[data-action="${CSS.escape(id)}"]`);
    button?.focus({ preventScroll: true });
  }, [actionId]);

  const press = async (action: SheetAction) => {
    if (!action.run) return onOpenAction(action.id);
    await runAction(action, target, today);
    if (action.showsOnMap) onShowMap();
  };

  // The address may name an action that is not offered here, or that its own save has ruled out.
  const lostIn = actionId !== null && !chosen?.Component ? historyKey : null;
  const leaveAction = useEffectEvent(onCloseAction);
  useEffect(() => {
    if (lostIn) leaveAction();
  }, [lostIn]);

  if (chosen?.Component) {
    const { Component } = chosen;
    return (
      <div ref={body} className="flex flex-col gap-3">
        <button
          type="button"
          data-action={chosen.id}
          onClick={onCloseAction}
          className="flex min-h-12 items-center gap-2 text-lead font-semibold"
        >
          <ArrowLeft aria-hidden className="size-5" />
          {chosen.label}
        </button>
        {/* Choosing the same action again starts it afresh. */}
        <ErrorBoundary key={historyKey} inline>
          <Component target={target} onDone={onCloseAction} />
        </ErrorBoundary>
      </div>
    );
  }

  return (
    <div ref={body} className="flex flex-col gap-4">
      {record.needsConfirm && <CheckMe target={target} />}
      {actions.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(5rem,1fr))] gap-3">
          {actions.map((action) => (
            <ActionButton key={action.id} action={action} onPress={() => void press(action)} />
          ))}
        </div>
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
    </div>
  );
}

function ActionButton({ action, onPress }: { action: SheetAction; onPress: () => void }) {
  const { id, icon: Icon, label, primary } = action;
  return (
    <button
      type="button"
      data-action={id}
      onClick={onPress}
      className={cn(
        'flex min-h-16 flex-col items-center justify-center gap-1 rounded-card px-2 text-small font-semibold',
        primary ? 'bg-water text-on-water' : 'border-(length:--stroke) border-line bg-parchment',
      )}
    >
      <Icon aria-hidden className="size-6" />
      {label}
    </button>
  );
}

/** Things read off a screenshot are guesses until the owner says they are right. */
function CheckMe({ target }: { target: MapTarget }) {
  const table = ({ bed: 'beds', tree: 'trees', structure: 'structures', area: 'areas' } as const)[
    target.kind
  ];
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
    <div className="flex items-center gap-3 rounded-card bg-amber-soft p-3 text-amber">
      <CircleHelp aria-hidden className="size-6 shrink-0" />
      <p className="flex-1 text-small font-semibold">
        This was read from a picture, so it may be wrong. Is it about right?
      </p>
      <Button variant="secondary" onClick={() => void confirm()}>
        It’s right
      </Button>
    </div>
  );
}
