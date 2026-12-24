/**
 * Lets the storage layer and the sync layer tell each other that something changed,
 * without either importing the other.
 */
function channel<T>() {
  const listeners = new Set<(value: T) => void>();
  return {
    emit: (value: T) => listeners.forEach((listener) => listener(value)),
    /** Returns a function that stops listening. */
    on: (listener: (value: T) => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
}

/** A pack or the settings were saved or deleted in this browser. */
export const localChange = channel<void>();
/** Sync replaced or removed these packs in this browser's storage. */
export const packsReplaced = channel<string[]>();
/** Sync replaced the settings in this browser's storage. */
export const settingsReplaced = channel<void>();
