/**
 * One small working example of every extension point, to copy from. It is left out of the app unless
 * "Show the example feature" is on in #/dev/gallery.
 */
import { FlaskConical, NotebookPen, Trash2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';
import type {
  MapLayer,
  MapSource,
  MapTool,
  Overlay,
  PlantingSection,
  PlanView,
  PlotPanel,
  SettingsSection,
  SheetAction,
  SheetProps,
  SheetSection,
  TodayCard,
} from '@/app/extensions';
import { StandingPanel, toastUndo, useToday } from '@/app/shell';
import { repo, useRowsWhere } from '@/db';
import { paintBed, useMapStore } from '@/map';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { Dialog } from '@/ui/Dialog';
import { TextField } from '@/ui/Fields';

export const todayCards: TodayCard[] = [
  {
    id: 'example',
    order: 900,
    Component: () => <Card title="Example card">This card came from the example feature.</Card>,
  },
];

export const plotPanels: PlotPanel[] = [
  {
    id: 'example',
    order: 900,
    Component: () => (
      <StandingPanel title="Example panel">This came from the example feature.</StandingPanel>
    ),
  },
];

function ExampleNotes({ target }: SheetProps) {
  const notes = useRowsWhere('notes', 'bedId', target.id);
  if (!notes) return null;
  if (notes.length === 0) return <p className="text-ink-muted">No example notes.</p>;
  return (
    <ul>
      {notes.map((n) => (
        <li key={n.id}>{n.text}</li>
      ))}
    </ul>
  );
}

export const sheetSections: SheetSection[] = [
  {
    id: 'example-notes',
    order: 900,
    appliesTo: 'bed',
    title: 'Example notes',
    Component: ExampleNotes,
    Peek: () => <p className="text-small">Example peek line</p>,
  },
];

export const plantingSections: PlantingSection[] = [
  {
    id: 'example',
    order: 900,
    Component: () => <Card title="Example block">This came from the example feature.</Card>,
  },
];

function AddNote({ target, onDone }: SheetProps & { onDone: () => void }) {
  const today = useToday();
  const [text, setText] = useState('');
  const save = async () => {
    const { historyId } = await repo.add(
      'notes',
      { bedId: target.id, date: today, text },
      'Example note',
    );
    toastUndo('Example note added', historyId);
    onDone();
  };
  return (
    <>
      <TextField label="Example note" value={text} onChange={(e) => setText(e.target.value)} />
      <Button disabled={!text} onClick={() => void save()}>
        Save note
      </Button>
    </>
  );
}

/** Deletes what the sheet is about, which closes the sheet. */
function RemoveBed({ target, onDone }: SheetProps & { onDone: () => void }) {
  const remove = async () => {
    const { historyId } = await repo.remove('beds', target.id, 'Example removal');
    toastUndo('Example: bed removed', historyId);
    onDone();
  };
  return (
    <Button variant="destructive" onClick={() => void remove()}>
      Remove this bed
    </Button>
  );
}

export const sheetActions: SheetAction[] = [
  // Opens choices in the sheet …
  {
    id: 'example-note',
    order: 900,
    appliesTo: 'bed',
    label: 'Example note',
    icon: NotebookPen,
    Component: AddNote,
  },
  {
    id: 'example-removal',
    order: 905,
    appliesTo: 'bed',
    label: 'Example removal',
    icon: Trash2,
    Component: RemoveBed,
  },
  // … or acts at once.
  {
    id: 'example-weed',
    order: 910,
    appliesTo: 'bed',
    label: 'Example weeded',
    icon: FlaskConical,
    run: async ({ target, today }) => {
      const weeded = { bedId: target.id, date: today, kind: 'weeded' } as const;
      const { historyId } = await repo.add('amendments', weeded, 'Example weeding');
      toastUndo('Example weeding logged', historyId);
    },
  },
];

const moistures = ['fine', 'today', 'wet', 'soon'] as const;

export const mapSources: MapSource[] = [
  {
    id: 'example',
    order: 900,
    // What the map should show and say about each bed: here the four tones of the soil in turn, and
    // the two marks that ask for water.
    useLooks: (layout) =>
      useMemo(
        () => ({
          beds: Object.fromEntries(
            layout.beds.map((b, i) => [
              b.id,
              {
                moisture: moistures[i % 4],
                needsWater: i % 2 ? 'today' : 'soon',
                spoken: ['example words'],
              },
            ]),
          ),
        }),
        [layout.beds],
      ),
  },
];

export const mapLayers: MapLayer[] = [
  {
    id: 'example',
    order: 900,
    label: 'Example',
    useNodes: (scene) => scene.layout.beds.map((bed) => paintBed(bed, 'var(--leaf)')),
    Legend: () => <span>Green: every bed</span>,
  },
];

export const mapTools: MapTool[] = [
  {
    id: 'example',
    order: 900,
    isActive: (state) => state.toolId === 'example',
    entry: {
      label: 'Example tool',
      icon: FlaskConical,
      onPress: () => useMapStore.getState().setTool('example'),
    },
  },
];

export const settingsSections: SettingsSection[] = [
  {
    id: 'example',
    order: 900,
    title: 'Example setting',
    Component: () => <p>This block came from the example feature.</p>,
  },
];

export const planViews: PlanView[] = [
  {
    id: 'example',
    order: 900,
    label: 'Example',
    Component: () => <p>This view came from the example feature.</p>,
  },
];

/** Its reason to come up is in the address of whatever page is open: `?example=question`. */
function ExampleQuestion() {
  const [params, setParams] = useSearchParams();
  const skip = () => setParams({}, { replace: true });
  return (
    <Dialog
      open={params.get('example') === 'question'}
      onClose={skip}
      title="Example question"
      closeLabel="Skip"
      isUnasked
    >
      This question came from the example feature.
    </Dialog>
  );
}

export const overlays: Overlay[] = [{ id: 'example', order: 900, Component: ExampleQuestion }];
