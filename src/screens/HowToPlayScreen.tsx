import type { ReactNode } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Kbd } from '@/components/ui/kbd';

const KEYS = [
  { key: 'C', does: 'Correct guess' },
  { key: 'W', does: 'Wrong guess' },
  { key: 'R', does: 'Reveal the answer' },
  { key: 'P', does: 'Pause or resume the timer' },
  { key: 'T', does: 'Keep playing without the timer, once it has run out' },
  { key: 'N', does: 'Next picture' },
  { key: 'U', does: 'Undo the last move' },
];

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="text-muted-foreground">{children}</CardContent>
    </Card>
  );
}

const Steps = ({ children }: { children: ReactNode }) => (
  <ol className="grid list-decimal gap-2 pl-5">{children}</ol>
);
const Points = ({ children }: { children: ReactNode }) => (
  <ul className="grid list-disc gap-2 pl-5">{children}</ul>
);
const Strong = ({ children }: { children: ReactNode }) => (
  <span className="font-medium text-foreground">{children}</span>
);

/** The rules in short, for a host about to run a game. */
export function HowToPlayScreen() {
  return (
    <>
      <div className="grid gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">How to play</h1>
        <p className="text-sm text-muted-foreground">
          You need one laptop connected to a TV, a host, and two to six teams.
        </p>
      </div>

      <Section title="Before the game">
        <Steps>
          <li>
            Open{' '}
            <a className="underline underline-offset-4" href="/packs">
              Packs
            </a>{' '}
            and make a pack: add pictures, crop each to a square, and type its answer.
          </li>
          <li>
            Open{' '}
            <a className="underline underline-offset-4" href="/settings">
              Settings
            </a>{' '}
            and pick the board size and the timer.
          </li>
          <li>
            On{' '}
            <a className="underline underline-offset-4" href="/">
              Play
            </a>
            , choose the pack, name the teams, and start the game.
          </li>
          <li>
            Open Answers in a second tab, kept off the TV, to see what each picture is. Match the
            code under the board to a row on that page.
          </li>
        </Steps>
      </Section>

      <Section title="Each picture">
        <Steps>
          <li>A picture is hidden under numbered tiles. The team on turn calls out a number.</li>
          <li>The host clicks that tile to uncover it.</li>
          <li>The same team shouts one guess.</li>
          <li>
            The host marks it. <Strong>Correct:</Strong> the team scores and the whole picture is
            shown. <Strong>Wrong:</Strong> the turn passes to the next team, who pick another tile.
          </li>
          <li>Move on to the next picture. A different team starts each time.</li>
        </Steps>
      </Section>

      <Section title="Scoring">
        <Points>
          <li>
            A correct guess scores <Strong>one point for every tile still covered</Strong>. Guess
            early, score big.
          </li>
          <li>On a 5x5 board, a correct guess after the first tile scores 24; after ten, 15.</li>
          <li>Once every tile is uncovered, a correct guess is worth 1 point.</li>
          <li>If nobody gets it and the host reveals the answer, nobody scores.</li>
          <li>The team with the most points after the last picture wins.</li>
        </Points>
      </Section>

      <Section title="The timer">
        <Points>
          <li>One countdown runs for each picture, shared by all teams.</li>
          <li>When it reaches zero, the turn in progress finishes and the board locks.</li>
          <li>
            The host then reveals the answer for no points, or lets play carry on without a timer.
          </li>
        </Points>
      </Section>

      <Section title="Host keys">
        <ul className="grid gap-2">
          {KEYS.map(({ key, does }) => (
            <li key={key} className="flex items-center gap-3">
              <Kbd>{key}</Kbd>
              <span>{does}</span>
            </li>
          ))}
        </ul>
      </Section>
    </>
  );
}
