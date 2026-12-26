const STORAGE_PREFIX = 'sneak-peek:source-key:';

/**
 * The host's own key for a picture source (see PICTURE_SOURCES), kept in this browser
 * only. Empty when none is saved.
 */
export function loadSourceKey(sourceId: string): string {
  try {
    return localStorage.getItem(STORAGE_PREFIX + sourceId) ?? '';
  } catch {
    return '';
  }
}

export function saveSourceKey(sourceId: string, key: string): void {
  try {
    if (key.trim() === '') localStorage.removeItem(STORAGE_PREFIX + sourceId);
    else localStorage.setItem(STORAGE_PREFIX + sourceId, key.trim());
  } catch {
    // Storage is blocked: the key cannot be kept, and the source stays switched off.
  }
}
