import { FileUp } from 'lucide-react';
import { type ReactNode, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router';
import { Screen, toastUndo, useExtensions, useHideTabBar, useToday } from '@/app/shell';
import { type Layout, useLayout, usePlot, useSetting } from '@/db';
import { MapPicture } from '@/map';
import { Button } from '@/ui/Button';
import { List, ListRow } from '@/ui/Card';
import { Loading } from '@/ui/EmptyState';
import { showToast } from '@/ui/Toast';
import { useIsInstalled, useWay } from '../install';
import { keepsOwnRecords } from '../model/platform';
import { bedsOf, type Template, templates } from '../model/templates';
import { check, startFrom } from '../writes';
import { InstallHelp, placeFor } from './InstallHelp';

/** The first opening on a device: the home screen, where the plot is, and what to start from. */
export function WelcomeScreen() {
  useHideTabBar(true);
  const { step } = useParams();
  const isInstalled = useIsInstalled();
  const way = useWay();
  const checklist = useSetting('onboardingChecklist');
  // Settled when the page opens, because its last step changes this on the way to another page.
  const [isThrough, setIsThrough] = useState<boolean>();
  if (checklist && isThrough === undefined) setIsThrough(checklist.welcome !== false);
  if (isThrough === undefined) return null;
  if (isThrough) return <Navigate to="/plot" replace />; // somebody went back a page
  const isApart = !isInstalled && keepsOwnRecords(way);
  if (step === 'start') return <Start />;
  if (isApart && step !== 'place') return <InstallFirst place={placeFor(way)} />;
  return <Place back={isApart ? '/welcome' : undefined} />;
}

function InstallFirst({ place }: { place: string }) {
  const navigate = useNavigate();
  return (
    <Screen title="Welcome" subtitle={`First, put the app ${place}.`}>
      <p>
        There it keeps its own records, apart from those in the browser. So do this before you enter
        anything, and then open the app from there.
      </p>
      <InstallHelp hasRecords={false} />
      <Button variant="secondary" className="self-start" onClick={() => navigate('/welcome/place')}>
        Carry on in the browser
      </Button>
    </Screen>
  );
}

function Place({ back }: { back: string | undefined }) {
  const navigate = useNavigate();
  const isKnown = usePlot()?.location !== undefined;
  const Location = useExtensions('settingsSections').find(({ id }) => id === 'location')?.Component;
  return (
    <Screen
      title="Where is your plot?"
      subtitle="For its weather, its frosts and when to water."
      back={back}
    >
      {Location && <Location />}
      <Button
        variant={isKnown ? 'primary' : 'secondary'}
        className="self-start"
        onClick={() => navigate('/welcome/start')}
      >
        {isKnown ? 'Next' : 'Not now'}
      </Button>
    </Screen>
  );
}

function Start() {
  const layout = useLayout();
  const navigate = useNavigate();
  const isStarted = useRef(false);
  const start = async (template?: Template) => {
    if (isStarted.current) return; // Undo takes back one step, so a second tap must not make two
    isStarted.current = true;
    let historyId: number | null = null;
    try {
      if (template) historyId = await startFrom(template);
    } catch (error) {
      isStarted.current = false;
      throw error;
    }
    navigate('/plot', { replace: true });
    await check({ welcome: true });
    if (template && historyId === null) {
      showToast({
        title: 'Nothing was changed',
        detail: 'This plot is in use already. Edit layout changes its map.',
      });
      return;
    }
    toastUndo(
      template?.beds.length === 0 ? 'Now add your beds' : 'Tap a bed to see it',
      historyId,
      {
        detail:
          template?.beds.length === 0
            ? 'Tap Edit layout, and then Add.'
            : 'Edit layout changes the map.',
      },
    );
  };
  if (!layout) return <Loading label="Opening your plot" />;
  return (
    <Screen
      title="What is on it?"
      subtitle="Start from the one that is most like it. Everything can be changed."
      back="/welcome/place"
    >
      <List label="Start from">
        <Choice
          title="The plan that is here"
          detail={`${layout.beds.length} beds, with what grows in them`}
          layout={layout}
          onSelect={() => void start()}
        />
        {templates.map((template) => (
          <Choice
            key={template.id}
            title={template.title}
            detail={template.detail}
            layout={drawn(template, layout)}
            onSelect={() => void start(template)}
          />
        ))}
        <ListRow
          picture={
            <Frame>
              <FileUp aria-hidden className="size-8" />
            </Frame>
          }
          title="A backup"
          detail="From another device, or from the browser of this one"
          // Restoring ends the welcome. Whoever comes back without that can still choose.
          onSelect={() => navigate('/settings#backup')}
        />
      </List>
    </Screen>
  );
}

const unsaved = { createdAt: 0, updatedAt: 0, deletedAt: null, rev: 0 };

/** What the map would show. */
function drawn(template: Template, { plot }: Layout): Layout {
  const { widthCm, heightCm } = template;
  return {
    plot: { ...plot, widthCm, heightCm, ground: 'grass', boundary: undefined },
    areas: [],
    beds: bedsOf(template, plot.id, plot.defaults.soil).map((bed) => ({
      ...unsaved,
      ...bed,
      id: bed.name,
    })),
    trees: [],
    structures: [],
  };
}

const PICTURE_PX = 80;

const Frame = ({ children }: { children: ReactNode }) => (
  <span className="flex size-20 items-center justify-center">{children}</span>
);

function Choice({
  title,
  detail,
  layout,
  onSelect,
}: {
  title: string;
  detail: string;
  layout: Layout;
  onSelect: () => void;
}) {
  const date = useToday();
  const { widthCm, heightCm } = layout.plot;
  const size = PICTURE_PX * Math.min(1, widthCm / heightCm);
  return (
    <ListRow
      picture={
        <Frame>
          <MapPicture layout={layout} size={size} date={date} />
        </Frame>
      }
      title={title}
      detail={detail}
      onSelect={onSelect}
    />
  );
}
