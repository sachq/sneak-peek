import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Kbd } from '@/components/ui/kbd';
import type { Round } from '../data/types';
import { defaultTeamName } from '../data/settings';
import { leadingTeam, teamsOf } from '../game/reducer';
import type { GameAction, GameState, Team } from '../game/types';
import { Board } from './Board';
import { Timer } from './Timer';

interface PlayScreenProps {
  state: GameState;
  round: Round;
  /** The pack's category. Shown only when the hint setting is on. */
  packCategory: string;
  imageUrl: string;
  /** Shown so the admin can look the answer up in another tab. It is not a hint. */
  code: string;
  roundCount: number;
  /** The current time, for showing the countdown. */
  dispatch: (action: GameAction) => void;
  /** Leaves the game for the setup screen. */
  onExit: () => void;
}

interface HostControl {
  key: string;
  label: string;
  /** Whether the hint is shown. The reducer decides what is allowed. */
  visible: boolean;
  run: () => void;
}

const TITLE = 'text-tv-title font-semibold tracking-tight';
const MUTED = 'text-muted-foreground';
/** Host buttons: quiet, and sized with the screen so they read on a TV. */
/** Each team's colour on its name: at the top on its turn, and in the score table. */
const TEAM_COLOUR: Record<Team, string> = {
  A: 'text-team-a',
  B: 'text-team-b',
  C: 'text-team-c',
  D: 'text-team-d',
  E: 'text-team-e',
  F: 'text-team-f',
};
const CONTROL = 'h-auto gap-2 px-3 py-1.5 text-tv-hint font-normal text-muted-foreground';

/**
 * The points a team just won, beside its row. It sweeps in from the left when the round
 * is won and sweeps back out when the next image starts.
 */
function PointsWon({ points }: { points: number | null }) {
  // The number stays on while it leaves, after `points` has already gone back to null.
  const [last, setLast] = useState(points);
  if (points !== null && points !== last) setLast(points);
  const shown = points !== null;
  return (
    <span
      className="inline-block italic transition-[opacity,translate] duration-500 ease-reveal data-[shown=false]:-translate-x-12 data-[shown=false]:opacity-0 motion-reduce:transition-none"
      data-shown={shown}
      aria-hidden={!shown}
    >
      {last === null ? '' : `+${last}`}
    </span>
  );
}

