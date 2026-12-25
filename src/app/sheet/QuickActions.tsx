import { Menu } from '@base-ui/react/menu';
import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router';
import { useSetting } from '../../db';
import { useMapStore } from '../../map';
import { useExtensions, useSheet } from '../shell';
import { useShellStore } from '../store';
import { applies, describeTarget, useTargetRecord } from './records';
import { useRunAction } from './run-action';

/** The long-press menu of a bed, tree or structure: the same actions as its sheet. */
export function QuickActions() {
  const menu = useShellStore((s) => s.menu);
  const setMenu = useShellStore((s) => s.setMenu);
  const { open } = useSheet();
  const record = useTargetRecord(menu?.target ?? null);
  const unit = useSetting('lengthUnit') ?? 'm';
  const all = useExtensions('sheetActions');
  const mode = useMapStore((s) => s.mode);
  const runAction = useRunAction();
  const location = useLocation();
  // biome-ignore lint/correctness/useExhaustiveDependencies: Back, or any other move, closes it
  useEffect(() => setMenu(null), [location, setMenu]);
  // A long press opens the menu with the finger still down. When it lifts, the browser reports a
  // mouse press as well, which is not a tap beside the menu.
  const isPressedSince = useRef(false);
  useEffect(() => {
    isPressedSince.current = !menu;
    const onPress = () => {
      isPressedSince.current = true;
    };
    window.addEventListener('pointerdown', onPress, true);
    return () => window.removeEventListener('pointerdown', onPress, true);
  }, [menu]);
  if (!menu || !record) return null;

  const { target, at } = menu;
  const actions = all.filter((a) => applies(a, target.kind, record, mode));
  const item =
    'flex min-h-12 w-full items-center gap-3 rounded-tag px-3 text-left font-semibold outline-none data-highlighted:bg-ink data-highlighted:text-ground';

  return (
    <Menu.Root
      open
      onOpenChange={(isOpen, details) => {
        const isRelease = details.reason === 'outside-press' && !isPressedSince.current;
        if (isRelease) details.cancel();
        else if (!isOpen) setMenu(null);
      }}
    >
      <Menu.Portal>
        <Menu.Positioner
          anchor={{ getBoundingClientRect: () => new DOMRect(at.x, at.y, 0, 0) }}
          sideOffset={12}
          collisionPadding={16}
          // Clear of tabs and panels beside the page, and of what a phone keeps at its edges.
          collisionBoundary={document.querySelector('main') ?? undefined}
          className="z-50"
        >
          <Menu.Popup className="max-h-(--available-height) min-w-56 overflow-y-auto overscroll-contain rounded-card border-(length:--stroke) border-control-line bg-surface p-2 text-ink outline-none">
            <Menu.Group>
              <Menu.GroupLabel className="px-3 py-1 text-small text-ink-muted">
                {describeTarget(record, unit).name}
              </Menu.GroupLabel>
              {actions.map((action) => (
                <Menu.Item
                  key={action.id}
                  className={item}
                  onClick={() =>
                    action.run
                      ? void runAction(action, target)
                      : open(target, { action: action.id })
                  }
                >
                  <action.icon aria-hidden className="size-6" />
                  {action.label}
                </Menu.Item>
              ))}
              <Menu.Item className={item} onClick={() => open(target)}>
                Open
              </Menu.Item>
            </Menu.Group>
          </Menu.Popup>
        </Menu.Positioner>
      </Menu.Portal>
    </Menu.Root>
  );
}
