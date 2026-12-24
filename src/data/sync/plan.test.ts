import { describe, expect, it } from 'vitest';
import { planSettings, planSync, type SyncPlan } from './plan';

const EMPTY: SyncPlan = { push: [], pull: [], deleteLocal: [], deleteRemote: [], forget: [] };
const local = (id: string, updatedAt: number) => ({ id, updatedAt });
const remote = (id: string, updatedAt: number) => ({ id, updatedAt });
const deleted = (id: string, deletedAt: number) => ({ id, deletedAt });

describe('planSync', () => {
  it('does nothing when both sides are empty or equal', () => {
    expect(planSync([], [], [])).toEqual(EMPTY);
    expect(planSync([local('a', 5)], [remote('a', 5)], [])).toEqual(EMPTY);
  });

  it('pushes a pack the server has never seen', () => {
    expect(planSync([local('a', 5)], [], [])).toEqual({ ...EMPTY, push: ['a'] });
  });

  it('pulls a pack this browser has never seen', () => {
    expect(planSync([], [remote('a', 5)], [])).toEqual({ ...EMPTY, pull: ['a'] });
  });

  it('keeps the newer copy when both have the pack', () => {
    expect(planSync([local('a', 9)], [remote('a', 5)], [])).toEqual({ ...EMPTY, push: ['a'] });
    expect(planSync([local('a', 5)], [remote('a', 9)], [])).toEqual({ ...EMPTY, pull: ['a'] });
  });

  it('removes a pack here that was on the server and is gone from it', () => {
    expect(planSync([local('a', 5)], [], [], [local('a', 5)])).toEqual({
      ...EMPTY,
      deleteLocal: ['a'],
    });
  });

  it('brings back a pack edited here after it was deleted elsewhere', () => {
    expect(planSync([local('a', 9)], [], [], [local('a', 5)])).toEqual({ ...EMPTY, push: ['a'] });
  });

  it('pushes a pack the server has never had, whatever else was seen there', () => {
    expect(planSync([local('a', 5)], [], [], [local('b', 5)])).toEqual({ ...EMPTY, push: ['a'] });
  });

  it('deletes on the server a pack deleted here after its last edit there', () => {
    expect(planSync([], [remote('a', 5)], [deleted('a', 8)])).toEqual({
      ...EMPTY,
      deleteRemote: ['a'],
    });
  });

  it('keeps a pack edited elsewhere after it was deleted here', () => {
    expect(planSync([], [remote('a', 9)], [deleted('a', 8)])).toEqual({
      ...EMPTY,
      pull: ['a'],
      forget: ['a'],
    });
  });

  it('drops a delete marker once the server has nothing left to delete', () => {
    expect(planSync([], [], [deleted('a', 8)])).toEqual({ ...EMPTY, forget: ['a'] });
  });

  it('treats a pack saved again after a delete as a pack', () => {
    expect(planSync([local('a', 9)], [remote('a', 5)], [deleted('a', 7)])).toEqual({
      ...EMPTY,
      push: ['a'],
      forget: ['a'],
    });
  });

  it('handles several packs at once', () => {
    const plan = planSync(
      [local('new', 1), local('older', 1), local('newer', 9)],
      [remote('older', 5), remote('newer', 5), remote('theirs', 3)],
      [deleted('gone', 9)],
    );
    expect(plan.push.sort()).toEqual(['new', 'newer']);
    expect(plan.pull.sort()).toEqual(['older', 'theirs']);
    expect(plan.forget).toEqual(['gone']);
  });
});

describe('planSettings', () => {
  it('keeps the newer settings', () => {
    expect(planSettings(9, 5)).toBe('push');
    expect(planSettings(5, 9)).toBe('pull');
    expect(planSettings(5, 5)).toBeNull();
  });
  it('pushes settings the server has never seen, once they were saved here', () => {
    expect(planSettings(5, null)).toBe('push');
    expect(planSettings(0, null)).toBeNull();
  });
});
