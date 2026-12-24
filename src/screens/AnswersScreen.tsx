import { useEffect, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { BlobImage } from '../components/BlobImage';
import { roundCodes } from '../data/codes';
import { getPack } from '../data/db';
import { loadGame } from '../data/savedGame';
import { liveOf, type LiveGame } from '../data/sync/live';
import { watchLive } from '../data/sync/liveRemote';
import { syncNow } from '../data/sync/run';
import { packsReplaced } from '../data/sync/signal';
import type { Pack } from '../data/types';
import { useSync } from '../hooks/useSync';

/** The game being played in this browser, if there is one. */
function localGame(): LiveGame | null {
  const game = loadGame();
  return game ? liveOf(game, undefined) : null;
}

/**
 * The admin's private view of the game in progress: every image's code and answer,
 * in playing order. Meant for a second tab that is not mirrored to the TV, or for
 * another device signed in to the same account. It only reads where the game has got
 * to, so it can never change the one being played.
 */
export function AnswersScreen() {
  const { email } = useSync();
  const [local, setLocal] = useState(localGame);
  // From another device: undefined until the first answer comes back
  const [remote, setRemote] = useState<LiveGame | null | undefined>(undefined);

  // The game tab saves after every move; this fires here when it does.
  useEffect(() => {
    const refresh = () => setLocal(localGame());
    window.addEventListener('storage', refresh);
    return () => window.removeEventListener('storage', refresh);
  }, []);

  // A game in this browser comes first and needs no network. Without one, a signed-in
  // host follows the game on their other device.
  const elsewhere = local === null && email !== null;
  useEffect(() => {
    if (!elsewhere) return;
    setRemote(undefined);
    return watchLive(setRemote);
  }, [elsewhere]);

  const live = local ?? (elsewhere ? remote : null);

  // The pack is read again only for a new game: reading it on every move would reload
  // every thumbnail each time. A new game has a new order, even with the same pack.
  const packId = live?.packId;
  const packKey = live ? `${live.packId}:${live.order.join(',')}` : null;
  const [held, setHeld] = useState<{ key: string; pack: Pack | null } | null>(null);
  useEffect(() => {
    if (!packId || !packKey) return;
    let on = true;
    const read = () =>
      getPack(packId).then(
        (pack) => on && setHeld({ key: packKey, pack: pack ?? null }),
        () => on && setHeld({ key: packKey, pack: null }),
      );
    void read();
    // Sync may bring the pack, or a newer copy of it, while this page is open.
    const off = packsReplaced.on((ids) => {
      if (ids.includes(packId)) void read();
    });
    return () => {
      on = false;
      off();
    };
  }, [packId, packKey]);

  const pack = held && held.key === packKey ? held.pack : undefined;
  const fits = !!live && !!pack && live.order.every((index) => index < pack.rounds.length);
  // This device's copy of the pack is not the one being played on the other device.
  const stale = elsewhere && !!live && fits && (pack?.updatedAt ?? 0) !== live.packUpdatedAt;
  const missing = elsewhere && !!live && pack !== undefined && !fits;

  // Ask sync for the pack this device lacks, or has an older copy of.
  const wanted = missing || stale ? packKey : null;
  useEffect(() => {
    if (wanted) syncNow();
  }, [wanted]);

  const heading = <h1 className="text-3xl font-semibold tracking-tight">Answers</h1>;
  if (live === undefined || (live && pack === undefined)) return heading;

  if (missing) {
    return (
      <>
        {heading}
        <Card>
          <CardHeader>
            <CardTitle>Getting the pack</CardTitle>
            <CardDescription>
              This device does not have the pack being played yet. It appears here once sync has
              brought it over. If it does not, open Packs on the device running the game before
              starting, so the pack is synced first.
            </CardDescription>
          </CardHeader>
        </Card>
      </>
    );
  }

  if (!live || !pack || !fits) {
    return (
      <>
        {heading}
        <Card>
          <CardHeader>
            <CardTitle>No game in progress</CardTitle>
            <CardDescription>
              Start a game in another tab, or on another device signed in to the same account. This
              page then lists each image’s code and answer, and follows the game as it goes. Keep it
              off the TV.
              {email === null && ' To follow a game on another device, sign in here in Settings.'}
            </CardDescription>
          </CardHeader>
        </Card>
      </>
    );
  }

  const codes = roundCodes(pack.rounds);

  return (
    <>
      <div className="grid gap-2">
        {heading}
        <p className="text-sm text-muted-foreground">
          Match the code on the play screen to a row below. Keep this page off the TV.
        </p>
      </div>
      {stale && (
        <Alert>
          <AlertDescription>
            The pack was changed on the other device and this copy is older, so a row may be wrong.
            Check the code before reading an answer out.
          </AlertDescription>
        </Alert>
      )}
      <ol className="flex flex-col gap-3">
        {live.order.map((packIndex, position) => {
          const round = pack.rounds[packIndex];
          if (!round) return null;
          const current = !live.finished && position === live.roundIndex;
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
                        Image {position + 1} of {live.order.length}
                      </span>
                      {current && <Badge>Now playing</Badge>}
                    </div>
                    <p className="text-base font-medium">{round.answer || 'No answer set'}</p>
                    {round.description.trim() && (
                      <p className="whitespace-pre-line text-muted-foreground">
                        {round.description}
                      </p>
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
