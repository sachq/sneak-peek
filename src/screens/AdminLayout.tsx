import {
  CloudAlertIcon,
  CloudIcon,
  CloudOffIcon,
  HelpCircleIcon,
  MoonIcon,
  RefreshCwIcon,
  SunIcon,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import logo from '../assets/logo.png';
import { useSync } from '../hooks/useSync';
import { useTheme } from '../hooks/useTheme';

const LINKS = [
  { section: '', label: 'Play' },
  { section: 'packs', label: 'Packs' },
  { section: 'settings', label: 'Settings' },
  { section: 'answers', label: 'Answers' },
];

export function AdminLayout({ section, children }: { section: string; children: ReactNode }) {
  const [theme, toggleTheme] = useTheme();
  const otherTheme = theme === 'dark' ? 'light' : 'dark';
  const sync = useSync();
  const syncLabel = {
    idle: 'Packs are synced',
    syncing: 'Syncing packs',
    offline: 'Offline: packs will sync later',
    error: 'Sync did not finish',
  }[sync.status];
  const SyncIcon = {
    idle: CloudIcon,
    syncing: RefreshCwIcon,
    offline: CloudOffIcon,
    error: CloudAlertIcon,
  }[sync.status];
  // One colour for each state: done, working, waiting for the internet, failed.
  const syncColour = {
    idle: 'text-status-ok',
    syncing: 'text-status-busy animate-spin motion-reduce:animate-none',
    offline: 'text-status-waiting',
    error: 'text-destructive',
  }[sync.status];
  const { progress } = sync;
  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-10 border-b bg-background">
        {/* Tighter on small screens, so every link fits on one row. */}
        <nav className="mx-auto flex h-14 max-w-3xl items-center gap-0.5 px-2 sm:gap-1 sm:px-4">
          <a className="mr-auto shrink-0" href="/">
            {/* Small screens have no room for the name, so they get the mark alone. */}
            <img
              className="size-7 sm:hidden"
              src={`${import.meta.env.BASE_URL}favicon.png`}
              alt="Sneak Peek"
              width={64}
              height={64}
            />
            <img
              className="hidden h-7 w-auto sm:block"
              src={logo}
              alt="Sneak Peek"
              width={912}
              height={160}
            />
          </a>
          {LINKS.map((link) => {
            // The public packs are a tab of the Packs page.
            const current = link.section === (section === 'gallery' ? 'packs' : section);
            return (
              <Button
                key={link.section}
                asChild
                size="sm"
                className="px-2 sm:px-2.5"
                variant={current ? 'secondary' : 'ghost'}
              >
                <a href={`/${link.section}`} aria-current={current ? 'page' : undefined}>
                  {link.label}
                </a>
              </Button>
            );
          })}
          <Button
            asChild
            size="icon-sm"
            variant={section === 'how-to-play' ? 'secondary' : 'ghost'}
          >
            <a
              href="/how-to-play"
              aria-label="How to play"
              title="How to play"
              aria-current={section === 'how-to-play' ? 'page' : undefined}
            >
              <HelpCircleIcon />
            </a>
          </Button>
          {/* Only while signed in; leads to the account card. Small screens have no room
              for it: there the line under the header says the same. */}
          {sync.email && (
            <Button asChild variant="ghost" size="icon-sm" className="hidden sm:inline-flex">
              <a href="/settings" aria-label={syncLabel} title={syncLabel}>
                <SyncIcon className={syncColour} />
              </a>
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon-sm"
            type="button"
            aria-label={`Switch to ${otherTheme} mode`}
            title={`Switch to ${otherTheme} mode`}
            onClick={toggleTheme}
          >
            {theme === 'dark' ? <SunIcon /> : <MoonIcon />}
          </Button>
        </nav>
        {/* A sync with packs to copy, such as the first one on a new device, says so on
            every page. */}
        {sync.email && sync.status === 'syncing' && progress && (
          <div role="status" className="border-t bg-muted">
            <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-2 text-sm">
              <RefreshCwIcon className="size-4 shrink-0 animate-spin text-status-busy motion-reduce:animate-none" />
              <span className="shrink-0">
                Syncing your packs: {Math.min(progress.done + 1, progress.total)} of{' '}
                {progress.total}
              </span>
              <div className="h-1 flex-1 overflow-hidden rounded-full bg-border">
                <div
                  className="h-full bg-status-busy transition-[width]"
                  style={{ width: `${(progress.done / progress.total) * 100}%` }}
                />
              </div>
            </div>
          </div>
        )}
        {/* Small screens have no sync icon, so trouble is spelled out here. */}
        {sync.email && (sync.status === 'offline' || sync.status === 'error') && (
          <a
            href="/settings"
            role="status"
            className="flex items-center justify-center gap-2 border-t bg-muted px-4 py-2 text-sm sm:hidden"
          >
            <SyncIcon className={`size-4 shrink-0 ${syncColour}`} />
            {syncLabel}
          </a>
        )}
      </header>
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-10">{children}</main>
    </div>
  );
}
