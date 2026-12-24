import { useState } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Switch } from '@/components/ui/switch';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { loadAiKey, saveAiKey } from '../data/aiKey';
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

export function SettingsScreen({ settings, onChange }: SettingsScreenProps) {
  const timerOn = settings.timerSeconds !== null;
  const [aiKey, setAiKey] = useState(loadAiKey);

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

      {/* Only in a build that was given a Supabase project. */}
      {syncConfigured && <AccountCard />}
    </>
  );
}
