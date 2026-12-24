import { useNavigate } from 'react-router';
import type { SettingsSection } from '@/app/extensions';
import { Button } from '@/ui/Button';

function RecordsSection() {
  const navigate = useNavigate();
  return (
    <div className="flex flex-col gap-3">
      <p className="text-ink-muted">
        Adds crops, bed work and things on the map from a file. You check it first, and can take it
        back.
      </p>
      <Button variant="secondary" onClick={() => void navigate('/settings/records')}>
        Add records
      </Button>
    </div>
  );
}

/** Right after the backup, which is worth making first. */
export const settingsSections: SettingsSection[] = [
  { id: 'records', order: 45, title: 'Add from a file', Component: RecordsSection },
];
