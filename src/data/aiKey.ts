const STORAGE_KEY = 'sneak-peek:ai-key';

/** The host's Anthropic API key, kept in this browser only. Empty when none is saved. */
export function loadAiKey(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? '';
  } catch {
    return '';
  }
}

export function saveAiKey(key: string): void {
  try {
    if (key.trim() === '') localStorage.removeItem(STORAGE_KEY);
    else localStorage.setItem(STORAGE_KEY, key.trim());
  } catch {
    // Storage is blocked: the key cannot be kept, and generation will ask for it again.
  }
}
