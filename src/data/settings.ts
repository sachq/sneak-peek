import { MIN_TEAMS, TEAM_IDS } from '../game/types';
import type { Settings, Team } from '../game/types';
import { localChange } from './sync/signal';

export const TIMER_OPTIONS = [
  { seconds: 30, label: '30 seconds' },
  { seconds: 45, label: '45 seconds' },
  { seconds: 60, label: '1 minute' },
  { seconds: 90, label: '90 seconds' },
  { seconds: 120, label: '2 minutes' },
  { seconds: 180, label: '3 minutes' },
  { seconds: 300, label: '5 minutes' },
];

export const DEFAULT_TIMER_SECONDS = 60;

/** What a team is called until the admin names it. */
export const defaultTeamName = (team: Team): string => `Team ${team}`;

export const DEFAULT_SETTINGS: Settings = {
  gridSize: 5,
  timerSeconds: DEFAULT_TIMER_SECONDS,
  showCategory: false,
  sound: true,
  teamNames: { A: defaultTeamName('A'), B: defaultTeamName('B') },
};

const STORAGE_KEY = 'sneak-peek:settings';
/** When the settings were last saved in this browser, for sync */
const SAVED_AT_KEY = 'sneak-peek:settings-saved-at';

export const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** Builds valid settings from anything read out of storage; bad fields fall back to defaults. */
export function parseSettings(value: unknown): Settings {
  const source = isRecord(value) ? value : {};
  const names = isRecord(source.teamNames) ? source.teamNames : {};
  // Teams are the first two to six ids: the list stops at the first one with no stored name.
  const teamNames: Settings['teamNames'] = {};
  for (const [index, team] of TEAM_IDS.entries()) {
    const name = names[team];
    if (typeof name === 'string') teamNames[team] = name;
    else if (index < MIN_TEAMS) teamNames[team] = defaultTeamName(team);
    else break;
  }
  const { gridSize, timerSeconds, showCategory, sound } = source;
  return {
    gridSize: gridSize === 3 || gridSize === 5 ? gridSize : DEFAULT_SETTINGS.gridSize,
    timerSeconds:
      timerSeconds === null || TIMER_OPTIONS.some((option) => option.seconds === timerSeconds)
        ? (timerSeconds as number | null)
        : DEFAULT_SETTINGS.timerSeconds,
    showCategory: typeof showCategory === 'boolean' ? showCategory : DEFAULT_SETTINGS.showCategory,
    sound: typeof sound === 'boolean' ? sound : DEFAULT_SETTINGS.sound,
    teamNames,
  };
}

/** The settings a game starts with: a team name left blank gets its default. */
export function gameSettings(settings: Settings): Settings {
  const teamNames: Settings['teamNames'] = {};
  for (const team of TEAM_IDS) {
    const name = settings.teamNames[team];
    if (name !== undefined) teamNames[team] = name.trim() || defaultTeamName(team);
  }
  return { ...settings, teamNames };
}

export function loadSettings(): Settings {
  try {
    return parseSettings(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
  } catch {
    return parseSettings(null);
  }
}

function store(settings: Settings, at: number): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    localStorage.setItem(SAVED_AT_KEY, String(at));
  } catch {
    // Storage is full or blocked: the settings still apply until the page closes.
  }
}

export function saveSettings(settings: Settings): void {
  store(settings, Date.now());
  localChange.emit();
}

/** When the settings were last saved here, in milliseconds; 0 if never. */
export function settingsSavedAt(): number {
  try {
    return Number(localStorage.getItem(SAVED_AT_KEY)) || 0;
  } catch {
    return 0;
  }
}

/** Stores settings that came from sync, keeping the time they were saved elsewhere. */
export function storeSettingsFromSync(value: unknown, at: number): void {
  store(parseSettings(value), at);
}
