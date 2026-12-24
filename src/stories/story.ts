import type { Figure, Part } from '../figure/figure.ts';
import type { SourceId } from '../data/sources.ts';

// A slider with a plain sentence for what it shows.
export interface Scale {
  min: number;
  max: number;
  step: number;
  start: number;
  // The big number and the words after it.
  show(value: number): { big: string; small: string };
  ends: [string, string];
}

export interface Beat {
  // Body minutes since the story began.
  at: number;
  text: string;
  open: string[];
  paint: Part[];
  // Parts taken out, to show what lies behind them.
  lift?: Part[];
  // x, y of the point looked at, distance, turn in radians. Body units, 10 cm each.
  view: [number, number, number, number];
}

export interface Moment {
  phase: 'ask' | 'watch' | 'answer' | 'change' | 'keep' | 'list';
  // Body minutes since the story began, for the choice below.
  t: number;
  choice: number;
}

export interface Props {
  update(moment: Moment, now: number, dt: number): void;
  remove(): void;
}

export interface Story {
  id: string;
  title: string;
  paper: string;
  ink: string;
  question: string;
  guess: Scale;
  // Set when a value is a count out of 100 grains. The other stories compare values on a line.
  counted?: boolean;
  // Named cuts in the skin: x1, y1, x2, y2, radius.
  cuts: Record<string, [number, number, number, number, number]>;
  beats: Beat[];
  end: number;
  // The body minute the answer talks about, when that is not the end.
  answerAt?: number;
  clock(t: number): string;
  truth: number;
  answer(guess: number): { title: string; text: string };
  change: { button: string; ask: string; scale: Scale; names?: string[]; result(choice: number): { value: number; t: number; text: string } };
  keep: { title: string; text: string; sources: SourceId[] };
  props(figure: Figure): Props;
}
