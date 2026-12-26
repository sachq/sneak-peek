import {
  ChevronLeftIcon,
  ChevronRightIcon,
  GlobeIcon,
  LockIcon,
  PlusIcon,
  SparklesIcon,
} from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Textarea } from '@/components/ui/textarea';
import { BlobImage } from '../components/BlobImage';
import { getPack, savePack } from '../data/db';
import { packsReplaced } from '../data/sync/signal';
import {
  AiError,
  answerKey,
  DEFAULT_IDEA_COUNT,
  generateIdeas,
  IDEA_COUNTS,
  MAX_INSTRUCTIONS,
} from '../data/aiPack';
import { loadAiKey } from '../data/aiKey';
import {
  cropCentre,
  FALLBACK_MIN_SIDE,
  MIN_SIDE,
  pictureIsBigEnough,
  pictureSize,
  prepareSource,
  TOO_SMALL_MESSAGE,
} from '../data/image';
import { fetchImage, LOOKUP_GAP_MS, pause } from '../data/internet';
import { choosePicture, picturesForIdea } from '../data/pictureChoice';
import { NEW_PACK, newPack, UNTITLED_PACK } from '../data/packs';
import { syncConfigured } from '../data/sync/supabase';
import { navigate, setLeaveGuard } from '../hooks/useRoute';
import { useSync } from '../hooks/useSync';
import type { CropArea, Pack, Round } from '../data/types';
import type { Settings } from '../game/types';
import { InternetImageDialog } from './InternetImageDialog';

// The crop tool is loaded when it is first opened, not with the rest of the app.
const CropDialog = lazy(() =>
  import('./CropDialog').then((module) => ({ default: module.CropDialog })),
);

/** The picture open in the crop dialog */
interface Cropping {
  url: string;
  picture: Blob;
  /** Set when adjusting an existing round; absent when adding a new one */
  roundId?: string;
  initialArea?: CropArea;
  note?: string;
}

const NO_ORIGINAL_NOTE =
  'Only the cropped square was kept for this image, so you can zoom in and move it, but not bring back what was cut off.';

/** Filling the pack with AI: what it is doing now, and how it ended */
interface AiRun {
  busy: boolean;
  /** Progress while busy, or the outcome afterwards */
  message: string;
  failed: boolean;
}

interface PackEditorProps {
  packId: string;
  gridSize: Settings['gridSize'];
}

