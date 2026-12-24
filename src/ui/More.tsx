import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Button } from './Button';

/** What few people need, behind a button until they ask for it. */
export function More({
  label,
  isOpen = false,
  children,
}: {
  /** What the button gives: "Measure it another way". */
  label: string;
  /** Open from the start, because what is in it is in use. */
  isOpen?: boolean;
  children: ReactNode;
}) {
  const [isShown, setIsShown] = useState(isOpen);
  // It does not close by itself again, under the hand of whoever is using it.
  if (isOpen && !isShown) setIsShown(true);

  const isAsked = useRef(false);
  const content = useRef<HTMLDivElement>(null);
  // The button is gone, so whoever pressed it with a key goes on from here. Not from the first field
  // in it, which would bring up the keyboard of a phone.
  useEffect(() => {
    if (isShown && isAsked.current) content.current?.focus({ preventScroll: true });
  }, [isShown]);

  if (isShown) {
    return (
      <div ref={content} tabIndex={-1} className="flex flex-col gap-5 outline-none">
        {children}
      </div>
    );
  }
  return (
    <Button
      variant="quiet"
      className="-ml-4 self-start"
      onClick={() => {
        isAsked.current = true;
        setIsShown(true);
      }}
    >
      {label}
    </Button>
  );
}
