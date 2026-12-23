import { ArrowLeft, CircleHelp } from 'lucide-react';
import { useCallback, useEffect, useEffectEvent, useState } from 'react';
import { useMatch, useSearchParams } from 'react-router';
import { repo, useSetting } from '../../db';
import type { MapTargetKind } from '../../map/types';
import { BottomSheet, type SheetSize } from '../../ui/BottomSheet';
import { Button } from '../../ui/Button';
import { cn } from '../../ui/cn';
import { Section } from '../../ui/Section';
import { ErrorBoundary } from '../ErrorBoundary';
import type { MapTarget, SheetAction } from '../extensions';
import { toastUndo, useExtensions, useSheet, useShellStore, useToday } from '../shell';
import { describeTarget, parseTarget, type TargetRecord, useTargetRecord } from './records';

export const applies = (
  item: { appliesTo: MapTargetKind | readonly MapTargetKind[] },
  kind: MapTargetKind,
): boolean =>
  typeof item.appliesTo === 'string' ? item.appliesTo === kind : item.appliesTo.includes(kind);

/** The sheet for whatever the address names, such as `#/plot/bed/123`. */
export function ObjectSheet() {
  const match = useMatch('/plot/:kind/:id');
  const target = parseTarget(match?.params.kind, match?.params.id);
  const record = useTargetRecord(target);
  const unit = useSetting('lengthUnit') ?? 'm';
  const { close, openAction, closeAction } = useSheet();
  const setSheetHeight = useShellStore((s) => s.setSheetHeight);
  const [params] = useSearchParams();
  const actionId = params.get('do');
  const [size, setSize] = useState<SheetSize>(actionId ? 'half' : 'peek');
  const sections = useExtensions('sheetSections').filter((s) => target && applies(s, target.kind));
  const targetKey = target && `${target.kind}:${target.id}`;

  // An address left over from something deleted.
  const isGone = Boolean(match) && record === null;
  const leave = useEffectEvent(close);
  useEffect(() => {
    if (isGone) leave();
  }, [isGone]);

  // Choices need room.
  useEffect(() => {
    if (actionId) setSize((s) => (s === 'peek' ? 'half' : s));
  }, [actionId]);

  const onHeightChange = useCallback(
    (px: number) => {
      setSheetHeight(px);
      // Toasts sit above the sheet, except above a full one, where there is no room.
      const lift = px < window.innerHeight * 0.7 ? px : 0;
      document.documentElement.style.setProperty('--sheet-lift', `${lift}px`);
    },
    [setSheetHeight],
  );

  // The last record stays while the sheet slides away.
  const [shown, setShown] = useState<{ target: MapTarget; record: TargetRecord } | null>(null);
  if (target && record && (shown?.record !== record || shown.target.id !== target.id)) {
    setShown({ target, record });
  }
  const open = Boolean(target && record);
  useEffect(() => {
    document.documentElement.toggleAttribute('data-panel', open);
    // The next one starts low again.
    if (open) return () => setSize('peek');
  }, [open]);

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
      peek={
        shown && (
          <div className="flex flex-col gap-1">
            <p className="text-small text-ink-muted">{dimensions}</p>
            {sections.map(
              ({ id, Peek }) =>
                Peek && (
                  <ErrorBoundary key={`${id}:${targetKey}`} inline>
                    <Peek target={shown.target} />
                  </ErrorBoundary>
                ),
            )}
          </div>
        )
      }
    >
      {shown && (
        <SheetBody
          key={`${shown.target.kind}:${shown.target.id}`}
          {...shown}
          actionId={actionId}
          onAction={(id) => (id ? openAction(shown.target, id) : closeAction(shown.target))}
        />
      )}
    </BottomSheet>
  );
}

function SheetBody({
  target,
  record,
  actionId,
  onAction,
}: {
  target: MapTarget;
  record: TargetRecord;
  actionId: string | null;
  onAction: (id: string | null) => void;
}) {
  const sections = useExtensions('sheetSections').filter((s) => applies(s, target.kind));
  const actions = useExtensions('sheetActions').filter((a) => applies(a, target.kind));
  const chosen = actions.find((a) => a.id === actionId);
  const today = useToday();

  if (chosen?.Component) {
    const { Component } = chosen;
    return (
      <div className="flex flex-col gap-3">
        <button
          type="button"
          onClick={() => onAction(null)}
          className="flex min-h-12 items-center gap-2 text-lead font-semibold"
        >
          <ArrowLeft aria-hidden className="size-5" />
          {chosen.label}
        </button>
        <ErrorBoundary inline>
          <Component target={target} onDone={() => onAction(null)} />
        </ErrorBoundary>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {record.needsConfirm && <CheckMe target={target} />}
      {actions.length > 0 && (
        <div className="grid grid-cols-[repeat(auto-fit,minmax(5rem,1fr))] gap-3">
          {actions.map((action) => (
            <ActionButton
              key={action.id}
              action={action}
              onPress={() =>
                action.run ? void action.run({ target, today }) : onAction(action.id)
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

function ActionButton({ action, onPress }: { action: SheetAction; onPress: () => void }) {
  const { icon: Icon, label, primary } = action;
  return (
    <button
      type="button"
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
