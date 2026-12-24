import type { CSSProperties } from 'react';
import type { Round } from '../data/types';
import { FullPicture } from './FullPicture';

interface BoardProps {
  imageUrl: string;
  /** Stays generic until the round is over, so it cannot give the answer away. */
  imageAlt: string;
  /** The uncropped picture, when the pack has it; shown only once the round is over */
  source?: Round['source'];
  gridSize: number;
  revealed: boolean[];
  uncovered: boolean;
  canPick: boolean;
  onPick: (index: number) => void;
  /** Told the empty band above the whole picture at the reveal, as a share of the board's side */
  onBand?: (band: number) => void;
}

/* Tiles sit flush against each other with square corners; only the board's own
   corners are rounded. The negative margin makes cells overlap each other and the
   board's edge, which stops the image bleeding through sub-pixel seams. */
const CELL =
  'group -m-px min-h-0 min-w-0 bg-background outline-none transition-[opacity,transform,visibility] duration-500 ease-reveal motion-reduce:transition-none';
const CELL_HIDDEN = 'invisible rotate-y-90 opacity-0';
const TILE =
  'grid size-full place-items-center border bg-card text-tv-title font-semibold transition-colors group-enabled:group-hover:bg-accent group-focus-visible:ring-3 group-focus-visible:ring-ring group-focus-visible:ring-inset';

export function Board(props: BoardProps) {
  const { imageUrl, imageAlt, source, gridSize, revealed, uncovered, canPick, onPick, onBand } =
    props;
  const covered = revealed.filter((isRevealed) => !isRevealed).length;
  const tracks = `repeat(${gridSize}, minmax(0, 1fr))`;
  let coveredSoFar = 0;
  return (
    <div className="relative size-board portrait:size-board-narrow" data-board>
      <img
        className="absolute inset-0 size-full rounded-xl object-cover"
        src={imageUrl}
        alt={imageAlt}
        draggable={false}
      />
      {uncovered && source && (
        <FullPicture source={source} alt={imageAlt} covered={covered} onBand={onBand} />
      )}
      <div
        className="absolute inset-0 grid grid-cols-(--tracks) grid-rows-(--tracks) overflow-hidden rounded-xl perspective-distant"
        style={{ '--tracks': tracks } as CSSProperties}
      >
        {revealed.map((isRevealed, index) => {
          const hidden = isRevealed || uncovered;
          // Position among the tiles still covered, which sets its turn in the reveal.
          const order = isRevealed ? null : coveredSoFar++;
          // At the reveal, the tiles still covered flip away one after another.
          const classes = [
            CELL,
            hidden && CELL_HIDDEN,
            uncovered && order !== null && 'tile-stagger',
          ];
          return (
            <button
              key={index}
              type="button"
              className={classes.filter(Boolean).join(' ')}
              style={order === null ? undefined : ({ '--order': order } as CSSProperties)}
              disabled={hidden || !canPick}
              aria-label={`Tile ${index + 1}`}
              onClick={() => onPick(index)}
            >
              <span className={TILE}>{index + 1}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
