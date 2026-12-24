import { ArrowLeft, CircleHelp } from 'lucide-react';
import { useCallback, useEffect, useEffectEvent, useRef, useState } from 'react';
import { useMatch, useSearchParams } from 'react-router';
import { repo, useSetting } from '../../db';
import { BottomSheet, type SheetSize } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { Section } from '../../ui/Section';
import { ErrorBoundary } from '../ErrorBoundary';
import type { MapTarget, SheetAction, SheetSection, TargetRecord } from '../extensions';
import { toastUndo, useExtensions, useShellStore, useToday } from '../shell';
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
  const [params] = useSearchParams();
  const actionId = params.get('do');
  const [size, setSize] = useState<SheetSize>(actionId ? 'half' : 'peek');
  const allSections = useExtensions('sheetSections');

  // An address left over from something deleted.
  const isGone = target !== null && record === null;
  const leave = useEffectEvent(() => target && closeIfAt(target));
  useEffect(() => {
    if (isGone) leave();
  }, [isGone]);

  // Choices need room. Afterwards the sheet goes back to the height it had.
  const sizeBefore = useRef<SheetSize | null>(null);
  const onActionChange = useEffectEvent((isOpen: boolean) => {
    if (isOpen) {
      sizeBefore.current = size === 'full' ? 'full' : 'half';
      setSize(sizeBefore.current);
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
  if (
    target &&
    record &&
    (shown?.record !== record || shown.target.id !== target.id || shown.actionId !== actionId)
  ) {
    setShown({ target, record, actionId });
  }
  const [open, setOpen] = useState(false);
  const isLoading = record === undefined;
  const shouldOpen = Boolean(target) && (isLoading ? open : record !== null);
  if (shouldOpen !== open) setOpen(shouldOpen);
  useEffect(() => {
    document.documentElement.toggleAttribute('data-panel', open);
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
      about={shownKey ?? undefined}
      peek={
        shown && (
          <div className="flex flex-col gap-1">
            <p className="text-small text-ink-muted">{dimensions}</p>
            {allSections.map(
              (section) =>
                section.Peek &&
                applies(section, shown.target.kind, shown.record) && (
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
          onOpenAction={(id) => openAction(shown.target, id)}
          onCloseAction={(id) => closeAction(shown.target, id)}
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
}

function SheetBody({
  target,
  record,
  actionId,
  onOpenAction,
  onCloseAction,
}: Shown & { onOpenAction: (id: string) => void; onCloseAction: (id: string) => void }) {
  const isMeant = (item: SheetSection | SheetAction) => applies(item, target.kind, record);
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

  if (chosen?.Component) {
    return (
      <div ref={body}>
        <OpenAction
          key={chosen.id}
          action={chosen}
          target={target}
          onClose={() => onCloseAction(chosen.id)}
        />
      </div>
    );
  }

  return (
    <div ref={body} className="flex flex-col gap-4">
      {record.needsConfirm && <CheckMe target={target} />}
      {actions.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(5rem,1fr))] gap-3">
          {actions.map((action) => (
            <ActionButton
              key={action.id}
              action={action}
              onPress={() =>
                action.run ? void runAction(action, target, today) : onOpenAction(action.id)
              }
            />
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

/** The choices of one action, in place of the rest of the sheet. */
function OpenAction({
  action,
  target,
  onClose,
}: {
  action: SheetAction;
  target: MapTarget;
  onClose: () => void;
}) {
  const { id, label, Component } = action;
  // A slow save can end after this was closed, or even after it was opened again.
  const isOpen = useRef(false);
  useEffect(() => {
    isOpen.current = true;
    return () => {
      isOpen.current = false;
    };
  }, []);
  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        data-action={id}
        onClick={onClose}
        className="flex min-h-12 items-center gap-2 text-lead font-semibold"
      >
        <ArrowLeft aria-hidden className="size-5" />
        {label}
      </button>
      <ErrorBoundary inline>
        {Component && <Component target={target} onDone={() => isOpen.current && onClose()} />}
      </ErrorBoundary>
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
