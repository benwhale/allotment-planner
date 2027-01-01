import { Thermometer } from 'lucide-react';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router';
import { Screen, useToday } from '@/app/shell';
import { capital, listOf } from '@/domain/reasons';
import { cropNoun } from '@/domain/schedule';
import { nameList } from '@/domain/tasks';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { Chip } from '@/ui/Chip';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { plural } from '@/ui/format';
import { LogIcon } from '@/ui/icons';
import { TickBox } from '@/ui/TickBox';
import {
  isFor,
  isLogKind,
  LOGS,
  LogButtons,
  type LoggedAction,
  useLogAction,
  useLoggedActions,
} from './components/LogChoice';
import { isGrowing, useJournal, usePlaced } from './data';
import { bedGroups } from './model/bed-groups';

/**
 * Writes down anything that was done, from Today or the Journal: first what, then where. `#/log`
 * asks what, and `#/log/<kind>` the rest.
 */
export function LogScreen() {
  const { kind } = useParams();
  const today = useToday();
  const journal = useJournal();
  const actions = useLoggedActions();
  const navigate = useNavigate();
  const { state } = useLocation();
  /** How many pages back it was opened from. Absent for an address that was typed. */
  const depth = (state as { depth?: number } | null)?.depth;
  const leave = () => {
    if (depth) navigate(-depth);
    else navigate('/today', { replace: true });
  };
  const action = actions.find(({ id }) => id === kind);
  const own = kind && isLogKind(kind) ? LOGS[kind] : undefined;
  if (own) {
    return (
      <Screen title={own.title} back="/log">
        {journal ? <own.Form journal={journal} today={today} onDone={leave} /> : <Loading />}
      </Screen>
    );
  }
  if (action) {
    return <WhereScreen key={action.id} action={action} depth={depth} onDone={leave} />;
  }
  return (
    <Screen title="What did you do?" back="/today">
      <LogButtons
        actions={actions}
        onPick={(id) => navigate(`/log/${id}`, { state: depth ? { depth: depth + 1 } : null })}
      />
      {/* It is about the whole plot, so it is not one of the things that have a place. */}
      <Button
        variant="secondary"
        icon={Thermometer}
        block
        className="mt-3"
        onClick={() => navigate('/thermometer')}
      >
        Thermometer reading
      </Button>
    </Screen>
  );
}

/** Where it was: one bed or tree, or several beds and then what is the same for all of them. */
function WhereScreen({
  action,
  depth,
  onDone,
}: {
  action: LoggedAction;
  depth: number | undefined;
  onDone: () => void;
}) {
  const beds = useJournal()?.beds;
  const [search, setSearch] = useSearchParams();
  const [ticked, setTicked] = useState<ReadonlySet<string>>(new Set());
  const asked = search.get('beds');
  const several = useMemo(
    () => beds?.filter(({ id }) => asked?.split(',').includes(id)) ?? [],
    [beds, asked],
  );
  const { label, Several } = action.log;
  if (Several && several.length > 0) {
    return (
      <Screen
        title={label}
        subtitle={nameList(several.map(({ name }) => name))}
        back={`/log/${action.id}`}
      >
        <FromTheTop>
          <Several beds={several} onDone={onDone} />
        </FromTheTop>
      </Screen>
    );
  }
  const chosen = beds?.filter(({ id }) => ticked.has(id)).map(({ id }) => id) ?? [];
  const goOn = () => {
    setSearch({ beds: chosen.join(',') }, { state: depth ? { depth: depth + 1 } : null });
  };
  return (
    <Screen
      title={label}
      subtitle="Where was it?"
      back="/log"
      foot={
        chosen.length > 0 && (
          <Button block onClick={goOn}>
            Go on with {plural(chosen.length, 'bed')}
          </Button>
        )
      }
    >
      <Places action={action} ticked={ticked} onTick={setTicked} onDone={onDone} />
    </Screen>
  );
}

/** The next question on the same page, which may have been scrolled down for the last one. */
function FromTheTop({ children }: { children: ReactNode }) {
  const top = useRef<HTMLDivElement>(null);
  useEffect(() => {
    top.current?.focus({ preventScroll: true });
    top.current?.closest('main')?.scrollIntoView({ block: 'start' });
  }, []);
  return (
    <div ref={top} tabIndex={-1} className="outline-none">
      {children}
    </div>
  );
}

/**
 * The beds and trees that it can be about, with what grows there. A tap on one is the answer. Where
 * the same can be written down for several beds, each has a box to tick as well.
 */
function Places({
  action,
  ticked,
  onTick,
  onDone,
}: {
  action: LoggedAction;
  ticked: ReadonlySet<string>;
  onTick: (bedIds: ReadonlySet<string>) => void;
  onDone: () => void;
}) {
  const journal = useJournal();
  const plot = usePlaced();
  const log = useLogAction();
  if (!journal || !plot) return <Loading />;
  const beds = isFor(action, 'bed') ? journal.beds : [];
  const trees = isFor(action, 'tree') ? journal.trees : [];
  if (beds.length + trees.length === 0) {
    return (
      <EmptyState icon={LogIcon} title="No beds yet">
        Draw your beds on the Plot tab first.
      </EmptyState>
    );
  }
  const pick = (kind: 'bed' | 'tree', id: string) => void log(action, { kind, id }, onDone);
  const nounsIn = (bedId: string) => {
    const here = plot.placed.filter((one) => one.planting.bedId === bedId && isGrowing(one));
    return [...new Set(here.map(({ ctx }) => cropNoun(ctx.crop)))];
  };
  const growingIn = (bedId: string) => {
    const nouns = nounsIn(bedId);
    return nouns.length > 0 ? capital(listOf(nouns, 'and')) : undefined;
  };
  const canTick = action.log.Several !== undefined && beds.length > 1;
  const chosen = beds.filter(({ id }) => ticked.has(id)).map(({ id }) => id);
  const tick = (id: string) => {
    const next = new Set(ticked);
    if (!next.delete(id)) next.add(id);
    onTick(next);
  };
  const groups = canTick ? bedGroups(beds.map(({ id }) => ({ id, nouns: nounsIn(id) }))) : [];
  const list = (
    <List label="Where was it?">
      {beds.map(({ id, name }) => (
        <ListRow
          key={id}
          lead={
            canTick && (
              <TickBox label={`Tick ${name}`} checked={ticked.has(id)} onChange={() => tick(id)} />
            )
          }
          title={name}
          detail={growingIn(id)}
          aside={chosen.length > 0 && ''}
          // Once beds are being ticked, a tap beside the box is meant for the box.
          onSelect={() => (chosen.length > 0 ? tick(id) : pick('bed', id))}
        />
      ))}
      {trees.map(({ id, name }) => (
        <ListRow key={id} title={name} onSelect={() => pick('tree', id)} />
      ))}
    </List>
  );
  if (!canTick) return list;
  return (
    <div className="flex flex-col gap-4">
      <fieldset className="min-w-0">
        <legend className="mb-2">Tap the bed, or tick several.</legend>
        <div className="flex flex-wrap gap-2">
          {groups.map(({ label, ids }) => {
            const isOn = ids.length === chosen.length && ids.every((id) => ticked.has(id));
            return (
              <Chip key={label} selected={isOn} onClick={() => onTick(new Set(isOn ? [] : ids))}>
                {label}
              </Chip>
            );
          })}
        </div>
      </fieldset>
      {list}
    </div>
  );
}
