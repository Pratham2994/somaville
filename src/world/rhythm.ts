let beatPhase = 0;
let breathPhase = 0;

// Called once per frame by the world (and the preview harness) so every organ shares one heartbeat and one breath.
export function tickRhythm(hr: number, rr: number, dt: number): void {
  beatPhase = (beatPhase + (dt * Math.min(hr, 200)) / 60) % 1;
  breathPhase = (breathPhase + (dt * Math.min(rr, 60)) / 60) % 1;
}

// 0..1 across one heartbeat: a sharp "lub" at 0, a smaller "dub" at 0.3, rest after. Peak value is 1.
export function pulse(): number {
  const lub = Math.exp(-((beatPhase - 0.04) ** 2) / 0.0016);
  const dub = 0.55 * Math.exp(-((beatPhase - 0.3) ** 2) / 0.0012);
  return Math.min(1, lub + dub);
}

export function beat(): number {
  return beatPhase;
}

// 0 fully out, 1 fully in, smooth.
export function breath(): number {
  return 0.5 - 0.5 * Math.cos(breathPhase * Math.PI * 2);
}
