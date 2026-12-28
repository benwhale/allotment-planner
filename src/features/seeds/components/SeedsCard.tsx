import { useMemo } from 'react';
import { useNavigate } from 'react-router';
import { startWords } from '@/domain/schedule';
import { type SeedNews, seedNews } from '@/domain/seeds';
import { Button } from '@/ui/Button';
import { Card, List, ListRow } from '@/ui/Card';
import { type Box, useSeedBox } from '../data';
import { orderWords, packetTitle } from '../model/words';
import { pathToPlant, pathToSeeds } from '../paths';
import { say } from '../say';
import { dismiss } from '../writes';
import { CropTile } from './CropTile';

function useNews() {
  const box = useSeedBox();
  return [box, useMemo(() => box && seedNews(box), [box])] as const;
}

export function SeedsLine() {
  const [, news] = useNews();
  return news && <span>{news.kind === 'order' ? 'Seed to order.' : 'A packet to sow.'}</span>;
}

/** What Today says about the seed box: one thing at most, and only while it helps. */
export function SeedsCard() {
  const [box, news] = useNews();
  return box && news ? <News box={box} news={news} /> : null;
}

function News({ box, news }: { box: Box; news: SeedNews }) {
  const navigate = useNavigate();
  const putAway = async (said: string) => say(said, await dismiss(said, news.key, box.taskStates));
  if (news.kind === 'order') {
    return (
      <Card title="Before you order seed">
        <p>{orderWords(news.lines)}</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <Button variant="secondary" onClick={() => navigate(pathToSeeds({ part: 'replace' }))}>
            See the list
          </Button>
          <Button variant="quiet" onClick={() => void putAway('Seed list put away')}>
            Not now
          </Button>
        </div>
      </Card>
    );
  }
  const { crop, packet, start } = news.row;
  return (
    <Card title="From your seed box">
      <List label="From your seed box">
        <ListRow
          picture={<CropTile crop={crop} />}
          title={packetTitle(crop, packet)}
          detail={`${startWords(crop, start, box.today)}. Not in your plan yet.`}
          onSelect={() => navigate(pathToSeeds({ part: 'sow', packet: packet.id }))}
        />
      </List>
      <div className="mt-1 flex flex-wrap gap-3">
        <Button variant="secondary" onClick={() => navigate(pathToPlant(packet, start))}>
          Plan it
        </Button>
        <Button
          variant="quiet"
          onClick={() => void putAway(`${packetTitle(crop, packet)} left for this year`)}
        >
          Not this year
        </Button>
      </div>
    </Card>
  );
}
