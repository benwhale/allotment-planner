import { useNavigate } from 'react-router';
import { CropTile } from '@/art';
import type { ReasonNames } from '@/domain/reasons';
import type { BedSuggestion } from '@/domain/suggest';
import type { ISODate } from '@/domain/types';
import { BedReasons } from '@/ui/BedReasons';
import { List, ListRow } from '@/ui/Card';
import { suggestionTitle, suggestionWords } from '../model/words';
import { pathToPlant } from '../paths';

/** Crops for free ground, each with its dates and reasons. A tap opens the form, filled in. */
export function Suggestions({
  label,
  all,
  names,
  today,
  bedName,
}: {
  label: string;
  all: readonly BedSuggestion[];
  names: ReasonNames;
  today: ISODate;
  /** Where the list is about more than one bed. */
  bedName?: (bedId: string) => string | undefined;
}) {
  const navigate = useNavigate();
  return (
    <List label={label}>
      {all.map((suggestion) => {
        const { key, bedId, crop } = suggestion;
        const bed = bedName?.(bedId);
        const title = suggestionTitle(suggestion);
        return (
          <ListRow
            key={key}
            picture={<CropTile crop={crop} />}
            title={bed ? `${title} in ${bed}` : title}
            detail={<BedReasons choice={suggestionWords(suggestion, names, today)} />}
            onSelect={() => navigate(pathToPlant(suggestion))}
          />
        );
      })}
    </List>
  );
}
