import { type Sign, SignMark } from '@/map';

/** The same sign beside its words, for the key. */
export const SignPicture = ({ sign, size = 22 }: { sign: Sign; size?: number }) => (
  <svg
    aria-hidden
    width={size}
    height={size}
    viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`}
    className="shrink-0"
  >
    <SignMark sign={sign} px={size} />
  </svg>
);
