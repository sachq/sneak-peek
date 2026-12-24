import { useState, type FormEvent } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { sendSignInLink, signOut, syncNow } from '../data/sync/run';
import { useSync } from '../hooks/useSync';

const TIME = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Optional sign-in. Signed in, packs and settings are copied to the host's account and back. */
export function AccountCard() {
  const sync = useSync();
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  // The address a link was sent to, or why sending failed
  const [sent, setSent] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  const send = async (event: FormEvent) => {
    event.preventDefault();
    const address = email.trim();
    if (address === '') return;
    setSending(true);
    setSent(null);
    setFailure(null);
    const problem = await sendSignInLink(address);
    setSending(false);
    if (problem) setFailure(problem);
    else setSent(address);
  };

  let status = 'Not synced yet.';
  if (sync.status === 'syncing') status = 'Syncing…';
  else if (sync.status === 'offline') status = 'Offline. Sync will run when the internet is back.';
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
        <CardContent>
          <form className="grid gap-2" onSubmit={(event) => void send(event)}>
            <Label htmlFor="account-email">Email</Label>
            <div className="flex flex-wrap gap-2">
              <Input
                id="account-email"
                className="min-w-0 flex-1"
                type="email"
                autoComplete="off"
                required
                value={email}
                aria-describedby="account-hint"
                onChange={(event) => setEmail(event.target.value)}
              />
              <Button type="submit" disabled={sending}>
                {sending ? 'Sending…' : 'Send sign-in link'}
              </Button>
            </div>
            <p id="account-hint" className="text-sm text-muted-foreground">
              Optional. Sign in to keep your packs and settings on every device you use. Without an
              account everything stays in this browser, as before.
            </p>
            {sent && (
              <Alert aria-live="polite">
                <AlertDescription>
                  A sign-in link is on its way to {sent}. Open it in this browser.
                </AlertDescription>
              </Alert>
            )}
            {failure && (
              <Alert variant="destructive" aria-live="polite">
                <AlertDescription>The link could not be sent: {failure}</AlertDescription>
              </Alert>
            )}
          </form>
        </CardContent>
      )}
    </Card>
  );
}