export function PackEditor({ packId, gridSize }: PackEditorProps) {
  // undefined while loading, null when the pack does not exist
  const [pack, setPack] = useState<Pack | null | undefined>(undefined);
  const [cropping, setCropping] = useState<Cropping | null>(null);
  // Making a pack public needs an account to hold it.
  const signedIn = useSync().email !== null;
  const [saveFailed, setSaveFailed] = useState(false);
  // The image being edited; the first one until the admin picks another.
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [searching, setSearching] = useState(false);
  // Why the last picture chosen was turned away, if it was
  const [imageError, setImageError] = useState<string | null>(null);
  const [aiCount, setAiCount] = useState(DEFAULT_IDEA_COUNT);
  const [ai, setAi] = useState<AiRun | null>(null);
  // What the host wants from the AI, beyond the category; not saved with the pack
  const [aiNote, setAiNote] = useState('');
  // The newest pack, for work that adds images over several seconds while edits go on.
  const latest = useRef<Pack | null>(null);
  // The pack as it is stored. Edits are kept here in the editor until Save is pressed.
  const [stored, setStored] = useState<Pack | null>(null);
  const [saving, setSaving] = useState(false);
  const isNew = packId === NEW_PACK;
  const unsaved = pack != null && pack !== stored;
  // Read by the listeners below, which outlive a single render.
  const unsavedNow = useRef(false);
  unsavedNow.current = unsaved;

  useEffect(() => {
    let live = true;
    const show = (found: Pack | null, asStored: Pack | null) => {
      latest.current = found;
      setPack(found);
      setStored(asStored);
    };
    if (isNew) {
      // Not stored yet: it stays out of the pack list until it is saved.
      const blank = newPack();
      show(blank, blank);
      return () => {
        latest.current = null;
      };
    }
    const load = () =>
      void getPack(packId).then((found) => {
        if (live) show(found ?? null, found ?? null);
      });
    load();
    // A newer copy of this pack from another device replaces what is shown here, unless
    // there are edits waiting to be saved: those win when they are.
    const stop = packsReplaced.on((ids) => {
      if (ids.includes(packId) && !unsavedNow.current) load();
    });
    return () => {
      live = false;
      latest.current = null;
      stop();
    };
  }, [packId, isNew]);

  // Leaving with edits that are not saved is asked about first, in the app and in the browser.
  useEffect(() => {
    if (!unsaved) return;
    setLeaveGuard(() =>
      window.confirm('This pack has changes that are not saved. Leave without saving?'),
    );
    const onUnload = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', onUnload);
    return () => {
      setLeaveGuard(null);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [unsaved]);

  // Keeps the chosen thumbnail in view, for example after adding an image at the end.
  useEffect(() => {
    if (selectedId) {
      document
        .getElementById(`thumb-${selectedId}`)
        ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
  }, [selectedId, pack?.rounds.length]);

  // The image shown below, checked for size: a small one gets a note beside it.
  const shownImage = (pack?.rounds.find((round) => round.id === selectedId) ?? pack?.rounds[0])
    ?.image;
  const [softImage, setSoftImage] = useState<Blob | null>(null);
  useEffect(() => {
    if (!shownImage) return;
    let live = true;
    pictureSize(shownImage).then(
      ({ width, height }) =>
        live && setSoftImage(Math.min(width, height) < MIN_SIDE ? shownImage : null),
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [shownImage]);

  if (pack === undefined) return null;
  if (pack === null) {
    return (
      <>
        <h1 className="text-3xl font-semibold tracking-tight">Pack not found</h1>
        <Button asChild variant="link" className="self-start px-0">
          <a href="/packs">Back to packs</a>
        </Button>
      </>
    );
  }

  // Changes stay in the editor until Save is pressed.
  const update = (next: Pack) => {
    latest.current = next;
    setPack(next);
  };

  const saveNow = async () => {
    const saved = pack;
    setSaving(true);
    try {
      await savePack(saved);
      setSaveFailed(false);
      // Edits made while it was being written are still waiting to be saved.
      setStored(saved);
      // A new pack now has a lasting address of its own.
      if (isNew && latest.current === saved) navigate(`/packs/${saved.id}`, { replace: true });
    } catch {
      setSaveFailed(true);
    } finally {
      setSaving(false);
    }
  };

  // Images that still need an answer, in pack order
  const unanswered = pack.rounds.filter((round) => round.answer.trim() === '');
  /** Moves to the next image with no answer after the one shown, wrapping to the first. */
  const showNextUnanswered = () => {
    const from = pack.rounds.findIndex((round) => round.id === selectedId);
    const next =
      pack.rounds.slice(from + 1).find((round) => round.answer.trim() === '') ?? unanswered[0];
    if (next) setSelectedId(next.id);
  };

  const saveBar = (
    <div className="flex items-center justify-end gap-3">
      <p className="text-sm text-muted-foreground" aria-live="polite">
        {unsaved ? 'Changes not saved' : isNew ? 'Not saved yet' : 'Saved'}
      </p>
      <Button type="button" disabled={!unsaved || saving} onClick={() => void saveNow()}>
        {saving ? 'Saving…' : 'Save'}
      </Button>
    </div>
  );

  const updateRound = (id: string, patch: Partial<Round>) =>
    update({
      ...pack,
      rounds: pack.rounds.map((round) => (round.id === id ? { ...round, ...patch } : round)),
    });

  const selectedIndex = Math.max(
    pack.rounds.findIndex((round) => round.id === selectedId),
    0,
  );
  const selected = pack.rounds[selectedIndex];
  const lastIndex = pack.rounds.length - 1;

  const selectAt = (index: number) => setSelectedId(pack.rounds[index]?.id ?? null);

  const removeRound = (index: number) => {
    // The next image takes its place in the editor, or the one before if it was last.
    const neighbour = pack.rounds[index + 1] ?? pack.rounds[index - 1];
    setSelectedId(neighbour?.id ?? null);
    update({ ...pack, rounds: pack.rounds.filter((_, other) => other !== index) });
  };

  const moveRound = (index: number, offset: number) => {
    const rounds = [...pack.rounds];
    const [moved] = rounds.splice(index, 1);
    if (!moved) return;
    rounds.splice(index + offset, 0, moved);
    setSelectedId(moved.id);
    update({ ...pack, rounds });
  };

  const closeCrop = () => {
    if (cropping) URL.revokeObjectURL(cropping.url);
    setCropping(null);
  };

  // A file that cannot be read is passed on as it is; the crop dialog reports it.
  const cropNew = async (file: Blob) => {
    setImageError(null);
    const picture = await prepareSource(file).catch(() => file);
    if (!(await pictureIsBigEnough(picture))) {
      setImageError(TOO_SMALL_MESSAGE);
      return;
    }
    setCropping({ url: URL.createObjectURL(picture), picture });
  };

  const onFileChosen = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Clear the input so the same file can be chosen again.
    event.target.value = '';
    if (file) void cropNew(file);
  };

  const category = pack.category.trim();
  // Without the host's Anthropic API key, AI generation is locked.
  const aiLocked = loadAiKey() === '';

  // Claude lists answers for the category. Each gets a picture from the source that
  // suits it best (see PICTURE_SOURCES), then Wikipedia and Wikimedia Commons.
  const fillWithAi = async () => {
    const key = loadAiKey();
    if (key === '' || category === '') return;
    setAi({ busy: true, message: 'Asking Claude for ideas…', failed: false });
    try {
      // Read at the moment of the press, so images added since the last run count too.
      const existing = (latest.current ?? pack).rounds
        .map((round) => round.answer)
        .filter((answer) => answer.trim() !== '');
      const ideas = await generateIdeas(key, category, aiCount, existing, aiNote);
      const missed: string[] = [];
      const soft: string[] = [];
      let added = 0;
      for (const [index, idea] of ideas.entries()) {
        setAi({
          busy: true,
          message: `Finding picture ${index + 1} of ${ideas.length}: ${idea.answer}`,
          failed: false,
        });
        try {
          // The host may have typed this answer in while the run was going.
          const taken = (latest.current ?? pack).rounds.some(
            (round) => answerKey(round.answer) === answerKey(idea.answer),
          );
          if (taken) continue;
          if (index > 0) await pause(LOOKUP_GAP_MS);
          // Several pictures are tried: the first big enough, or failing that the best smaller one.
          const chosen = await choosePicture(picturesForIdea(idea, category), async (url) => {
            const picture = await fetchImage(url);
            return { picture, ...(await pictureSize(picture)) };
          });
          if (!chosen) throw new Error('No picture');
          const cropped = await cropCentre(chosen.picture, {
            minSide: FALLBACK_MIN_SIDE,
            portrait: idea.kind === 'person',
          });
          const current = latest.current;
          // The host left this pack while it was filling: stop adding to it.
          if (!current || current.id !== pack.id) return;
          const round: Round = {
            id: crypto.randomUUID(),
            answer: idea.answer,
            description: idea.description,
            ...cropped,
          };
          update({ ...current, rounds: [...current.rounds, round] });
          if (added === 0) setSelectedId(round.id);
          added += 1;
          if (chosen.small) soft.push(idea.answer);
        } catch {
          missed.push(idea.answer);
        }
      }
      const skipped =
        missed.length > 0 ? ` No usable picture was found for: ${missed.join(', ')}.` : '';
      const small =
        soft.length > 0
          ? ` Only a picture under ${MIN_SIDE}×${MIN_SIDE} pixels was found for: ${soft.join(', ')}. It may look soft on a TV, so replace it if you can.`
          : '';
      setAi({
        busy: false,
        message: `Added ${added} new ${added === 1 ? 'image' : 'images'}. Check each picture and use Adjust image where the crop is off.${small}${skipped}`,
        failed: added === 0,
      });
    } catch (error) {
      const message = error instanceof AiError ? error.message : 'Something went wrong. Try again.';
      setAi({ busy: false, message, failed: true });
    }
  };

  const adjustRound = (round: Round) => {
    const picture = round.source?.image ?? round.image;
    setCropping({
      url: URL.createObjectURL(picture),
      picture,
      roundId: round.id,
      initialArea: round.source?.area,
      note: round.source ? undefined : NO_ORIGINAL_NOTE,
    });
  };

  const onCropped = (image: Blob, area: CropArea) => {
    if (!cropping) return;
    const source = { image: cropping.picture, area };
    if (cropping.roundId) {
      updateRound(cropping.roundId, { image, source });
    } else {
      const round: Round = { id: crypto.randomUUID(), image, answer: '', description: '', source };
      update({ ...pack, rounds: [...pack.rounds, round] });
      setSelectedId(round.id);
    }
    closeCrop();
  };

  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button asChild variant="link" className="px-0">
          <a href="/packs">← All packs</a>
        </Button>
        {saveBar}
      </div>
      <div className="grid gap-2">
        <Label htmlFor="pack-name">Pack name</Label>
        <Input
          autoComplete="off"
          id="pack-name"
          className="h-10 text-lg font-medium md:text-lg"
          value={pack.name}
          placeholder={UNTITLED_PACK}
          onChange={(event) => update({ ...pack, name: event.target.value })}
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="pack-category">Category</Label>
        <Input
          autoComplete="off"
          id="pack-category"
          value={pack.category}
          required
          aria-invalid={pack.category.trim() === ''}
          aria-describedby="pack-category-hint"
          onChange={(event) => update({ ...pack, category: event.target.value })}
        />
        <p id="pack-category-hint" className="text-sm text-muted-foreground">
          Required: one category for every image in this pack. It is shown during play when the
          category hint is on in Settings.
        </p>
      </div>
      {/* Only in a build that was given a Supabase project. */}
      {syncConfigured && (
        <div className="grid gap-2">
          <div className="flex items-center gap-2">
            <input
              id="pack-public"
              type="checkbox"
              className="size-4 accent-primary"
              checked={pack.isPublic === true}
              disabled={!signedIn}
              aria-describedby="pack-public-hint"
              onChange={(event) => update({ ...pack, isPublic: event.target.checked })}
            />
            <Label htmlFor="pack-public">Public</Label>
          </div>
          <p id="pack-public-hint" className="text-sm text-muted-foreground">
            {signedIn ? (
              'Lists this pack under Public packs, where other signed-in hosts can see its name and category and add their own copy of it, images and answers included. Untick it to take it off the list; copies already made stay with their owners.'
            ) : (
              <>
                Sign in to share a pack with other hosts. You can do that in{' '}
                <a className="underline underline-offset-4" href="/settings">
                  Settings
                </a>
                .
              </>
            )}
          </p>
        </div>
      )}
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            type="button"
            disabled={category === '' || ai?.busy || aiLocked}
            onClick={() => void fillWithAi()}
          >
            {aiLocked ? <LockIcon /> : <SparklesIcon />}
            {ai?.busy ? 'Working…' : 'Generate images with AI'}
          </Button>
          <NativeSelect
            aria-label="How many images to generate"
            disabled={ai?.busy || aiLocked}
            value={aiCount}
            onChange={(event) => setAiCount(Number(event.target.value))}
          >
            {IDEA_COUNTS.map((count) => (
              <NativeSelectOption key={count} value={count}>
                {count} images
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </div>
        <p className="text-sm text-muted-foreground">
          {aiLocked ? (
            <>
              Locked: you need an Anthropic API key to generate images with AI. Add it in{' '}
              <a className="underline underline-offset-4" href="/settings">
                Settings
              </a>
              .
            </>
          ) : category === '' ? (
            'Enter a category first.'
          ) : (
            `Claude picks answers and descriptions for “${category}” and finds a picture for each on the internet.`
          )}
        </p>
        <div className="grid gap-2">
          <Label htmlFor="ai-note">What exactly are you looking for? (optional)</Label>
          <Textarea
            autoComplete="off"
            id="ai-note"
            rows={2}
            maxLength={MAX_INSTRUCTIONS}
            placeholder="For example: 90s films only, nothing animated"
            disabled={ai?.busy || aiLocked}
            value={aiNote}
            onChange={(event) => setAiNote(event.target.value)}
          />
        </div>
        {ai && (
          <Alert variant={ai.failed ? 'destructive' : 'default'} aria-live="polite">
            <AlertDescription>{ai.message}</AlertDescription>
          </Alert>
        )}
      </div>
      {imageError && (
        <Alert variant="destructive" aria-live="polite">
          <AlertDescription>{imageError}</AlertDescription>
        </Alert>
      )}
      {saveFailed && (
        <Alert variant="destructive">
          <AlertDescription>
            The pack could not be saved. The browser’s storage may be full.
          </AlertDescription>
        </Alert>
      )}

      {/* Carousel: every image as a thumbnail; the chosen one is edited below. */}
      <div className="grid gap-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-medium">
            {selected ? `Image ${selectedIndex + 1} of ${pack.rounds.length}` : 'No images yet'}
          </h2>
          {/* A pack cannot be played until every image has an answer. */}
          {unanswered.length > 0 && (
            <p className="mr-auto flex flex-wrap items-center gap-2 text-sm text-destructive">
              <span aria-live="polite">
                {unanswered.length === 1
                  ? '1 image has no answer'
                  : `${unanswered.length} images have no answer`}
              </span>
              <Button variant="outline" size="sm" type="button" onClick={showNextUnanswered}>
                Show next
              </Button>
            </p>
          )}
          <div className="flex gap-1">
            <Button
              variant="outline"
              size="icon-sm"
              type="button"
              aria-label="Previous image"
              disabled={selectedIndex <= 0}
              onClick={() => selectAt(selectedIndex - 1)}
            >
              <ChevronLeftIcon />
            </Button>
            <Button
              variant="outline"
              size="icon-sm"
              type="button"
              aria-label="Next image"
              disabled={selectedIndex >= lastIndex}
              onClick={() => selectAt(selectedIndex + 1)}
            >
              <ChevronRightIcon />
            </Button>
          </div>
        </div>
        <ol className="scrollbar-hidden flex snap-x scroll-px-3 gap-3 overflow-x-auto px-3 pt-2 pb-3">
          {pack.rounds.map((round, index) => {
            const current = round.id === selected?.id;
            const blank = round.answer.trim() === '';
            return (
              <li key={round.id} id={`thumb-${round.id}`} className="shrink-0 snap-start">
                <button
                  type="button"
                  className="group grid w-thumb content-start gap-1 rounded-lg text-left outline-none"
                  aria-current={current ? 'true' : undefined}
                  aria-invalid={blank || undefined}
                  aria-label={`Image ${index + 1}: ${blank ? 'no answer yet' : round.answer}`}
                  onClick={() => setSelectedId(round.id)}
                >
                  <BlobImage
                    className="size-thumb rounded-lg border object-cover ring-offset-2 ring-offset-background transition-shadow group-aria-invalid:border-destructive group-hover:ring-2 group-hover:ring-ring/50 group-focus-visible:ring-2 group-focus-visible:ring-ring group-aria-current:ring-2 group-aria-current:ring-primary"
                    blob={round.image}
                    alt=""
                  />
                  <span className="text-center text-xs wrap-break-word text-muted-foreground group-aria-current:text-foreground group-aria-invalid:text-destructive">
                    {blank ? 'No answer yet' : round.answer}
                  </span>
                </button>
              </li>
            );
          })}
          <li className="shrink-0 snap-start">
            <Button
              variant="outline"
              type="button"
              className="h-thumb w-thumb flex-col border-dashed"
              onClick={() => fileInput.current?.click()}
            >
              <PlusIcon />
              Add image
            </Button>
            <input ref={fileInput} type="file" accept="image/*" hidden onChange={onFileChosen} />
          </li>
          <li className="shrink-0 snap-start">
            <Button
              variant="outline"
              type="button"
              className="h-thumb w-thumb flex-col border-dashed whitespace-normal"
              onClick={() => setSearching(true)}
            >
              <GlobeIcon />
              From the internet
            </Button>
          </li>
        </ol>
      </div>

      {selected && (
        <Card>
          {/* Keyed by image, so the fields never carry over from the one edited before. */}
          <CardContent key={selected.id} className="grid gap-4">
            <BlobImage
              className="aspect-square w-full max-w-56 justify-self-center rounded-lg border object-cover"
              blob={selected.image}
              alt=""
            />
            <Button
              variant="outline"
              type="button"
              className="justify-self-center"
              onClick={() => adjustRound(selected)}
            >
              Adjust image
            </Button>
            {softImage === selected.image && (
              <p className="text-center text-sm text-muted-foreground">
                This picture is under {MIN_SIDE}×{MIN_SIDE} pixels and may look soft on a TV.
                Replace it with a bigger one if you can.
              </p>
            )}
            <div className="grid gap-2">
              <Label htmlFor={`${selected.id}-answer`}>Answer</Label>
              <Input
                autoComplete="off"
                id={`${selected.id}-answer`}
                value={selected.answer}
                required
                aria-invalid={selected.answer.trim() === ''}
                onChange={(event) => updateRound(selected.id, { answer: event.target.value })}
              />
            </div>
            <div className="grid gap-2">
              <Label htmlFor={`${selected.id}-description`}>Description</Label>
              <Textarea
                autoComplete="off"
                id={`${selected.id}-description`}
                rows={3}
                value={selected.description}
                onChange={(event) => updateRound(selected.id, { description: event.target.value })}
              />
            </div>
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="outline"
                type="button"
                disabled={selectedIndex === 0}
                onClick={() => moveRound(selectedIndex, -1)}
              >
                Move earlier
              </Button>
              <Button
                variant="outline"
                type="button"
                disabled={selectedIndex === lastIndex}
                onClick={() => moveRound(selectedIndex, 1)}
              >
                Move later
              </Button>
              <Button
                variant="destructive"
                type="button"
                onClick={() => removeRound(selectedIndex)}
              >
                Remove
              </Button>
            </div>
          </CardContent>
        </Card>
      )}

      {/* A second Save at the foot of a long pack */}
      {pack.rounds.length > 0 && saveBar}

      {searching && (
        <InternetImageDialog
          initialQuery={selected ? '' : category}
          onCancel={() => setSearching(false)}
          onPicked={(picture) => {
            setSearching(false);
            void cropNew(picture);
          }}
        />
      )}

      {cropping && (
        <Suspense fallback={null}>
          <CropDialog
            key={cropping.url}
            source={cropping.url}
            gridSize={gridSize}
            initialArea={cropping.initialArea}
            note={cropping.note}
            confirmLabel={cropping.roundId ? 'Apply' : 'Add image'}
            onCancel={closeCrop}
            onDone={onCropped}
          />
        </Suspense>
      )}
    </>
  );
}
