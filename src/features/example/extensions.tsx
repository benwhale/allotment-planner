/**
 * One small working example of every extension point, to copy from. It is left out of the app unless
 * "Show the example feature" is on in #/dev/gallery.
 */
import { FlaskConical, NotebookPen } from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  MapLayer,
  MapSource,
  MapTool,
  PlanView,
  SettingsSection,
  SheetAction,
  SheetProps,
  SheetSection,
  TodayCard,
} from '@/app/extensions';
import { toastUndo, useToday } from '@/app/shell';
import { repo, useRowsWhere } from '@/db';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { TextField } from '@/ui/Fields';

export const todayCards: TodayCard[] = [
  {
    id: 'example',
    order: 900,
    Component: () => <Card title="Example card">This card came from the example feature.</Card>,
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
  // … or acts at once.
  {
    id: 'example-weed',
    order: 910,
    appliesTo: 'bed',
    label: 'Example weeded',
    icon: FlaskConical,
    run: async ({ target }) => {
      const date = new Date().toISOString().slice(0, 10);
      const { historyId } = await repo.add('amendments', {
        bedId: target.id,
        date,
        kind: 'weeded',
      });
      toastUndo('Example weeding logged', historyId);
    },
  },
];

export const mapSources: MapSource[] = [
  {
    id: 'example',
    order: 900,
    // What the map should show and say about each bed.
    useLooks: (layout) =>
      useMemo(
        () => ({
          beds: Object.fromEntries(layout.beds.map((b) => [b.id, { spoken: ['example words'] }])),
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
    useNodes: (scene) =>
      scene.layout.beds.map((bed) => ({
        key: `example-${bed.id}`,
        band: 'overlay',
        type: 'shape',
        shape: bed.shape,
        fill: 'var(--leaf)',
        opacity: 0.3,
      })),
    Legend: () => <span>Green: every bed</span>,
  },
];

export const mapTools: MapTool[] = [
  { id: 'example', order: 900, isActive: (state) => state.toolId === 'example' },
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
