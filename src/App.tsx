import { useEffect, useState } from 'react';
import { getPack } from './data/db';
import { clearGame, loadGame } from './data/savedGame';
import { gameSettings, loadSettings, saveSettings } from './data/settings';
import { liveOf } from './data/sync/live';
import { publishLive } from './data/sync/liveRemote';
import { pauseSync } from './data/sync/run';
import { settingsReplaced } from './data/sync/signal';
import type { Pack } from './data/types';
import type { GameState, Settings } from './game/types';
import { useRoute } from './hooks/useRoute';
import { AdminLayout } from './screens/AdminLayout';
import { AnswersScreen } from './screens/AnswersScreen';
import { Game } from './screens/Game';
import { HowToPlayScreen } from './screens/HowToPlayScreen';
import { GalleryScreen } from './screens/GalleryScreen';
import { PackEditor } from './screens/PackEditor';
import { PackList } from './screens/PackList';
import { SettingsScreen } from './screens/SettingsScreen';
import { SetupScreen } from './screens/SetupScreen';

interface ActiveGame {
  pack: Pack;
  settings: Settings;
  savedState?: GameState;
}

export function App() {
  const route = useRoute();
  const [settings, setSettings] = useState(loadSettings);
  const [game, setGame] = useState<ActiveGame | null>(null);
  const [section = '', packId] = route.split('/');
  // The answers tab only watches the game. It must never pick the game up and play it too.
  const watching = section === 'answers';
  const [restoring, setRestoring] = useState(() => !watching && loadGame() !== null);

  // After a refresh, pick up the game that was in progress, if its pack still fits it.
  useEffect(() => {
    const saved = watching ? null : loadGame();
    if (!saved) return;
    let live = true;
    const finish = (pack?: Pack) => {
      if (!live) return;
      // The saved order must still point at images the pack has.
      if (pack && saved.order.every((index) => index < pack.rounds.length)) {
        setGame({ pack, settings: saved.settings, savedState: saved });
      } else {
        clearGame();
      }
      setRestoring(false);
    };
    getPack(saved.packId).then(finish, () => finish());
    return () => {
      live = false;
    };
  }, []);

  // Settings changed on another device arrive through sync.
  useEffect(() => settingsReplaced.on(() => setSettings(loadSettings())), []);

  // Pack sync waits while a game is on. The one thing a game sends is where it has got
  // to, so the Answers page on the host's other devices can follow it.
  const playing = game !== null && !watching;
  useEffect(() => {
    pauseSync(playing);
  }, [playing]);

  const updateSettings = (patch: Partial<Settings>) => {
    const next = { ...settings, ...patch };
    setSettings(next);
    saveSettings(next);
  };

  if (restoring) return null;
  if (game && !watching) {
    return (
      <Game
        {...game}
        // The play screen is taken down while this tab shows the Answers page. Keeping
        // the latest state here brings the game back where it was, not where it began.
        onStateChange={(state) => {
          setGame((current) => (current ? { ...current, savedState: state } : current));
          publishLive(liveOf(state, game.pack.updatedAt));
        }}
        onExit={() => {
          clearGame();
          publishLive(null);
          setGame(null);
        }}
      />
    );
  }

  let page;
  if (section === 'packs') {
    page = packId ? (
      <PackEditor key={packId} packId={packId} gridSize={settings.gridSize} />
    ) : (
      <PackList />
    );
  } else if (section === 'gallery') {
    page = <GalleryScreen />;
  } else if (section === 'answers') {
    page = <AnswersScreen />;
  } else if (section === 'how-to-play') {
    page = <HowToPlayScreen />;
  } else if (section === 'settings') {
    page = <SettingsScreen settings={settings} onChange={updateSettings} />;
  } else {
    page = (
      <SetupScreen
        settings={settings}
        onChange={updateSettings}
        onStart={(pack) => setGame({ pack, settings: gameSettings(settings) })}
      />
    );
  }

  return <AdminLayout section={section}>{page}</AdminLayout>;
}
