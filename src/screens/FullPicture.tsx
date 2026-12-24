import { useMemo, useState, type CSSProperties } from 'react';
import type { Round } from '../data/types';
import { useObjectUrls } from '../hooks/useObjectUrls';

interface FullPictureProps {
  source: NonNullable<Round['source']>;
  alt: string;
  /** Tiles still covered at the reveal; the zoom waits for them to flip away. */
  covered: number;
  /** Told the empty band the whole picture leaves above itself, as a share of the board's side */
  onBand?: (band: number) => void;
}

const percent = (fraction: number) => `${fraction * 100}%`;

/**
 * Shown over the board once the round is over: starts on the square the teams
 * were guessing from and zooms out to the whole picture.
 */
export function FullPicture({ source, alt, covered, onBand }: FullPictureProps) {
  const urls = useObjectUrls(useMemo(() => [source.image], [source.image]));
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  if (!urls) return null;

  let frame: CSSProperties | undefined;
  if (size) {
    const { area } = source;
    const longest = Math.max(size.width, size.height);
    frame = {
      '--covered': covered,
      // Where the picture sits while the square fills the board.
      '--from-width': percent(size.width / area.width),
      '--from-height': percent(size.height / area.width),
      '--from-left': percent(-area.x / area.width),
      '--from-top': percent(-area.y / area.width),
      // Where it sits when all of it fits inside the board: centred across, and resting
      // on the bottom edge so the answer below stays close to a wide picture.
      '--to-width': percent(size.width / longest),
      '--to-height': percent(size.height / longest),
      '--to-left': percent((1 - size.width / longest) / 2),
      '--to-top': percent(1 - size.height / longest),
    } as CSSProperties;
  }

  return (
    // A line wider than the board, so the cropped image never shows at its rounded
    // corners. The backdrop fills the bars beside a picture that is not square.
    // Kept out of sight until the picture's size is known. The picture is lifted by the
    // frame's extra line, so its bottom edge is the board's own.
    <div
      className={`absolute -inset-px overflow-hidden rounded-xl bg-background ${size ? '' : 'invisible'}`}
      style={frame}
    >
      <img
        className={`absolute top-(--to-top) left-(--to-left) h-(--to-height) w-(--to-width) max-w-none -translate-y-px rounded-xl ${
          size ? 'animate-zoom-out motion-reduce:animate-none' : ''
        }`}
        src={urls[0]}
        alt={alt}
        draggable={false}
        onLoad={(event) => {
          const { naturalWidth: width, naturalHeight: height } = event.currentTarget;
          setSize({ width, height });
          onBand?.(1 - height / Math.max(width, height));
        }}
      />
    </div>
  );
}
