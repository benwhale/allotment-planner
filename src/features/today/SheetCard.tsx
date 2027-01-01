import { useNavigate } from 'react-router';
import { Card, List, ListRow } from '@/ui/Card';
import { useDay } from './day';

const TITLE = 'Sheet for the shed';

/** The way to the page that prints the month. Before there is a bed, there is nothing to print. */
export function SheetCard() {
  const { records } = useDay();
  const navigate = useNavigate();
  if (records.beds.length === 0) return null;
  return (
    <Card>
      <List label={TITLE}>
        <ListRow
          title={TITLE}
          detail="A month of jobs on paper, to tick with a pencil."
          onSelect={() => navigate('/today/sheet')}
        />
      </List>
    </Card>
  );
}
