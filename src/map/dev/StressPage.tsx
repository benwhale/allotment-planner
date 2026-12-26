/**
 * #/dev/stress: the busiest map we promise to keep smooth, with a live count of slow frames.
 * "Drag beds" switches on a bare tool, to measure what the editor will have to work with.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Vec } from '../../domain/geometry';
import type { Bed } from '../../domain/types';
import { PlotMap } from '../PlotMap';
import { createMapStore } from '../store';
import type { MapSource, MapTool } from '../types';
import { STRESS_BEDS, STRESS_PLANTS, stressScene } from './stress';

export function StressPage() {
  const store = useMemo(() => {
    const own = createMapStore();
    own.getState().setNames(true); // the most that a map can have to draw
    return own;
  }, []);
  const { layout, plants, bedLooks } = useMemo(stressScene, []);
  const sources = useMemo<MapSource[]>(() => {
    const looks = { plants, beds: bedLooks };
    return [{ id: 'stress', order: 0, useLooks: () => looks }];
  }, [plants, bedLooks]);
  const isDragging = store((s) => s.toolId === 'drag');
  const toggleTool = () => {
    store.getState().setTool(isDragging ? null : 'drag');
    store.getState().clearDrafts();
  };
  return (
    <main className="fixed inset-0 flex flex-col pb-(--chrome-bottom)">
      <PlotMap
        className="flex-1"
        layout={layout}
        today="2027-07-12"
        sources={sources}
        tools={dragTools}
        store={store}
      />
      <button type="button" className="h-12 bg-surface px-4 text-left" onClick={toggleTool}>
        {isDragging ? 'Stop dragging' : 'Drag beds'}
      </button>
      <FrameMeter />
    </main>
  );
}

let held: { bed: Bed; from: Vec } | null = null;
const dragTools: MapTool[] = [
  {
    id: 'drag',
    order: 1,
    isActive: (state) => state.toolId === 'drag',
    onPointer(event, { hitTest, scene, setDraft }) {
      if (event.type === 'down') {
        const hit = hitTest(event.world, ['bed'])[0];
        const bed = hit && scene.layout.beds.find((b) => b.id === hit.id);
        held = bed ? { bed, from: event.world } : null;
      } else if (held && event.dragging && held.bed.shape.type === 'rect') {
        const { bed, from } = held;
        const x = Math.round(held.bed.shape.x + event.world.x - from.x);
        const y = Math.round(held.bed.shape.y + event.world.y - from.y);
        setDraft(bed.id, { ...held.bed.shape, x, y });
      }
      return held !== null;
    },
  },
];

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
