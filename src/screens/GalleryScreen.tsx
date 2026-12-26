import { useEffect, useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { imageCount, UNTITLED_PACK } from '../data/packs';
import { copyPublicPack, listPublicPacks } from '../data/sync/gallery';
import type { GalleryPack } from '../data/sync/rows';
import { syncConfigured } from '../data/sync/supabase';
import { useSync } from '../hooks/useSync';

/** Public packs from other hosts, which a signed-in host can copy into their own packs. */
export function GalleryScreen() {
  const sync = useSync();
  const signedIn = sync.email !== null;
  // null until the list has arrived
  const [packs, setPacks] = useState<GalleryPack[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // The pack being copied now, and where each copied pack ended up
  const [copying, setCopying] = useState<string | null>(null);
  const [copies, setCopies] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    listPublicPacks().then(
      (found) => live && setPacks(found),
      () =>
        live && setError('The public packs could not be loaded. Check the internet connection.'),
    );
    return () => {
      live = false;
    };
  }, [signedIn]);

  const copy = async (entry: GalleryPack) => {
    setCopying(entry.id);
    setError(null);
    try {
      const pack = await copyPublicPack(entry);
      setCopies((done) => ({ ...done, [entry.id]: pack.id }));
    } catch {
      setError(
        `“${entry.name || UNTITLED_PACK}” could not be added. It may no longer be public, or the connection dropped.`,
      );
    }
    setCopying(null);
  };

  return (
    <>
      <Button asChild variant="link" className="self-start px-0">
        <a href="/packs">← Your packs</a>
      </Button>
      <h1 className="text-3xl font-semibold tracking-tight">Public packs</h1>
      <p className="text-sm text-muted-foreground">
        Packs other hosts have chosen to share. Adding one puts your own copy in your packs, to play
        or change as you like. To share one of yours, tick Public in its editor.
      </p>
      {!syncConfigured || !signedIn ? (
        <p className="text-sm text-muted-foreground">
          {syncConfigured ? (
            <>
              Sign in to see public packs. You can do that in{' '}
              <a className="underline underline-offset-4" href="/settings">
                Settings
              </a>
              .
            </>
          ) : (
            'This copy of the app has no accounts, so there are no public packs to show.'
          )}
        </p>
      ) : (
        <>
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          {packs === null && !error && (
            <p className="text-sm text-muted-foreground" aria-live="polite">
              Loading…
            </p>
          )}
          {packs?.length === 0 && (
            <p className="text-sm text-muted-foreground">No one has shared a pack yet.</p>
          )}
          <ul className="flex flex-col gap-3">
            {packs?.map((entry) => (
              <li key={entry.id}>
                <Card>
                  <CardContent className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex min-w-0 flex-wrap items-center gap-2">
                      <span className="text-base font-medium">{entry.name || UNTITLED_PACK}</span>
                      {entry.category && <Badge variant="outline">{entry.category}</Badge>}
                      <Badge variant="secondary">{imageCount(entry.imageCount)}</Badge>
                    </div>
                    {copies[entry.id] ? (
                      <Button asChild variant="outline">
                        <a href={`/packs/${copies[entry.id]}`}>Added: open it</a>
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        disabled={copying !== null}
                        onClick={() => void copy(entry)}
                      >
                        {copying === entry.id ? 'Adding…' : 'Add to my packs'}
                      </Button>
                    )}
                  </CardContent>
                </Card>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
