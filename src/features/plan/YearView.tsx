import { SquareDashed } from 'lucide-react';
import { useNavigate } from 'react-router';
import { useExtensions, useToday } from '@/app/shell';
import { seasonAfter } from '@/domain/rotation';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { EmptyState, Loading } from '@/ui/EmptyState';
import { Split } from '@/ui/Split';
import { DraftPicture } from './draft/DraftPicture';
import { useDraft } from './draft/data';
import { PLOT, pathToChoose, pathToDraft, pathToSketch } from './draft/paths';
import { TimelineView } from './timeline/TimelineView';
import { nextWords, stageOf, type YearStage, yearWords } from './year';

/** The year to plan for: how far it has got with one button to go on, and then month by month. */
export function YearView() {
  const navigate = useNavigate();
  const pages = useExtensions('planViews').filter(({ under }) => under === 'year');
  return (
    <Split
      share="second"
      stays="first"
      first={
        <>
          <Season />
          <Card>
            <List label="More about the year">
              {pages.map(({ id, label, detail }) => (
                <ListRow
                  key={id}
                  title={label}
                  detail={detail}
                  onSelect={() => navigate(`/plan/${id}`)}
                />
              ))}
            </List>
          </Card>
        </>
      }
      second={<TimelineView />}
    />
  );
}

const BUTTONS: Record<Exclude<YearStage, 'planned'>, string> = {
  empty: 'Draft my plan',
  aside: 'Open my draft',
  listed: 'Draft my plan',
  drafted: 'Open my draft',
};

/** The plot as it is drafted or planned, and the button for whatever comes next. */
function Season() {
  const season = seasonAfter(useToday());
  const drafted = useDraft(season);
  const navigate = useNavigate();
  if (!drafted) return <Loading />;
  if (drafted.input.records.beds.length === 0) {
    return (
      <EmptyState
        icon={SquareDashed}
        title="No beds yet"
        action={<Button onClick={() => navigate(PLOT)}>Go to the plot</Button>}
      >
        Draw your beds first. Then this plans what goes in them.
      </EmptyState>
    );
  }
  const soFar = stageOf(drafted, season);
  const { stage } = soFar;
  const paths: Record<YearStage, string> = {
    empty: pathToChoose(season),
    aside: pathToDraft(season),
    listed: pathToDraft(season),
    drafted: pathToDraft(season),
    planned: pathToDraft(season),
  };
  const isOnPicture = stage === 'drafted' || stage === 'planned';
  return (
    <section className="flex flex-col gap-3">
      <h2 className="text-heading">Your plan for {season}</h2>
      <p>{yearWords(soFar, season)}</p>
      {isOnPicture && <DraftPicture drafted={drafted} onPickBed={() => navigate(paths[stage])} />}
      <Button block onClick={() => navigate(paths[stage])}>
        {stage === 'planned' ? nextWords(soFar) : BUTTONS[stage]}
      </Button>
      {stage === 'planned' && (
        <Button block variant="secondary" onClick={() => navigate(pathToSketch(season))}>
          Move crops on the plot
        </Button>
      )}
    </section>
  );
}
