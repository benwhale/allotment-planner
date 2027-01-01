import { Copy, ListChecks } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  boughtFor,
  lineKey,
  plannedFirst,
  type ReplaceLine,
  wantedTitle,
  whyWords,
} from '@/domain/seeds';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { EmptyState } from '@/ui/EmptyState';
import { LogIcon } from '@/ui/icons';
import { TickBox } from '@/ui/TickBox';
import { showToast } from '@/ui/Toast';
import type { Box } from '../data';
import { HOW_TO_TEST, isToTest, listText } from '../model/words';
import { pathToEditPacket } from '../paths';
import { say, takeBack, unsay } from '../say';
import { type Saved, savePacket } from '../writes';

/** A line that has been ticked off, with the packet that this put in the box. */
interface Bought {
  line: ReplaceLine;
  saving: Promise<Saved>;
}

/** What should I buy? The shopping list, where a tick puts a new packet in the box. */
export function ReplacePart({
  box,
  lines,
  onOpen,
}: {
  box: Box;
  lines: readonly ReplaceLine[];
  onOpen: (key: string) => void;
}) {
  const navigate = useNavigate();
  // What is ticked off is no longer on the list. It stays where it was until this is left, as on
  // paper, so that nothing moves under a thumb that is about to tick the next one.
  const [bought, setBought] = useState<ReadonlyMap<string, Bought>>(new Map());
  const forget = (key: string) =>
    setBought((was) => new Map([...was].filter(([other]) => other !== key)));

  const tick = (line: ReplaceLine) => {
    const key = lineKey(line);
    const title = `${wantedTitle(line)} added to the box`;
    const saving = savePacket(title, { packet: boughtFor(line, box) });
    setBought((was) => new Map(was).set(key, { line, saving }));
    void saving.then(
      ({ packetId, historyId }) =>
        say(title, historyId, {
          otherAction: { label: 'Change it', run: () => navigate(pathToEditPacket(packetId)) },
          onUndone: () => forget(key),
        }),
      (error: unknown) => {
        forget(key);
        throw error;
      },
    );
  };
  const untick = (key: string) => {
    void bought.get(key)?.saving.then(({ historyId }) => takeBack(historyId));
    forget(key);
    unsay();
  };
  /** One that is ticked off leads to the packet that this put in the box. */
  const open = (key: string) => {
    const done = bought.get(key);
    if (!done) onOpen(key);
    else void done.saving.then(({ packetId }) => navigate(pathToEditPacket(packetId)));
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(listText(lines));
      showToast({ title: 'List copied', detail: 'Paste it into your seed order or a note.' });
    } catch {
      showToast({
        title: 'The list could not be copied',
        detail: 'Your browser did not allow it.',
      });
    }
  };

  const shown = [
    ...lines.filter((line) => !bought.has(lineKey(line))),
    ...[...bought.values()].map(({ line }) => line),
  ].sort(plannedFirst);
  if (shown.length === 0) {
    return (
      <EmptyState icon={ListChecks} title="Nothing to replace">
        What is used up or too old shows here, and what you plan to grow and have no seed for.
      </EmptyState>
    );
  }
  const list = (title: string, some: readonly ReplaceLine[], intro?: string) =>
    some.length > 0 && (
      <Card title={title}>
        {intro && <p className="mb-2">{intro}</p>}
        <List label={title}>
          {some.map((line) => (
            <LineRow
              key={lineKey(line)}
              box={box}
              line={line}
              isBought={bought.has(lineKey(line))}
              onTick={(on) => (on ? tick(line) : untick(lineKey(line)))}
              onOpen={() => open(lineKey(line))}
            />
          ))}
        </List>
      </Card>
    );
  return (
    <>
      {lines.length > 0 && (
        <Button variant="secondary" icon={Copy} className="self-start" onClick={() => void copy()}>
          Copy list
        </Button>
      )}
      {list(
        'To buy',
        shown.filter((line) => !isToTest(line)),
      )}
      {list('Test first', shown.filter(isToTest), HOW_TO_TEST)}
    </>
  );
}

function LineRow({
  box,
  line,
  isBought,
  onTick,
  onOpen,
}: {
  box: Box;
  line: ReplaceLine;
  isBought: boolean;
  onTick: (on: boolean) => void;
  onOpen: () => void;
}) {
  const title = wantedTitle(line);
  return (
    <ListRow
      lead={<TickBox label={`Bought: ${title}`} checked={isBought} onChange={onTick} />}
      title={title}
      detail={isBought ? 'Bought, and in the box.' : whyWords(line.reasons, box)}
      onSelect={onOpen}
      swipe={{ right: { label: 'Bought', icon: LogIcon, run: () => !isBought && onTick(true) } }}
    />
  );
}