export function PlayScreen(props: PlayScreenProps) {
  const { state, round, packCategory, imageUrl, code, roundCount, dispatch, onExit } = props;
  const { phase, turn, scores, settings, roundResult, deadline, pausedMs, timeExpired } = state;
  const teams = teamsOf(settings);
  const nameOf = (team: Team) => settings.teamNames[team] ?? defaultTeamName(team);
  const [confirmingQuit, setConfirmingQuit] = useState(false);
  // The empty band above a wide picture at the reveal, and the image it belongs to.
  const [band, setBand] = useState<{ roundIndex: number; share: number } | null>(null);

  const roundActive = phase === 'picking' || phase === 'guessing';
  const paused = pausedMs !== null;
  const timed = deadline !== null || paused;
  const showTimer = timed && (roundActive || phase === 'timeUp');

  const controls: HostControl[] = [
    {
      key: 'c',
      label: 'Correct',
      visible: phase === 'guessing',
      run: () => dispatch({ type: 'GUESS_CORRECT' }),
    },
    {
      key: 'w',
      label: 'Wrong',
      visible: phase === 'guessing',
      run: () => dispatch({ type: 'GUESS_WRONG' }),
    },
    {
      key: 'r',
      label: 'Reveal answer',
      visible: roundActive || phase === 'timeUp',
      run: () => dispatch({ type: 'REVEAL_ANSWER' }),
    },
    {
      key: 't',
      label: 'Keep playing without the timer',
      visible: phase === 'timeUp',
      run: () => dispatch({ type: 'CONTINUE_UNTIMED' }),
    },
    {
      key: 'p',
      label: paused ? 'Resume' : 'Pause',
      visible: roundActive && timed && !timeExpired,
      run: () => dispatch({ type: paused ? 'RESUME' : 'PAUSE', now: Date.now() }),
    },
    {
      key: 'n',
      label: 'Next',
      visible: phase === 'roundOver',
      run: () => dispatch({ type: 'NEXT_ROUND', now: Date.now() }),
    },
    { key: 'g', label: 'New game', visible: phase === 'gameOver', run: onExit },
    {
      key: 'u',
      label: 'Undo',
      visible: true,
      run: () => dispatch({ type: 'UNDO' }),
    },
  ];

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Leave browser shortcuts such as Cmd+R alone, and ignore a held key.
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      controls.find((control) => control.key === event.key.toLowerCase())?.run();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Every team in one table, in turn order, so the layout is the same for two teams or six.
  // During a game it has a gutter on its right, towards the board, where the points just
  // won show beside the team that won them. The cells carry the frame, so the gutter stays outside it.
  const CELL =
    'border-b px-4 py-2 transition-colors duration-200 ease-reveal group-first:border-t group-data-[turn=true]:bg-accent';
  const renderScores = (withGutter: boolean) => (
    <table className="w-full border-separate border-spacing-0 text-left">
      <caption className="sr-only">Scores</caption>
      <tbody>
        {teams.map((team) => {
          const won = phase === 'roundOver' && roundResult?.winner === team;
          return (
            <tr key={team} className="group" data-turn={roundActive && turn === team}>
              <th
                scope="row"
                // Takes the spare width, so the card does not change size when the points appear.
                className={`${CELL} w-full max-w-48 border-l font-semibold wrap-anywhere group-first:rounded-tl-xl group-last:rounded-bl-xl ${TEAM_COLOUR[team]}`}
              >
                {nameOf(team)}
              </th>
              <td
                className={`${CELL} border-r text-right text-tv-title font-semibold tracking-tight tabular-nums group-first:rounded-tr-xl group-last:rounded-br-xl`}
              >
                {scores[team] ?? 0}
              </td>
              {withGutter && (
                <td
                  className={`min-w-20 pl-3 text-left font-semibold tabular-nums ${TEAM_COLOUR[team]}`}
                >
                  <PointsWon points={won ? roundResult.points : null} />
                </td>
              )}
            </tr>
          );
        })}
      </tbody>
    </table>
  );

  const renderStatus = () => {
    switch (phase) {
      // Whose turn it is shows at the top. This space is kept for notices and the answer.
      case 'picking':
        return null;
      case 'guessing':
        return timeExpired ? <p className={MUTED}>Time’s up. This is the last guess.</p> : null;
      case 'timeUp':
        return (
          <>
            <p className={TITLE}>Time’s up</p>
            <p className={MUTED}>Reveal the answer, or keep playing without the timer.</p>
          </>
        );
      case 'roundOver': {
        // The answer appears once the tiles still covered have flipped away.
        const covered = state.revealed.filter((isRevealed) => !isRevealed).length;
        return (
          <div
            className="grid animate-answer gap-status-gap motion-reduce:animate-none"
            style={{ '--covered': covered } as CSSProperties}
          >
            <h1 className={TITLE}>{round.answer}</h1>
            {/* Keeps the line breaks typed in the pack editor. */}
            {round.description.trim() && (
              <p className="mx-auto max-w-half-screen text-tv-note font-light whitespace-pre-line text-foreground/80 italic">
                {round.description}
              </p>
            )}
          </div>
        );
      }
      case 'gameOver':
        return null;
    }
  };

  const leader = leadingTeam(scores);

  // The line above the board names the team on turn. At the reveal it is empty: the points
  // won show beside the score table, and the space under the board is for the answer.
  // At the reveal the picture and the text under it move up together, so that they
  // sit in the middle of the screen however wide the picture is.
  const lifted = phase === 'roundOver' && band?.roundIndex === state.roundIndex;
  const share = lifted ? band.share : 0;
  // How far the block moves up, in pixels, measured from where things are laid out.
  const [liftBy, setLiftBy] = useState(0);
  const stage = useRef<HTMLDivElement>(null);
  const status = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (!lifted) {
      setLiftBy(0);
      return;
    }
    const measure = () => {
      const board = stage.current?.querySelector<HTMLElement>('[data-board]');
      const text = status.current?.firstElementChild;
      if (!stage.current || !board || !(text instanceof HTMLElement)) return;
      // Positions inside the stage as laid out; the lift itself does not change them.
      const within = (element: HTMLElement) => {
        let offset = 0;
        let at: Element | null = element;
        while (at instanceof HTMLElement && at !== stage.current) {
          offset += at.offsetTop;
          at = at.offsetParent;
        }
        return offset;
      };
      const top = within(board) + share * board.offsetHeight;
      const bottom = within(text) + text.offsetHeight;
      setLiftBy((top + bottom) / 2 - stage.current.offsetHeight / 2);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [lifted, share, state.roundIndex]);
  const lift = {
    '--lift': `${liftBy}px`,
    '--covered': state.revealed.filter((isRevealed) => !isRevealed).length,
  } as CSSProperties;
  // Only while lifted, so everything is back in place at once when the next image starts.
  const liftClass = lifted ? 'lift-to-centre' : '';

  let topLine = '';
  let topLineColour = '';
  if (roundActive) {
    topLine = nameOf(turn);
    topLineColour = TEAM_COLOUR[turn];
  } else if (phase === 'gameOver') {
    topLine = 'Final score';
  }
  // The category is a hint the admin chose to show; it is not the answer.
  const category = settings.showCategory ? packCategory.trim() : undefined;

  return (
    <main className="dark grid min-h-screen grid-rows-[auto_1fr_auto] justify-items-center gap-2 bg-background p-4 text-center text-tv-body text-foreground">
      <header className="relative grid w-full grid-cols-[1fr_auto] items-center">
        {/* Where the game is: centred over the board, laid over the menu row so it takes no
            room of its own. */}
        <p
          className={`absolute top-1/2 left-1/2 flex -translate-1/2 items-center gap-2 text-tv-hint whitespace-nowrap ${MUTED}`}
        >
          {phase !== 'gameOver' && (
            <span>
              Image {state.roundIndex + 1} of {roundCount}
            </span>
          )}
          {phase !== 'gameOver' && category && (
            <Badge variant="outline" className="h-auto px-3 text-tv-hint text-muted-foreground">
              {category}
            </Badge>
          )}
        </p>
        <div className={`flex flex-wrap items-center gap-1 text-tv-hint ${MUTED}`}>
          {phase === 'gameOver' ? null : confirmingQuit ? (
            <>
              Quit this game?
              <Button variant="ghost" type="button" className={CONTROL} onClick={onExit}>
                Quit
              </Button>
              <Button
                variant="ghost"
                type="button"
                className={CONTROL}
                onClick={() => setConfirmingQuit(false)}
              >
                Keep playing
              </Button>
            </>
          ) : (
            <Button
              variant="ghost"
              type="button"
              className={CONTROL}
              onClick={() => setConfirmingQuit(true)}
            >
              Quit
            </Button>
          )}
        </div>
        {/* A new countdown starts from a fresh clock reading. */}
        <Timer
          key={deadline}
          deadline={deadline}
          pausedMs={pausedMs}
          timeExpired={timeExpired}
          shown={showTimer}
        />
      </header>

      {/* The board and the answer under it are one block, centred in the height between
          the menu and the key hints. */}
      <div ref={stage} className="relative grid w-full justify-items-center gap-2 self-center">
        {/* The board in the middle, the scores to its left under the menu. On a tall
          screen the scores move above the board, so the answer stays right under the picture. */}
        <div className="grid w-full grid-cols-[1fr_auto_1fr] items-start gap-6 portrait:grid-cols-1 portrait:justify-items-center">
          <div className="w-fit min-w-80 justify-self-start portrait:order-first portrait:justify-self-center">
            {phase !== 'gameOver' && renderScores(true)}
          </div>
          <div className={`${liftClass} grid justify-items-center gap-header-gap`} style={lift}>
            {/* On its own line under the menu. Kept when empty, so nothing below it moves. */}
            <p className={`min-h-lh ${TITLE} ${topLineColour}`} aria-live="polite">
              {topLine}
            </p>
            {phase === 'gameOver' ? (
              <div className="grid justify-items-center gap-6">
                <h1 className={TITLE}>{leader ? `${nameOf(leader)} wins` : 'It’s a tie'}</h1>
                {renderScores(false)}
              </div>
            ) : (
              // 12px between the picture and the text under it.
              <div className="grid justify-items-center gap-3">
                <Board
                  // A new board per image, so tiles never fade over the next picture.
                  key={state.roundIndex}
                  imageUrl={imageUrl}
                  source={round.source}
                  imageAlt={phase === 'roundOver' ? round.answer : 'Hidden image'}
                  gridSize={settings.gridSize}
                  revealed={state.revealed}
                  uncovered={phase === 'roundOver'}
                  canPick={phase === 'picking'}
                  onPick={(index) => dispatch({ type: 'PICK_TILE', index })}
                  onBand={(share) => setBand({ roundIndex: state.roundIndex, share })}
                />
                {/* The admin matches this code to a row on the Answers page. It is not a hint. */}
                <Badge
                  variant="outline"
                  className="h-auto px-3 font-mono text-tv-hint text-muted-foreground"
                  aria-label={`Answer code ${code}`}
                >
                  {code}
                </Badge>
              </div>
            )}
          </div>
          <div className="portrait:hidden" />
        </div>

        {/* Right under the board. Its height is kept while empty, so the board stays put
          when an answer with up to two lines of description appears. */}
        <div
          className={`${liftClass} grid min-h-status content-start gap-status-gap leading-snug`}
          style={lift}
          ref={status}
          aria-live="polite"
        >
          {renderStatus()}
        </div>
      </div>

      <footer className="flex flex-wrap justify-center gap-2">
        {controls
          .filter((control) => control.visible)
          .map(({ key, label, run }) => (
            <Button key={key} variant="ghost" type="button" className={CONTROL} onClick={run}>
              <Kbd className="h-auto px-2 text-tv-hint">{key.toUpperCase()}</Kbd> {label}
            </Button>
          ))}
      </footer>
    </main>
  );
}
