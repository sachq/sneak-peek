import { PlusIcon, XIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { listPacks } from '../data/db';
import { imageCount, packProblem, UNTITLED_PACK } from '../data/packs';
import { defaultTeamName } from '../data/settings';
import { packsReplaced } from '../data/sync/signal';
import type { Pack } from '../data/types';
import { useSync } from '../hooks/useSync';
import { teamsOf } from '../game/reducer';
import { MAX_TEAMS, MIN_TEAMS, TEAM_IDS } from '../game/types';
import type { Settings } from '../game/types';

interface SetupScreenProps {
  settings: Settings;
  onChange: (patch: Partial<Settings>) => void;
  onStart: (pack: Pack) => void;
}

export function SetupScreen({ settings, onChange, onStart }: SetupScreenProps) {
  const [packs, setPacks] = useState<Pack[] | null>(null);
  const sync = useSync();
  // Signed in and still copying: an empty list may be about to fill.
  const arriving = sync.email !== null && sync.status === 'syncing';
  const [selectedId, setSelectedId] = useState<string | null>(null);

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

  if (!packs) return null;

  const playable = packs.filter((pack) => packProblem(pack) === null);
  const selected = playable.find((pack) => pack.id === selectedId) ?? playable[0] ?? null;

  const teams = teamsOf(settings);
  const nextTeam = TEAM_IDS[teams.length];

  // Teams are always the first few ids, so removing one moves the later names up a place.
  const removeTeam = (index: number) => {
    const names = teams.map((team) => settings.teamNames[team] ?? '').filter((_, i) => i !== index);
    const teamNames: Settings['teamNames'] = {};
    names.forEach((name, i) => {
      const team = TEAM_IDS[i];
      if (team) teamNames[team] = name;
    });
    onChange({ teamNames });
  };

  return (
    <>
      <h1 className="text-3xl font-semibold tracking-tight">New game</h1>
      {packs.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>{arriving ? 'Getting your packs' : 'No packs yet'}</CardTitle>
            <CardDescription aria-live="polite">
              {arriving
                ? 'Your packs are being copied from your account. They appear here as they arrive.'
                : 'A pack is a set of images to guess.'}
            </CardDescription>
          </CardHeader>
          {!arriving && (
            <CardContent>
              <Button asChild>
                <a href="/packs">Create a pack</a>
              </Button>
            </CardContent>
          )}
        </Card>
      ) : (
        <form
          className="flex flex-col gap-6"
          onSubmit={(event) => {
            event.preventDefault();
            if (selected) onStart(selected);
          }}
        >
          <Card>
            <CardHeader>
              <CardTitle id="pack-choice">Pack</CardTitle>
            </CardHeader>
            <CardContent>
              <RadioGroup
                aria-labelledby="pack-choice"
                value={selected?.id ?? ''}
                onValueChange={setSelectedId}
              >
                {packs.map((pack) => {
                  const problem = packProblem(pack);
                  return (
                    <Label
                      key={pack.id}
                      className="flex items-start gap-3 rounded-lg border p-3 font-normal has-data-[state=checked]:border-primary has-data-disabled:opacity-50"
                    >
                      <RadioGroupItem value={pack.id} disabled={problem !== null} />
                      <span className="grid gap-1">
                        <span className="font-medium">{pack.name || UNTITLED_PACK}</span>
                        <span className="text-muted-foreground">
                          {problem ?? imageCount(pack.rounds.length)}
                        </span>
                      </span>
                    </Label>
                  );
                })}
              </RadioGroup>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Teams</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              {teams.map((team, index) => (
                <div className="grid gap-2" key={team}>
                  <Label htmlFor={`team-${team}`}>{defaultTeamName(team)}</Label>
                  <div className="flex gap-2">
                    <Input
                      autoComplete="off"
                      id={`team-${team}`}
                      value={settings.teamNames[team] ?? ''}
                      placeholder={defaultTeamName(team)}
                      maxLength={24}
                      onChange={(event) =>
                        onChange({
                          teamNames: { ...settings.teamNames, [team]: event.target.value },
                        })
                      }
                    />
                    {teams.length > MIN_TEAMS && (
                      <Button
                        variant="ghost"
                        size="icon"
                        type="button"
                        aria-label={`Remove ${settings.teamNames[team]?.trim() || defaultTeamName(team)}`}
                        onClick={() => removeTeam(index)}
                      >
                        <XIcon />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
              <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                <Button
                  variant="outline"
                  type="button"
                  disabled={nextTeam === undefined}
                  onClick={() =>
                    nextTeam && onChange({ teamNames: { ...settings.teamNames, [nextTeam]: '' } })
                  }
                >
                  <PlusIcon />
                  Add team
                </Button>
                <span className="text-muted-foreground">
                  {teams.length} of up to {MAX_TEAMS} teams
                </span>
              </div>
            </CardContent>
          </Card>

          <Button className="self-start" size="lg" type="submit" disabled={!selected}>
            Start game
          </Button>
        </form>
      )}
    </>
  );
}
