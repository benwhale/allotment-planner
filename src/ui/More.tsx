import { type ReactNode, useState } from 'react';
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
  const [isAsked, setIsAsked] = useState(isOpen);
  if (isOpen || isAsked) return children;
  return (
    <Button variant="quiet" className="-ml-4 self-start" onClick={() => setIsAsked(true)}>
      {label}
    </Button>
  );
}
