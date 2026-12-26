import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { pictureIsBigEnough, TOO_SMALL_MESSAGE } from '../data/image';
import {
  fetchImage,
  ImageFetchError,
  PICTURE_SOURCES,
  type FoundImage,
  type PictureSource,
} from '../data/internet';
import { loadSourceKey } from '../data/sourceKeys';

interface InternetImageDialogProps {
  /** Words to search for as the dialog opens; empty to start with no search */
  initialQuery: string;
  onCancel: () => void;
  /** The downloaded picture, ready to crop */
  onPicked: (picture: Blob) => void;
}

/** Finds a picture in one of the picture sources, or takes one from a pasted address. */
export function InternetImageDialog({
  initialQuery,
  onCancel,
  onPicked,
}: InternetImageDialogProps) {
  const [query, setQuery] = useState(initialQuery);
  const [source, setSource] = useState<PictureSource>(PICTURE_SOURCES[0]!);
  // A source that needs the host's own key is locked until one is set in Settings.
  const sourceKey = loadSourceKey(source.id);
  const locked = source.key !== undefined && sourceKey === '';
  const [address, setAddress] = useState('');
  // null until a search has run
  const [results, setResults] = useState<FoundImage[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Stops whatever is still loading when a new request starts or the dialog closes.
  const request = useRef<AbortController | null>(null);

  const begin = () => {
    request.current?.abort();
    request.current = new AbortController();
    setBusy(true);
    setError(null);
    return request.current.signal;
  };

  const run = async (work: (signal: AbortSignal) => Promise<void>, fallback: string) => {
    const signal = begin();
    try {
      await work(signal);
    } catch (failure) {
      if (signal.aborted) return;
      setError(failure instanceof ImageFetchError ? failure.message : fallback);
    }
    if (!signal.aborted) setBusy(false);
  };

  const search = (words: string) =>
    run(
      async (signal) => setResults(await source.search(words, { key: sourceKey, signal })),
      'The search could not be reached. Check the internet connection.',
    );

  const download = (url: string) =>
    run(async (signal) => {
      const picture = await fetchImage(url, signal);
      if (!(await pictureIsBigEnough(picture))) throw new ImageFetchError(TOO_SMALL_MESSAGE);
      if (!signal.aborted) onPicked(picture);
    }, 'The picture could not be downloaded.');

  useEffect(() => {
    if (initialQuery.trim() !== '') void search(initialQuery.trim());
    return () => request.current?.abort();
    // Runs once, as the dialog opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const onSearch = (event: FormEvent) => {
    event.preventDefault();
    if (query.trim() !== '' && !locked) void search(query.trim());
  };

  const onAddress = (event: FormEvent) => {
    event.preventDefault();
    if (address.trim() !== '') void download(address);
  };

  return (
    <Dialog open onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="max-h-dvh overflow-y-auto" showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Image from the internet</DialogTitle>
          <DialogDescription>
            Search for a picture, or paste the address of a picture.
          </DialogDescription>
        </DialogHeader>

        <form className="grid gap-2" onSubmit={onSearch}>
          <Label htmlFor="image-search">Search</Label>
          <NativeSelect
            aria-label="Where to search"
            disabled={busy}
            value={source.id}
            onChange={(event) => {
              // Results from the other source no longer match the picker.
              setSource(PICTURE_SOURCES.find(({ id }) => id === event.target.value) ?? source);
              setResults(null);
            }}
          >
            {PICTURE_SOURCES.map(({ id, label }) => (
              <NativeSelectOption key={id} value={id}>
                {label}
              </NativeSelectOption>
            ))}
          </NativeSelect>
          <div className="flex gap-2">
            <Input
              autoComplete="off"
              id="image-search"
              type="search"
              value={query}
              autoFocus
              onChange={(event) => setQuery(event.target.value)}
            />
            <Button
              type="submit"
              variant="outline"
              disabled={busy || locked || query.trim() === ''}
            >
              Search
            </Button>
          </div>
          {locked ? (
            <p className="text-sm text-muted-foreground">
              This source needs your own key. Add it in{' '}
              <a className="underline underline-offset-4" href="/settings">
                Settings
              </a>
              .
            </p>
          ) : (
            source.note && <p className="text-sm text-muted-foreground">{source.note}</p>
          )}
        </form>

        {results && results.length === 0 && !busy && (
          <p className="text-sm text-muted-foreground">No pictures found. Try other words.</p>
        )}
        {results && results.length > 0 && (
          <ul
            className="grid max-h-80 grid-cols-3 gap-2 overflow-y-auto p-1"
            aria-label="Search results"
          >
            {results.map((found) => (
              <li key={found.url}>
                <button
                  type="button"
                  className="block w-full rounded-lg outline-none ring-offset-2 ring-offset-background hover:ring-2 hover:ring-ring/50 focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                  disabled={busy}
                  aria-label={found.title}
                  title={found.title}
                  onClick={() => void download(found.url)}
                >
                  <img
                    className="aspect-square w-full rounded-lg border object-cover"
                    src={found.thumbUrl}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    referrerPolicy="no-referrer"
                  />
                </button>
              </li>
            ))}
          </ul>
        )}

        <form className="grid gap-2" onSubmit={onAddress}>
          <Label htmlFor="image-address">Or paste a picture’s address</Label>
          <div className="flex gap-2">
            <Input
              autoComplete="off"
              id="image-address"
              type="url"
              inputMode="url"
              placeholder="https://"
              value={address}
              onChange={(event) => setAddress(event.target.value)}
            />
            <Button type="submit" variant="outline" disabled={busy || address.trim() === ''}>
              Use
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            Many sites block this. If it fails, download the picture and use Add image.
          </p>
        </form>

        {busy && (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Loading…
          </p>
        )}
        {error && (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        )}
        <DialogFooter>
          <Button variant="outline" type="button" onClick={onCancel}>
            Cancel
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
