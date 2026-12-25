import { Check } from 'lucide-react';
import { useRef } from 'react';
import { Screen, saved, useBack } from '@/app/shell';
import { soils } from '@/data/tables/soil';
import { plotDefaults, usePlot, useSetting } from '@/db';
import type { SoilType } from '@/domain/types';
import { List, ListRow } from '@/ui/Card';
import { Stamp } from '@/ui/Stamp';
import { check, setSoil } from '../writes';

/** The soil of the whole plot, told by what it feels like. */
export function SoilScreen() {
  const plot = usePlot();
  const checklist = useSetting('onboardingChecklist');
  const goBack = useBack('/today');
  // What a new plot has tells nothing, until somebody has said that it is right.
  const isSaid = checklist?.soil || plot?.defaults.soil !== plotDefaults.soil;
  const isChosen = useRef(false);
  const choose = async (soil: SoilType) => {
    if (isChosen.current) return; // a second tap would go back twice
    isChosen.current = true;
    const label = soils[soil].label.toLowerCase();
    if (!(await saved(`The plot is ${label} now`, setSoil(soil)))) {
      isChosen.current = false;
      return;
    }
    // Any other soil tells of itself, and no longer does after an Undo.
    if (soil === plotDefaults.soil) await check({ soil: true });
    goBack();
  };
  return (
    <Screen title="Your soil" back="/today">
      <p>
        Take a handful of damp soil from a bed that is like most of them, and squeeze it. What you
        choose goes to every bed, except those that you gave another soil in their own sheet.
      </p>
      <List label="Soils">
        {(Object.keys(soils) as SoilType[]).map((soil) => (
          <ListRow
            key={soil}
            title={soils[soil].label}
            detail={soils[soil].hint}
            aside={isSaid && plot?.defaults.soil === soil && <Stamp icon={Check}>Yours</Stamp>}
            onSelect={() => void choose(soil)}
          />
        ))}
      </List>
    </Screen>
  );
}
