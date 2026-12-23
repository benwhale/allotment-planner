import { BookOpen } from 'lucide-react';
import type { AppRoute } from '@/app/extensions';
import { Screen } from '@/app/shell';
import { EmptyState } from '@/ui/EmptyState';

/** The frame of Journal. Package U7 fills it. */
function JournalScreen() {
  return (
    <Screen title="Journal">
      <EmptyState icon={BookOpen} title="Nothing written yet">
        Harvests, notes, photos and problems will gather here.
      </EmptyState>
    </Screen>
  );
}

export const routes: AppRoute[] = [{ path: '/journal', Component: JournalScreen }];
