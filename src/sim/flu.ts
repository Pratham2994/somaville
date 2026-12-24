// Target-cell-limited model of influenza A with an eclipse phase (Baccam et al. 2006).
// beta, delta, p, c and T0 are the average values quoted from that fit. k (6 h eclipse) and the starting dose V0
// are game choices, set so symptoms start about 2 days after exposure (CDC).
export const FLU = {
  beta: 2.7e-5,
  delta: 4.0,
  p: 0.012,
  c: 3.0,
  k: 4.0,
  T0: 4e8,
  V0: 30,
};

export interface Flu {
  V: number;
  T: number;
  I1: number;
  I2: number;
  cytokine: number;
}

export function newFlu(): Flu {
  return { V: FLU.V0, T: FLU.T0, I1: 0, I2: 0, cytokine: 0 };
}

// Adaptive immunity starts to bite after about 4 days and is strong by day 8.
export function naturalImmunity(days: number): number {
  return 1 / (1 + Math.exp(-(days - 6) / 1.2));
}

export function stepFlu(f: Flu, dtMin: number, immunity: number): void {
  const dt = dtMin / 1440;
  const infect = FLU.beta * f.T * f.V;
  const kill = FLU.delta + 3 * immunity;
  f.T -= infect * dt;
  f.I1 += (infect - FLU.k * f.I1) * dt;
  f.I2 += (FLU.k * f.I1 - kill * f.I2) * dt;
  f.V += (FLU.p * f.I2 - (FLU.c + 15 * immunity) * f.V) * dt;
  if (f.V < 1e-6) f.V = 0;
  // Cytokines are the alarm signals that make you feel ill; they follow infected cells, not virus count.
  const load = f.I2 / FLU.T0;
  f.cytokine += (Math.min(1, 6 * load) - f.cytokine) * (1 - Math.exp(-dt / 0.35));
}

export function fluOver(f: Flu): boolean {
  return f.V === 0 && f.I1 < 1 && f.I2 < 1 && f.cytokine < 0.01;
}
