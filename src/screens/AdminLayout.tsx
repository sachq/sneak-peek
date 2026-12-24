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
  // Opens in its own tab, so it can sit on the laptop while the game is on the TV.
  { section: 'answers', label: 'Answers', newTab: true },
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
            const current = link.section === section;
            return (
              <Button
                key={link.section}
                asChild
                size="sm"
                className="px-2 sm:px-2.5"
                variant={current ? 'secondary' : 'ghost'}
              >
                <a
                  href={`/${link.section}`}
                  aria-current={current ? 'page' : undefined}
                  target={link.newTab && !current ? '_blank' : undefined}
                  rel={link.newTab ? 'noreferrer' : undefined}
                >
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
              for it: the same state is on the Settings page. */}
          {sync.email && (
            <Button asChild variant="ghost" size="icon-sm" className="hidden sm:inline-flex">
              <a href="/settings" aria-label={syncLabel} title={syncLabel}>
                <SyncIcon
                  className={
                    sync.status === 'syncing'
                      ? 'animate-spin motion-reduce:animate-none'
                      : sync.status === 'error'
                        ? 'text-destructive'
                        : undefined
                  }
                />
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
      </header>
      <main className="mx-auto flex max-w-3xl flex-col gap-6 px-4 py-10">{children}</main>
    </div>
  );
}
