import { repo, useSetting } from '@/db';
import type { SettingKey, Settings } from '@/domain/types';
import { SelectField, SwitchRow } from '@/ui/Fields';
import { SegmentedControl } from '@/ui/SegmentedControl';

function useStored<K extends SettingKey>(key: K) {
  const value = useSetting(key);
  return [value, (next: Settings[K]) => void repo.setSetting(key, next)] as const;
}

export function DisplaySection() {
  const [theme, setTheme] = useStored('theme');
  const [unit, setUnit] = useStored('lengthUnit');
  const [wind, setWind] = useStored('windUnit');
  const [tab, setTab] = useStored('pinnedTab');
  const [textures, setTextures] = useStored('textures');
  const [awake, setAwake] = useStored('keepAwake');
  const [calm, setCalm] = useStored('calm');
  if (!theme || !unit || !wind || !tab) return null;
  const canHoldScreen = 'wakeLock' in navigator;

  return (
    <div className="flex flex-col gap-4">
      <SegmentedControl
        label="Theme"
        showLabel
        value={theme}
        onChange={setTheme}
        options={[
          { value: 'system', label: 'Auto' },
          { value: 'light', label: 'Light' },
          { value: 'dark', label: 'Dark' },
          { value: 'sun', label: 'Bright sun' },
        ]}
      />
      <SegmentedControl
        label="Lengths"
        showLabel
        value={unit}
        onChange={setUnit}
        options={[
          { value: 'm', label: 'Metres' },
          { value: 'cm', label: 'Centimetres' },
          { value: 'ft', label: 'Feet' },
        ]}
      />
      <SegmentedControl
        label="Wind"
        showLabel
        value={wind}
        onChange={setWind}
        options={[
          { value: 'mph', label: 'Miles an hour' },
          { value: 'kmh', label: 'Kilometres an hour' },
        ]}
      />
      <SelectField
        label="Open the app on"
        value={tab}
        onChange={setTab}
        options={[
          { value: 'auto', label: 'Plan in winter, Today from March' },
          { value: 'today', label: 'Today' },
          { value: 'plot', label: 'Plot' },
          { value: 'plan', label: 'Plan' },
          { value: 'journal', label: 'Journal' },
        ]}
      />
      <div className="divide-y divide-line">
        <SwitchRow
          label="Textures"
          detail="Small marks for grass, soil and paths on the plot"
          checked={Boolean(textures)}
          onChange={setTextures}
        />
        <SwitchRow
          label="Keep the screen on"
          detail={canHoldScreen ? 'While the app is open' : 'This browser can’t do that'}
          checked={canHoldScreen && Boolean(awake)}
          disabled={!canHoldScreen}
          onChange={setAwake}
        />
        <SwitchRow
          label="Calm"
          detail="Less movement on screen"
          checked={Boolean(calm)}
          onChange={setCalm}
        />
      </div>
    </div>
  );
}
