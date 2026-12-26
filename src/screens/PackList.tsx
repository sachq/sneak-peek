import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { deletePack, listPacks, savePack } from '../data/db';
import { exportPack, importPack, PackFileError, packFileName } from '../data/packFile';
import { imageCount, NEW_PACK, UNTITLED_PACK } from '../data/packs';
import { packsReplaced } from '../data/sync/signal';
import { syncConfigured } from '../data/sync/supabase';
import type { Pack } from '../data/types';
import { navigate } from '../hooks/useRoute';
import { useSync } from '../hooks/useSync';

export function PackList() {
  const [packs, setPacks] = useState<Pack[] | null>(null);
  const sync = useSync();
  // Signed in and still copying: an empty list may be about to fill.
  const arriving = sync.email !== null && sync.status === 'syncing';
  const [confirmingId, setConfirmingId] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let live = true;
    const load = () => void listPacks().then((found) => live && setPacks(found));
    load();
    // Packs that arrive from, or are removed by, sync show up without a refresh.
    const stop = packsReplaced.on(load);
    return () => {
      live = false;
      stop();
    };
  }, []);

  // A new pack exists only once it is saved in the editor.
  const create = () => navigate(`/packs/${NEW_PACK}`);

  const remove = async (id: string) => {
    await deletePack(id);
    setPacks(await listPacks());
  };

  const download = async (pack: Pack) => {
    const url = URL.createObjectURL(
      new Blob([await exportPack(pack)], { type: 'application/json' }),
    );
    const link = document.createElement('a');
    link.href = url;
    link.download = packFileName(pack);
    link.click();
    // Give the browser a moment to start the download before freeing the file.
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const onFileChosen = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Clear the input so the same file can be chosen again.
    event.target.value = '';
    if (!file) return;
    try {
      const pack = importPack(await file.text());
      // Make sure every image really opens before the pack is saved.
      for (const [index, round] of pack.rounds.entries()) {
        try {
          (await createImageBitmap(round.image)).close();
        } catch {
          throw new PackFileError(`Image ${index + 1} in this pack file is damaged.`);
        }
      }
      await savePack(pack);
      setPacks(await listPacks());
      setImportError(null);
    } catch (error) {
      setImportError(
        error instanceof PackFileError ? error.message : 'This pack could not be imported.',
      );
    }
  };

  if (!packs) return null;

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl font-semibold tracking-tight">Packs</h1>
        <div className="flex flex-wrap gap-2">
          {/* Only in a build that was given a Supabase project. */}
          {syncConfigured && (
            <Button asChild variant="outline">
              <a href="/gallery">Public packs</a>
            </Button>
          )}
          <Button variant="outline" type="button" onClick={() => fileInput.current?.click()}>
            Import pack
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={(event) => void onFileChosen(event)}
          />
          <Button type="button" onClick={create}>
            New pack
          </Button>
        </div>
      </div>
      {importError && (
        <Alert variant="destructive">
          <AlertDescription>{importError}</AlertDescription>
        </Alert>
      )}
      {packs.length === 0 && (
        <p className="text-sm text-muted-foreground" aria-live="polite">
          {arriving
            ? 'Getting your packs from your account…'
            : 'No packs yet. Create one to add images.'}
        </p>
      )}
      <ul className="flex flex-col gap-3">
        {packs.map((pack) => (
          <li key={pack.id}>
            <Card>
              <CardContent className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <a
                    className="text-base font-medium underline-offset-4 hover:underline"
                    href={`/packs/${pack.id}`}
                  >
                    {pack.name || UNTITLED_PACK}
                  </a>
                  <Badge variant="secondary">{imageCount(pack.rounds.length)}</Badge>
                  {pack.isPublic && <Badge variant="outline">Public</Badge>}
                </div>
                {confirmingId === pack.id ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-muted-foreground">Delete this pack?</span>
                    <Button variant="outline" type="button" onClick={() => setConfirmingId(null)}>
                      Cancel
                    </Button>
                    <Button
                      variant="destructive"
                      type="button"
                      onClick={() => void remove(pack.id)}
                    >
                      Delete
                    </Button>
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline">
                      <a href={`/packs/${pack.id}`}>Edit</a>
                    </Button>
                    <Button variant="outline" type="button" onClick={() => void download(pack)}>
                      Export
                    </Button>
                    <Button variant="ghost" type="button" onClick={() => setConfirmingId(pack.id)}>
                      Delete
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
    </>
  );
}
