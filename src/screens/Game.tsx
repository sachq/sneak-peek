import { useEffect, useMemo, useReducer } from 'react';
import { roundCodes } from '../data/codes';
import { shuffledOrder } from '../data/order';
import { saveGame } from '../data/savedGame';
import type { Pack } from '../data/types';
import { gameReducer } from '../game/reducer';
import type { GameState, Settings } from '../game/types';
import { useObjectUrls } from '../hooks/useObjectUrls';
import { PlayScreen } from './PlayScreen';

interface GameProps {
  pack: Pack;
  settings: Settings;
  /** A game restored after a refresh. Without it, a new game starts. */
  savedState?: GameState;
  /** Told the state after every move, so the app can bring the game back where it was. */
  onStateChange: (state: GameState) => void;
  onExit: () => void;
}

/** One game from start to exit. Mounting it starts the game; unmounting it ends it. */
export function Game({ pack, settings, savedState, onStateChange, onExit }: GameProps) {
  const [state, dispatch] = useReducer(
    gameReducer,
    null,
    () =>
      savedState ??
      gameReducer(null, {
        type: 'START_GAME',
        packId: pack.id,
        settings,
        // A fresh random order for every game.
        order: shuffledOrder(pack.rounds.length),
        now: Date.now(),
      }),
  );

  // Saved after every move, so a refresh restores the board.
  useEffect(() => {
    if (!state) return;
    saveGame(state);
    onStateChange(state);
    // Runs once per move; the callback itself is new on every render.
  }, [state]);

  // When the countdown passes its deadline, tell the reducer. It decides what happens.
  const deadline = state?.deadline ?? null;
  const timerRunning = deadline !== null && state?.timeExpired === false;
  useEffect(() => {
    if (!timerRunning || deadline === null) return;
    let id: ReturnType<typeof setTimeout>;
    // One wake-up at the deadline, not a poll. A timeout can fire a little early, so it checks.
    const check = () => {
      const now = Date.now();
      if (now >= deadline) dispatch({ type: 'TIMER_EXPIRED', now });
      else id = setTimeout(check, deadline - now);
    };
    check();
    return () => clearTimeout(id);
  }, [timerRunning, deadline]);

  const imageUrls = useObjectUrls(useMemo(() => pack.rounds.map((round) => round.image), [pack]));

  const codes = useMemo(() => roundCodes(pack.rounds), [pack]);

  // The image now in play: its place in the shuffled order points into the pack.
  const packIndex = state?.order[state.roundIndex];
  if (!state || packIndex === undefined) return null;
  const round = pack.rounds[packIndex];
  const imageUrl = imageUrls?.[packIndex];
  const code = codes[packIndex];
  if (!round || !imageUrl || !code) return null;

  return (
    <PlayScreen
      state={state}
      round={round}
      packCategory={pack.category}
      imageUrl={imageUrl}
      code={code}
      roundCount={state.order.length}
      dispatch={dispatch}
      onExit={onExit}
    />
  );
}
