import { describe, expect, it } from 'vitest';
import { latestSaver } from './latestSaver';

/** A save that finishes only when the test says so. */
function manualSave() {
  const started: string[] = [];
  const finish: Array<(ok: boolean) => void> = [];
  const save = (value: string) => {
    started.push(value);
    return new Promise<void>((resolve, reject) => {
      finish.push((ok) => (ok ? resolve() : reject(new Error('full'))));
    });
  };
  return { started, finish, save };
}

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('latestSaver', () => {
  it('saves at once when nothing is running', () => {
    const { started, save } = manualSave();
    latestSaver(save, () => {})('a');
    expect(started).toEqual(['a']);
  });

  it('skips values replaced while a save was running, and ends on the last one', async () => {
    const { started, finish, save } = manualSave();
    const push = latestSaver(save, () => {});
    push('a');
    push('ab');
    push('abc');
    expect(started).toEqual(['a']);
    finish[0]?.(true);
    await settle();
    expect(started).toEqual(['a', 'abc']);
    finish[1]?.(true);
    await settle();
    expect(started).toEqual(['a', 'abc']);
  });

  it('reports each result and keeps saving after a failure', async () => {
    const { started, finish, save } = manualSave();
    const results: boolean[] = [];
    const push = latestSaver(save, (saved) => results.push(saved));
    push('a');
    push('b');
    finish[0]?.(false);
    await settle();
    finish[1]?.(true);
    await settle();
    expect(results).toEqual([false, true]);
    expect(started).toEqual(['a', 'b']);
  });
});
