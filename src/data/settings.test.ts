import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, gameSettings, parseSettings } from './settings';

describe('parseSettings', () => {
  it('returns the defaults for missing or broken data', () => {
    for (const value of [null, undefined, 'x', 7, [], {}]) {
      expect(parseSettings(value)).toEqual(DEFAULT_SETTINGS);
    }
  });

  it('keeps valid settings through a save and load', () => {
    const settings = {
      gridSize: 3,
      timerSeconds: null,
      showCategory: true,
      sound: false,
      teamNames: { A: 'Red', B: '' },
    };
    expect(parseSettings(JSON.parse(JSON.stringify(settings)))).toEqual(settings);
  });

  it('falls back to the default grid for a size that is no longer offered', () => {
    expect(parseSettings({ gridSize: 4 }).gridSize).toBe(DEFAULT_SETTINGS.gridSize);
  });

  it('keeps extra teams, and stops at the first one that is missing', () => {
    const names = (teamNames: unknown) => parseSettings({ teamNames }).teamNames;
    expect(names({ A: 'Red', B: 'Blue', C: 'Green' })).toEqual({ A: 'Red', B: 'Blue', C: 'Green' });
    expect(names({ A: 'Red', B: 'Blue', D: 'Lost' })).toEqual({ A: 'Red', B: 'Blue' });
    expect(names({ A: 'Red', B: 'Blue', C: 7, D: 'Lost' })).toEqual({ A: 'Red', B: 'Blue' });
    expect(names({ C: 'Green' })).toEqual({ A: 'Team A', B: 'Team B', C: 'Green' });
  });

  it('gives a blank extra team its default name for the game', () => {
    const settings = { ...DEFAULT_SETTINGS, teamNames: { A: 'Red', B: 'Blue', C: ' ' } };
    expect(gameSettings(settings).teamNames).toEqual({ A: 'Red', B: 'Blue', C: 'Team C' });
  });

  it('replaces only the invalid fields', () => {
    const parsed = parseSettings({
      gridSize: 6,
      timerSeconds: 7,
      showCategory: 'yes',
      sound: false,
      teamNames: { A: 42, B: 'Blue' },
    });
    expect(parsed).toEqual({ ...DEFAULT_SETTINGS, sound: false, teamNames: { A: 'Team A', B: 'Blue' } });
  });

  it('never hands out the shared default team names', () => {
    expect(parseSettings(null).teamNames).not.toBe(DEFAULT_SETTINGS.teamNames);
  });
});

describe('gameSettings', () => {
  it('fills in blank team names', () => {
    const settings = { ...DEFAULT_SETTINGS, teamNames: { A: '  ', B: ' Blue ' } };
    expect(gameSettings(settings).teamNames).toEqual({ A: 'Team A', B: 'Blue' });
  });
});
