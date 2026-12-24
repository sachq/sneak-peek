import { useNow } from '../hooks/useNow';

const LOW_TIME_MS = 10_000;

function formatTime(ms: number): string {
  const totalSeconds = Math.ceil(ms / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

interface TimerProps {
  /** When the countdown ends; null while it is paused or off */
  deadline: number | null;
  /** Time left while paused, otherwise null */
  pausedMs: number | null;
  timeExpired: boolean;
  /** False where the screen has no countdown to show; the space is kept. */
  shown: boolean;
}

/**
 * The countdown in the corner of the play screen. It keeps the ticking clock to
 * itself, so the board and scores are not drawn again several times a second.
 */
export function Timer({ deadline, pausedMs, timeExpired, shown }: TimerProps) {
  const paused = pausedMs !== null;
  const running = shown && deadline !== null && !paused && !timeExpired;
  const now = useNow(running);

  let remainingMs: number | null = null;
  if (shown) {
    if (paused) remainingMs = pausedMs;
    else if (timeExpired) remainingMs = 0;
    else if (deadline !== null) remainingMs = Math.max(deadline - now, 0);
  }

  return (
    <p
      className="min-h-lh justify-self-end text-tv-title font-semibold tracking-tight tabular-nums data-[low=true]:text-destructive"
      role="timer"
      data-low={remainingMs !== null && !paused && remainingMs <= LOW_TIME_MS}
    >
      {remainingMs === null ? '' : `${paused ? 'Paused · ' : ''}${formatTime(remainingMs)}`}
    </p>
  );
}
