import { useState } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { signInWithGoogle, signOut, syncNow } from '../data/sync/run';
import { useSync } from '../hooks/useSync';

const TIME = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Optional sign-in. Signed in, packs and settings are copied to the host's account and back. */
export function AccountCard() {
  const sync = useSync();
  const [leaving, setLeaving] = useState(false);
  const [googleFailure, setGoogleFailure] = useState<string | null>(null);

  const google = async () => {
    setLeaving(true);
    setGoogleFailure(null);
    const problem = await signInWithGoogle();
    // Without a problem the browser is already leaving for Google.
    if (problem) {
      setGoogleFailure(problem);
      setLeaving(false);
    }
  };

  let status = 'Not synced yet.';
  if (sync.status === 'syncing') {
    status = sync.progress
      ? `Syncing: pack ${Math.min(sync.progress.done + 1, sync.progress.total)} of ${sync.progress.total}…`
      : 'Syncing…';
  } else if (sync.status === 'offline')
    status = 'Offline. Sync will run when the internet is back.';
  else if (sync.lastSynced) status = `Last synced ${TIME.format(sync.lastSynced)}.`;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Account and sync</CardTitle>
      </CardHeader>
      {sync.email ? (
        <CardContent className="grid gap-3">
          <p>
            Signed in as <span className="font-medium">{sync.email}</span>
          </p>
          <p className="text-sm text-muted-foreground" aria-live="polite">
            {status}
          </p>
          {sync.status === 'error' && (
            <Alert variant="destructive">
              <AlertDescription>
                The last sync did not finish: {sync.problem}. Your packs are safe in this browser,
                and sync will try again after the next change.
              </AlertDescription>
            </Alert>
          )}
          <div className="flex flex-wrap gap-2">
            <Button type="button" disabled={sync.status === 'syncing'} onClick={syncNow}>
              Sync now
            </Button>
            <Button variant="outline" type="button" onClick={() => void signOut()}>
              Sign out
            </Button>
          </div>
          <p className="text-sm text-muted-foreground">
            Packs and settings are copied to your account and to every device you sign in on. The
            newest change wins. Signing out leaves the packs in this browser.
          </p>
        </CardContent>
      ) : (
        <CardContent className="grid gap-4">
          <div className="grid gap-2">
            <Button
              className="justify-self-start"
              type="button"
              disabled={leaving}
              onClick={() => void google()}
            >
              {leaving ? 'Opening Google…' : 'Continue with Google'}
            </Button>
            {googleFailure && (
              <Alert variant="destructive" aria-live="polite">
                <AlertDescription>Google sign-in could not start: {googleFailure}</AlertDescription>
              </Alert>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Optional. Sign in to keep your packs and settings on every device you use. Without an
            account everything stays in this browser, as before.
          </p>
        </CardContent>
      )}
    </Card>
  );
}
