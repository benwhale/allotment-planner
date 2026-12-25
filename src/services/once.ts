/** Remembers the last answer, which is enough when every component asks the same question. */
export function once<A extends unknown[], R>(work: (...args: A) => R): (...args: A) => R {
  let last: { args: A; answer: R } | undefined;
  return (...args) => {
    if (!last?.args.every((arg, i) => Object.is(arg, args[i]))) {
      last = { args, answer: work(...args) };
    }
    return last.answer;
  };
}
