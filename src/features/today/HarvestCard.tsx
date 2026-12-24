import { useState } from 'react';
import { Glyph, stageToDraw } from '@/art';
import { harvestWords } from '@/domain/tasks';
import type { Task } from '@/domain/types';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { useDay } from './day';
import { HarvestDialog } from './HarvestDialog';
import { Words } from './Words';

const LISTED = 5;

/** What is ready to pick, most pressing first. A tap asks how much there was. */
export function HarvestCard() {
  const { agenda, lastPicked, names, today } = useDay();
  const [open, setOpen] = useState<Task | null>(null);
  const [isAll, setIsAll] = useState(false);
  const ready = agenda.harvest;
  const isLong = ready.length > LISTED + 1;
  const shown = isAll || !isLong ? ready : ready.slice(0, LISTED);
  return (
    <>
      {ready.length > 0 && (
        <Card title="Ready to harvest">
          <List label="Ready to harvest">
            {shown.map((task) => {
              const picked = lastPicked.get(task.plantingId ?? task.treeId ?? '');
              const crop = names.crop(task);
              return (
                <ListRow
                  key={task.key}
                  picture={
                    crop && (
                      <Glyph
                        glyph={crop.glyph}
                        accent={crop.colour}
                        stage={stageToDraw(crop, 4)}
                        size={48}
                      />
                    )
                  }
                  title={task.title}
                  detail={<Words {...harvestWords(task, picked, today, names)} />}
                  onSelect={() => setOpen(task)}
                />
              );
            })}
          </List>
          {isLong && (
            <Button variant="quiet" className="-ml-4" onClick={() => setIsAll(!isAll)}>
              {isAll ? 'Show fewer' : `Show ${ready.length - LISTED} more crops`}
            </Button>
          )}
        </Card>
      )}
      {open && <HarvestDialog key={open.key} task={open} onClose={() => setOpen(null)} />}
    </>
  );
}
