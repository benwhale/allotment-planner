import { Bug } from 'lucide-react';
import { useMemo } from 'react';
import { useNavigate, useParams } from 'react-router';
import { Screen } from '@/app/shell';
import { CropTile } from '@/art';
import { problemById } from '@/data/problems';
import type { Problem } from '@/domain/types';
import { usePlotRecords } from '@/services/plan';
import { Card, List, ListRow } from '@/ui/Card';
import { Tag } from '@/ui/Chip';
import { EmptyState } from '@/ui/EmptyState';
import { Section } from '@/ui/Section';
import { YearChart } from '@/ui/YearChart';
import { type Library, useLibrary } from '../data';
import { KINDS, outbreaksOf, outbreakWords, problemBars, victimsOf } from '../model/problems';
import { CROPS, pathToBed, pathToCrop } from '../paths';
import { Sources } from './Sources';

/** A pest, disease or disorder: how to know it, what to do and how to keep it away. */
export function ProblemPage() {
  const { id = '' } = useParams();
  const problem = problemById(id);
  const library = useLibrary();
  if (!problem) {
    return (
      <Screen title="Problem" back={CROPS}>
        <EmptyState icon={Bug} title="This problem is not in the library" />
      </Screen>
    );
  }
  const { name, kind, signs, whatToDo, prevention, soilPersistenceYears: years } = problem;
  return (
    <Screen title={name} back={CROPS}>
      <div className="flex flex-wrap gap-2">
        <Tag>{KINDS[kind]}</Tag>
        {years && years > 1 && <Tag>Stays in the soil for {years} years</Tag>}
      </div>
      <p>{signs}</p>
      <Card title="What to do">
        <p>{whatToDo}</p>
      </Card>
      {prevention.length > 0 && (
        <Card title="How to keep it away">
          <ul className="flex list-disc flex-col gap-2 pl-5">
            {prevention.map((advice) => (
              <li key={advice}>{advice}</li>
            ))}
          </ul>
        </Card>
      )}
      {library && <OnThisPlot problem={problem} library={library} />}
      <Sources pages={problem.sources} />
    </Screen>
  );
}

function OnThisPlot({ problem, library }: { problem: Problem; library: Library }) {
  const { catalogue, today } = library;
  const navigate = useNavigate();
  const records = usePlotRecords(catalogue);
  const outbreaks = useMemo(() => records && outbreaksOf(problem, records), [problem, records]);
  const victims = useMemo(() => victimsOf(problem, catalogue.crops), [problem, catalogue]);
  return (
    <>
      <Card title="When">
        <YearChart bars={problemBars(problem, today)} today={today} />
      </Card>
      {outbreaks && outbreaks.length > 0 && (
        <Card title="In your beds">
          <List label="Beds that have had it">
            {outbreaks.map((outbreak) => (
              <ListRow
                key={outbreak.bed.id}
                title={outbreak.bed.name}
                detail={outbreakWords(outbreak, today)}
                onSelect={() => navigate(pathToBed(outbreak.bed.id))}
              />
            ))}
          </List>
        </Card>
      )}
      <Section title="What gets it">
        <List label="What gets it">
          {victims.map(({ crop, harm }) => (
            <ListRow
              key={crop.id}
              picture={<CropTile crop={crop} />}
              title={crop.name}
              detail={harm}
              onSelect={() => navigate(pathToCrop(crop.id))}
            />
          ))}
        </List>
      </Section>
    </>
  );
}
