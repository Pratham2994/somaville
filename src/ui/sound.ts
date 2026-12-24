import { pulse } from '../world/rhythm.ts';

const KEY = 'somaville.sound';

export function createHeartbeat() {
  let on = localStorage.getItem(KEY) !== 'off';
  let audio: AudioContext | null = null;
  let last = 1;

  // Browsers keep audio silent until the first click or key press.
  const unlock = () => {
    audio ??= new AudioContext();
  };
  addEventListener('pointerup', unlock, { once: true });
  addEventListener('keydown', unlock, { once: true });

  function thump(ctx: AudioContext, loud: number) {
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.setValueAtTime(74, t);
    osc.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.12 * loud, t + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.2);
  }

  return {
    get on() {
      return on;
    },
    toggle() {
      on = !on;
      localStorage.setItem(KEY, on ? 'on' : 'off');
    },
    tick(playing: boolean) {
      const p = pulse();
      if (on && playing && audio?.state === 'running' && p > 0.4 && last <= 0.4) thump(audio, p);
      last = p;
    },
  };
}
