/** #/dev/stress: the busiest map we promise to keep smooth, with a live count of slow frames. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { PlotMap } from '../PlotMap';
import { createMapStore } from '../store';
import type { MapSource } from '../types';
import { STRESS_BEDS, STRESS_PLANTS, stressScene } from './stress';

export function StressPage() {
  const store = useMemo(() => createMapStore(), []);
  const { layout, plants, bedLooks } = useMemo(stressScene, []);
  const sources = useMemo<MapSource[]>(() => {
    const looks = { plants, beds: bedLooks };
    return [{ id: 'stress', order: 0, useLooks: () => looks }];
  }, [plants, bedLooks]);
  return (
    <main className="fixed inset-0 flex flex-col">
      <PlotMap
        className="flex-1"
        layout={layout}
        today="2027-07-12"
        sources={sources}
        store={store}
      />
      <FrameMeter />
    </main>
  );
}

const SAMPLE = 240;

/** The share of recent frames that took under 32 ms, which is the budget. */
function FrameMeter() {
  const [text, setText] = useState('Move the map to measure it.');
  const gaps = useRef<number[]>([]);
  useEffect(() => {
    let last = performance.now();
    let request = requestAnimationFrame(function tick(now) {
      gaps.current = [...gaps.current.slice(1 - SAMPLE), now - last];
      last = now;
      request = requestAnimationFrame(tick);
    });
    const timer = setInterval(() => {
      const sorted = [...gaps.current].sort((a, b) => a - b);
      const good = sorted.filter((g) => g < 32).length;
      const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 0;
      setText(
        `${Math.round((good / Math.max(1, sorted.length)) * 100)}% of frames under 32 ms, slowest twentieth ${Math.round(p95)} ms or more`,
      );
    }, 1000);
    return () => {
      cancelAnimationFrame(request);
      clearInterval(timer);
    };
  }, []);
  return (
    // As tall as its longest text, so that the map keeps its size while the numbers change.
    <p className="h-24 bg-surface p-4 text-small">
      {STRESS_BEDS} beds, {STRESS_PLANTS} plants. {text}
    </p>
  );
}
