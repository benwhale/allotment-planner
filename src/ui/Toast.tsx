import { Toast as Base } from '@base-ui/react/toast';
import { X } from 'lucide-react';
import { useState } from 'react';
import { cn } from './cn';

interface ToastAction {
  label: string;
  run: () => void;
}

interface ToastData {
  actions: ToastAction[];
}

const manager = Base.createToastManager<ToastData>();

export interface ToastOptions {
  /** One short sentence: "Watered 3 beds". */
  title: string;
  detail?: string;
  action?: ToastAction;
  /** A second thing to do: "Change amount" beside "Undo". */
  otherAction?: ToastAction;
  /** Milliseconds on screen; 0 stays until dismissed. Six seconds unless set. */
  timeout?: number;
  /** Showing another toast with the same id replaces it. */
  id?: string;
}

/** The last message that has nothing to press. The next one takes its place. */
let passing: string | null = null;

/** Shows a message from anywhere. For undo, use `toastUndo` from `app/shell`. */
export function showToast({
  title,
  detail,
  action,
  otherAction,
  timeout = 6000,
  id,
}: ToastOptions): string {
  const actions = [action, otherAction].filter((a) => a !== undefined);
  if (id) manager.close(id);
  // Two at once cover much of a phone. That is worth it for an Undo, but not for a word of thanks.
  if (passing) manager.close(passing);
  const shown = manager.add({
    ...(id ? { id } : {}),
    title,
    description: detail,
    timeout,
    data: { actions },
  });
  passing = actions.length === 0 ? shown : null;
  return shown;
}

export function closeToast(id: string): void {
  manager.close(id);
}

/** Rendered once by the app. */
export function Toaster() {
  return (
    <Base.Provider toastManager={manager} limit={2}>
      <Base.Portal>
        <Base.Viewport className="fixed right-[calc(var(--chrome-right)+1rem)] bottom-[calc(max(var(--chrome-bottom)+var(--strip),var(--sheet-lift))+0.75rem)] left-[calc(var(--chrome-left)+1rem)] z-60 mx-auto flex max-w-md flex-col-reverse gap-2 outline-none">
          <Toasts />
        </Base.Viewport>
      </Base.Portal>
    </Base.Provider>
  );
}

function Toasts() {
  const { toasts } = Base.useToastManager<ToastData>();
  // The newest is the first. One that is on its way out stays as it is.
  const staying = toasts.filter((toast) => toast.transitionStatus !== 'ending');
  return toasts.map((toast) => (
    <Message key={toast.id} toast={toast} hasNewer={staying.indexOf(toast) > 0} />
  ));
}

type MessageToast = ReturnType<typeof Base.useToastManager<ToastData>>['toasts'][number];

/** One message. Once there is a newer one, it only keeps its words and its first action, the Undo. */
function Message({ toast, hasNewer }: { toast: MessageToast; hasNewer: boolean }) {
  // For good, so that it does not grow again under a thumb when the other one goes.
  const [isShort, setIsShort] = useState(false);
  if (hasNewer && !isShort) setIsShort(true);
  const actions = toast.data?.actions.slice(0, isShort ? 1 : undefined);
  return (
    <Base.Root
      toast={toast}
      swipeDirection={['down', 'left', 'right']}
      className="rounded-control border-(length:--stroke) border-ground bg-ink text-ground transition-[opacity,translate] duration-200 ease-ui data-ending-style:opacity-0 data-limited:hidden data-starting-style:translate-y-4 data-starting-style:opacity-0"
    >
      <Base.Content className="flex min-h-14 items-start gap-3 py-1 pr-1 pl-4">
        {/* Two actions do not fit beside the words on a phone, so together they take a line. */}
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2">
          {/* In short, the Undo stands beside the words on a narrow phone with large type too. */}
          <div className={cn('min-w-0 flex-1 py-3', isShort ? 'basis-24' : 'basis-36')}>
            <Base.Title className="font-sans text-body font-semibold" />
            {!isShort && <Base.Description className="text-small" />}
          </div>
          <div className="-ml-3 flex gap-3">
            {actions?.map(({ label, run }) => (
              <button
                key={label}
                type="button"
                className="min-h-12 shrink-0 rounded-tag px-3 font-bold underline decoration-(length:--stroke) underline-offset-4 focus-visible:outline-ground"
                onClick={() => {
                  run();
                  manager.close(toast.id);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
        <Base.Close
          aria-label="Dismiss"
          className="flex size-12 shrink-0 items-center justify-center rounded-tag focus-visible:outline-ground"
        >
          <X aria-hidden className="size-5" />
        </Base.Close>
      </Base.Content>
    </Base.Root>
  );
}
