/**
 * Saves one value at a time. A value that arrives while a save is running waits,
 * and a newer one replaces it, so quick edits never queue up a write each: the
 * last value given is always the last one saved.
 */
export function latestSaver<T>(
  save: (value: T) => Promise<void>,
  onResult: (saved: boolean) => void,
): (value: T) => void {
  let running = false;
  let waiting: { value: T } | null = null;

  const run = (value: T) => {
    running = true;
    save(value)
      .then(
        () => true,
        () => false,
      )
      .then((saved) => {
        running = false;
        onResult(saved);
        if (waiting) {
          const next = waiting.value;
          waiting = null;
          run(next);
        }
      });
  };

  return (value) => {
    if (running) waiting = { value };
    else run(value);
  };
}
