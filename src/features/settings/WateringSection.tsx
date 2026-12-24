import { repo, usePlot } from '@/db';
import type { Plot } from '@/domain/types';
import { Stepper } from '@/ui/Fields';
import { SegmentedControl } from '@/ui/SegmentedControl';

export function WateringSection() {
  const plot = usePlot();
  if (!plot) return null;
  const { defaults } = plot;
  const change = (patch: Partial<Plot['defaults']>) =>
    void repo.update('plots', plot.id, { defaults: { ...defaults, ...patch } }, 'Watering', {
      undoable: false,
    });

  return (
    <div className="flex flex-col gap-4">
      <SegmentedControl
        label="Usually with"
        showLabel
        value={defaults.wateringMethod}
        onChange={(wateringMethod) => change({ wateringMethod })}
        options={[
          { value: 'can', label: 'Can' },
          { value: 'hose', label: 'Hose' },
          { value: 'drip', label: 'Drip line' },
        ]}
      />
      {defaults.wateringMethod === 'can' ? (
        <Stepper
          label="Can size"
          unit="litres"
          value={defaults.canLitres}
          min={1}
          max={30}
          onChange={(canLitres) => change({ canLitres })}
        />
      ) : (
        <Stepper
          label="Flow"
          unit="litres a minute"
          value={defaults.hoseLitresPerMin}
          min={1}
          max={60}
          onChange={(hoseLitresPerMin) => change({ hoseLitresPerMin })}
        />
      )}
    </div>
  );
}
