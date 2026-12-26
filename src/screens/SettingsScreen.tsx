import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { loadAiKey, saveAiKey } from '../data/aiKey';
import { PICTURE_SOURCES, type PictureSource } from '../data/internet';
import { loadSourceKey, saveSourceKey } from '../data/sourceKeys';
import { DEFAULT_TIMER_SECONDS, TIMER_OPTIONS } from '../data/settings';
import { syncConfigured } from '../data/sync/supabase';
import type { Settings } from '../game/types';
import { AccountCard } from './AccountCard';

interface SettingsScreenProps {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
}

const GRID_SIZES = [3, 5] as const;
const ROW = 'flex flex-wrap items-center justify-between gap-3';

/** The picture sources that need the host's own key */
const KEYED_SOURCES = PICTURE_SOURCES.filter(
  (source): source is PictureSource & { key: NonNullable<PictureSource['key']> } =>
    source.key !== undefined,
);

export function SettingsScreen({ settings, onChange }: SettingsScreenProps) {
  const timerOn = settings.timerSeconds !== null;
  const [aiKey, setAiKey] = useState(loadAiKey);
  const [sourceKeys, setSourceKeys] = useState<Record<string, string>>(() =>
    Object.fromEntries(KEYED_SOURCES.map((source) => [source.id, loadSourceKey(source.id)])),
  );

  return (
    <>
      <div className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">Settings</h1>
        <p className="text-sm text-muted-foreground">Changes apply from the next game you start.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Board</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className={ROW}>
            <Label id="grid-size">Grid size</Label>
            <ToggleGroup
              type="single"
              variant="outline"
              aria-labelledby="grid-size"
              value={String(settings.gridSize)}
              onValueChange={(value) => {
                const size = GRID_SIZES.find((option) => String(option) === value);
                // Pressing the chosen size again sends an empty value; keep the choice.
                if (size) onChange({ gridSize: size });
              }}
            >
              {GRID_SIZES.map((size) => (
                <ToggleGroupItem key={size} value={String(size)}>
                  {size}×{size}
                </ToggleGroupItem>
              ))}
            </ToggleGroup>
          </div>
          <div className={ROW}>
            <Label htmlFor="show-category">Show the pack’s category as a hint</Label>
            <Switch
              id="show-category"
              checked={settings.showCategory}
              onCheckedChange={(showCategory) => onChange({ showCategory })}
            />
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Timer</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <div className={ROW}>
            <Label htmlFor="timer-on">Time limit for each image</Label>
            <Switch
              id="timer-on"
              checked={timerOn}
              onCheckedChange={(on) =>
                onChange({ timerSeconds: on ? DEFAULT_TIMER_SECONDS : null })
              }
            />
          </div>
          <div className={ROW}>
            <Label htmlFor="timer-length">Time limit</Label>
            <NativeSelect
              id="timer-length"
              disabled={!timerOn}
              value={settings.timerSeconds ?? DEFAULT_TIMER_SECONDS}
              onChange={(event) => onChange({ timerSeconds: Number(event.target.value) })}
            >
              {TIMER_OPTIONS.map((option) => (
                <NativeSelectOption key={option.seconds} value={option.seconds}>
                  {option.label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Sound</CardTitle>
        </CardHeader>
        <CardContent className={ROW}>
          <Label htmlFor="sound">Play sounds</Label>
          <Switch
            id="sound"
            checked={settings.sound}
            onCheckedChange={(sound) => onChange({ sound })}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>AI pack generation</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-2">
          <Label htmlFor="ai-key">Anthropic API key</Label>
          <Input
            id="ai-key"
            type="password"
            autoComplete="off"
            spellCheck={false}
            value={aiKey}
            aria-describedby="ai-key-hint"
            onChange={(event) => {
              setAiKey(event.target.value);
              saveAiKey(event.target.value);
            }}
          />
          <p id="ai-key-hint" className="text-sm text-muted-foreground">
            Optional. With a key, the pack editor can fill a pack from its category. The key is kept
            in this browser only and sent only to Anthropic, which bills your account for each pack.
            Anyone who uses this browser can use it, so clear the field on a shared computer.
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Picture sources</CardTitle>
        </CardHeader>
        <CardContent className="grid gap-4">
          <p className="text-sm text-muted-foreground">
            Optional. Some places the pack editor can take pictures from need a key of your own.
            With one, that source can be searched in the pack editor and is tried first when a pack
            is filled with AI. A key is kept in this browser only and sent only to its source.
          </p>
          {KEYED_SOURCES.map((source) => (
            <div key={source.id} className="grid gap-2">
              <Label htmlFor={`source-key-${source.id}`}>{source.key.label}</Label>
              <Input
                id={`source-key-${source.id}`}
                type="password"
                autoComplete="off"
                spellCheck={false}
                value={sourceKeys[source.id] ?? ''}
                aria-describedby={`source-key-${source.id}-hint`}
                onChange={(event) => {
                  setSourceKeys({ ...sourceKeys, [source.id]: event.target.value });
                  saveSourceKey(source.id, event.target.value);
                }}
              />
              <p id={`source-key-${source.id}-hint`} className="text-sm text-muted-foreground">
                {source.key.hint}
              </p>
              {source.key.credit && (
                <p className="text-sm text-muted-foreground">{source.key.credit}</p>
              )}
            </div>
          ))}
        </CardContent>
      </Card>

      {/* Only in a build that was given a Supabase project. */}
      {syncConfigured && <AccountCard />}
    </>
  );
}
