import { Copy, ShoppingBasket } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { saved } from '@/app/shell';
import {
  type BuyKind,
  type BuyLine,
  canesWords,
  isBought,
  neededWords,
  shoppingList,
  shoppingText,
} from '@/domain/shopping';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { TickBox } from '@/ui/TickBox';
import { showToast } from '@/ui/Toast';
import { type Shopping, useShopping } from './data';
import { saveBought } from './writes';

const TITLES: Record<BuyKind, string> = {
  compost: 'Compost and manure',
  cover: 'Covers',
  support: 'Canes and supports',
  plants: 'Young plants',
  boards: 'Boards for new beds',
};

/** What does the plan need besides seed, and by when? */
export function ShoppingView() {
  const shopping = useShopping();
  return shopping ? <Loaded shopping={shopping} /> : <Loading />;
}

function Loaded({ shopping: { records, outlook } }: { shopping: Shopping }) {
  const navigate = useNavigate();
  const { taskStates } = records;
  const { today } = outlook;
  // What was there already stands at the end. What is ticked now stays where it is until the page is
  // left, as on paper, so that nothing moves under a thumb that is about to tick the next one.
  const [before] = useState(taskStates);
  const lines = useMemo(() => shoppingList(records, outlook, before), [records, outlook, before]);
  const isHad = (line: BuyLine) => isBought(line, before) && isBought(line, taskStates);
  const open = lines.filter((line) => !isHad(line));
  const toBuy = lines.filter((line) => !isBought(line, taskStates));
  const kinds = [...new Set(open.map(({ kind }) => kind))];

  const tick = (line: BuyLine, on: boolean) => {
    const said = `${line.title}: ${on ? 'got it' : 'back on the list'}`;
    void saved(said, saveBought(said, line.keys, on, today, taskStates));
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(shoppingText(toBuy, today));
      showToast({ title: 'List copied', detail: 'Paste it into an order or a note.' });
    } catch {
      showToast({
        title: 'The list could not be copied',
        detail: 'Your browser did not allow it.',
      });
    }
  };
  const list = (title: string, some: readonly BuyLine[]) => (
    <List label={title}>
      {some.map((line) => {
        const isDone = isBought(line, taskStates);
        return (
          <ListRow
            key={line.keys[0]}
            lead={
              <TickBox
                label={`Got it: ${line.title}`}
                checked={isDone}
                onChange={(on) => tick(line, on)}
              />
            }
            title={line.title}
            detail={
              <>
                <span className="block">{line.detail}</span>
                {!isDone && <span className="block">{neededWords(line, today)}</span>}
              </>
            }
          />
        );
      })}
    </List>
  );

  return (
    <div className="flex flex-col gap-4">
      {lines.length === 0 ? (
        <EmptyState icon={ShoppingBasket} title="Nothing to buy yet">
          Once crops have a bed in your plan, what they need shows here, with the week you need it.
        </EmptyState>
      ) : (
        <p>What your plan needs in the next twelve months. Tick what you have.</p>
      )}
      {toBuy.length > 0 && (
        <Button variant="secondary" icon={Copy} className="self-start" onClick={() => void copy()}>
          Copy list
        </Button>
      )}
      {kinds.map((kind) => {
        const some = open.filter((line) => line.kind === kind);
        const canes = canesWords(some.filter((line) => !isBought(line, taskStates)));
        return (
          <Card key={kind} title={TITLES[kind]}>
            {canes && <p className="mb-2">{canes}</p>}
            {list(TITLES[kind], some)}
          </Card>
        );
      })}
      {lines.some(isHad) && (
        <Card title="Got already">{list('Got already', lines.filter(isHad))}</Card>
      )}
      <Card title="Seed">
        <List label="Seed">
          <ListRow
            title="Seed, sets and tubers"
            detail="What to replace, and what your plan has no packet for"
            onSelect={() => navigate('/plan/seeds?show=replace')}
          />
        </List>
      </Card>
    </div>
  );
}
