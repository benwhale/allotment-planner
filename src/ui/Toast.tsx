import { Toast as Base } from '@base-ui/react/toast';
import { X } from 'lucide-react';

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

/** Shows a message from anywhere. For undo, use `toastUndo` from `app/shell`. */
export function showToast({
  title,
  detail,
  action,
  otherAction,
  timeout = 6000,
  id,
}: ToastOptions): string {
  if (id) manager.close(id);
  return manager.add({
    ...(id ? { id } : {}),
    title,
    description: detail,
    timeout,
    data: { actions: [action, otherAction].filter((a) => a !== undefined) },
  });
}

export function closeToast(id: string): void {
  manager.close(id);
}

/** Rendered once by the app. */
export function Toaster() {
  return (
    <Base.Provider toastManager={manager} limit={2}>
      <Base.Portal>
        <Base.Viewport className="fixed inset-x-4 bottom-[calc(max(var(--chrome-bottom),var(--sheet-lift))+0.75rem)] z-60 mx-auto flex max-w-md flex-col-reverse gap-2 outline-none">
          <Toasts />
        </Base.Viewport>
      </Base.Portal>
    </Base.Provider>
  );
}

function Toasts() {
  const { toasts } = Base.useToastManager<ToastData>();
  return toasts.map((toast) => (
    <Base.Root
      key={toast.id}
      toast={toast}
      swipeDirection={['down', 'left', 'right']}
      className="rounded-control border-(length:--stroke) border-ground bg-ink text-ground transition-[opacity,translate] duration-200 ease-ui data-ending-style:opacity-0 data-limited:hidden data-starting-style:translate-y-4 data-starting-style:opacity-0"
    >
      <Base.Content className="flex min-h-14 items-start gap-3 py-1 pr-1 pl-4">
        {/* Two actions do not fit beside the words on a phone, so together they take a line. */}
        <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-2">
          <div className="min-w-0 flex-1 basis-36 py-3">
            <Base.Title className="font-sans text-body font-semibold" />
            <Base.Description className="text-small" />
          </div>
          <div className="-ml-3 flex gap-3">
            {toast.data?.actions.map(({ label, run }) => (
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
  ));
}
