import { useNavigate } from 'react-router';
import { Button } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { PlantIcon } from '@/ui/icons';
import { useDay } from './day';

/** For a plot with nothing growing on it, because most of this page comes from what is. */
export function StartCard() {
  const { records } = useDay();
  const navigate = useNavigate();
  if (records.plantings.length > 0) return null;
  return (
    <EmptyState
      icon={PlantIcon}
      title={records.trees.length > 0 ? 'Only your trees so far' : 'Nothing is growing yet'}
      action={<Button onClick={() => navigate('/plot')}>Open the plot</Button>}
    >
      Tap a bed and choose Plant. Your jobs will show here when they’re due.
    </EmptyState>
  );
}
