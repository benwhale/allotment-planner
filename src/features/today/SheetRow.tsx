import { useNavigate } from 'react-router';
import { ListRow } from '@/ui/Card';
import { useDay } from './day';

export const SHEET_TITLE = 'Sheet for the shed';
export const SHEET_DETAIL = 'A month of jobs on paper, to tick with a pencil';

/** The way to the page that prints the month. Before there is a bed, there is nothing to print. */
export function SheetRow() {
  const { records } = useDay();
  const navigate = useNavigate();
  if (records.beds.length === 0) return null;
  return (
    <ListRow
      title={SHEET_TITLE}
      detail={`${SHEET_DETAIL}.`}
      onSelect={() => navigate('/today/sheet')}
    />
  );
}
