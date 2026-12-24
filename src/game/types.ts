/** Every team a game can have, in turn order. A game uses the first two to six. */
export const TEAM_IDS = ['A', 'B', 'C', 'D', 'E', 'F'] as const;
export type Team = (typeof TEAM_IDS)[number];
export const MIN_TEAMS = 2;
export const MAX_TEAMS = TEAM_IDS.length;

export interface Settings {
  /** Odd sizes only, so the board always has a centre tile */
  gridSize: 3 | 5;
  /** null = timer off */
  timerSeconds: number | null;
  showCategory: boolean;
  sound: boolean;
  /** One entry per team in the game: always the first two to six of TEAM_IDS */
  teamNames: Partial<Record<Team, string>>;
}

export type Phase = 'picking' | 'guessing' | 'timeUp' | 'roundOver' | 'gameOver';

export interface RoundResult {
  /** null when the host revealed the answer without a correct guess */
  winner: Team | null;
  points: number;
}

export interface GameState {
  packId: string;
  /** Snapshot taken at START_GAME */
  settings: Settings;
  /**
   * The playing order: indexes into the pack's images, shuffled when the game starts.
   * `roundIndex` is a position in this list.
   */
  order: number[];
  roundIndex: number;
  /** gridSize * gridSize entries */
  revealed: boolean[];
  turn: Team;
  startingTeam: Team;
  /** One entry per team in the game */
  scores: Partial<Record<Team, number>>;
  phase: Phase;
  /** Epoch ms; null = untimed or paused */
  deadline: number | null;
  /** Remaining time while paused */
  pausedMs: number | null;
  /** The timer ran out during a turn */
  timeExpired: boolean;
  /** Set when a round ends, so the reveal can show the points awarded */
  roundResult: RoundResult | null;
  /** Earlier states for undo, oldest first. Each entry's own history is empty. */
  history: GameState[];
}

export type GameAction =
  | { type: 'START_GAME'; packId: string; settings: Settings; order: number[]; now: number }
  | { type: 'PICK_TILE'; index: number }
  | { type: 'GUESS_CORRECT' }
  | { type: 'GUESS_WRONG' }
  | { type: 'TIMER_EXPIRED'; now: number }
  | { type: 'CONTINUE_UNTIMED' }
  | { type: 'REVEAL_ANSWER' }
  | { type: 'NEXT_ROUND'; now: number }
  | { type: 'PAUSE'; now: number }
  | { type: 'RESUME'; now: number }
  | { type: 'UNDO' };
