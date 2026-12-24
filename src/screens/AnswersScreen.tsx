import { useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { BlobImage } from '../components/BlobImage';
import { roundCodes } from '../data/codes';
import { getPack } from '../data/db';
import { loadGame } from '../data/savedGame';
import type { Pack } from '../data/types';
import type { GameState } from '../game/types';

interface Loaded {
  game: GameState;
  pack: Pack;
}

/**
 * The admin's private view of the game in progress: every image's code and answer,
 * in playing order. Meant for a second tab that is not mirrored to the TV. It only
 * reads the saved game, so it can never change the one being played.
 */
export function AnswersScreen() {
  // undefined while loading, null when no game is in progress
  const [loaded, setLoaded] = useState<Loaded | null | undefined>(undefined);

  // The pack read for the game being watched, kept so a move does not read it again.
  const held = useRef<{ key: string; pack: Pack } | null>(null);

  useEffect(() => {
    let live = true;
    const refresh = () => {
      const game = loadGame();
      if (!game) {
        held.current = null;
        setLoaded(null);
        return;
      }
      // A new game has a new order, even with the same pack: only then is the pack read
      // again. Reading it on every move would reload every thumbnail each time.
      const key = `${game.packId}:${game.order.join(',')}`;
      if (held.current?.key === key) {
        setLoaded({ game, pack: held.current.pack });
        return;
      }
      getPack(game.packId).then(
        (pack) => {
          if (!live) return;
          held.current = pack ? { key, pack } : null;
          setLoaded(pack ? { game, pack } : null);
        },
        () => live && setLoaded(null),
      );
    };
    refresh();
    // The game tab saves after every move; this fires here when it does.
    window.addEventListener('storage', refresh);
    return () => {
      live = false;
      window.removeEventListener('storage', refresh);
    };
  }, []);

  if (loaded === undefined) return null;

  const heading = <h1 className="text-3xl font-semibold tracking-tight">Answers</h1>;
  if (loaded === null) {
    return (
      <>
        {heading}
        <Card>
          <CardHeader>
            <CardTitle>No game in progress</CardTitle>
            <CardDescription>
              Start a game in another tab. This page then lists each image’s code and answer, and
              follows the game as it goes. Keep this tab off the TV.
            </CardDescription>
          </CardHeader>
        </Card>
      </>
    );
  }

  const { game, pack } = loaded;
  const codes = roundCodes(pack.rounds);
  const finished = game.phase === 'gameOver';

  return (
    <>
      <div className="grid gap-2">
        {heading}
        <p className="text-sm text-muted-foreground">
          Match the code on the play screen to a row below. Keep this tab off the TV.
        </p>
      </div>
      <ol className="flex flex-col gap-3">
        {game.order.map((packIndex, position) => {
          const round = pack.rounds[packIndex];
          if (!round) return null;
          const current = !finished && position === game.roundIndex;
          return (
            <li key={round.id}>
              <Card className={current ? 'ring-2 ring-primary' : undefined}>
                <CardContent className="flex items-center gap-4">
                  <BlobImage
                    className="size-thumb shrink-0 rounded-lg border object-cover"
                    blob={round.image}
                    alt=""
                  />
                  <div className="grid min-w-0 gap-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="outline" className="font-mono">
                        {codes[packIndex]}
                      </Badge>
                      <span className="text-muted-foreground">
                        Image {position + 1} of {game.order.length}
                      </span>
                      {current && <Badge>Now playing</Badge>}
                    </div>
                    <p className="text-base font-medium">{round.answer || 'No answer set'}</p>
                    {round.description.trim() && (
                      <p className="whitespace-pre-line text-muted-foreground">{round.description}</p>
                    )}
                  </div>
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ol>
    </>
  );
}
