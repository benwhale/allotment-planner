import { useLocation, useNavigate, useParams } from 'react-router';
import { Screen, useSheet, useToday } from '@/app/shell';
import { capital, listOf } from '@/domain/reasons';
import { cropNoun } from '@/domain/schedule';
import { List, ListRow } from '@/ui/Card';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { LogIcon } from '@/ui/icons';
import {
  isFor,
  isLogKind,
  LOGS,
  LogButtons,
  type LoggedAction,
  useLoggedActions,
} from './components/LogChoice';
import { isGrowing, useJournal, usePlaced } from './data';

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
    return (
      <Screen title={action.log.label} subtitle="Where was it?" back="/log">
        <Places action={action} />
      </Screen>
    );
  }
  return (
    <Screen title="What did you do?" back="/today">
      <LogButtons
        actions={actions}
        onPick={(id) => navigate(`/log/${id}`, { state: depth ? { depth: depth + 1 } : null })}
      />
    </Screen>
  );
}

/** The beds and trees that it can be about, with what grows there. */
function Places({ action }: { action: LoggedAction }) {
  const journal = useJournal();
  const plot = usePlaced();
  const { open } = useSheet();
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
  const params = { action: action.id, params: action.log.params };
  const growingIn = (bedId: string) => {
    const here = plot.placed.filter((one) => one.planting.bedId === bedId && isGrowing(one));
    const nouns = [...new Set(here.map(({ ctx }) => cropNoun(ctx.crop)))];
    return nouns.length > 0 ? capital(listOf(nouns, 'and')) : undefined;
  };
  return (
    <List label="Where was it?">
      {beds.map(({ id, name }) => (
        <ListRow
          key={id}
          title={name}
          detail={growingIn(id)}
          onSelect={() => open({ kind: 'bed', id }, params)}
        />
      ))}
      {trees.map(({ id, name }) => (
        <ListRow key={id} title={name} onSelect={() => open({ kind: 'tree', id }, params)} />
      ))}
    </List>
  );
}
