// Soft sounds made in code: a heartbeat, the breath and a pour. Silent until the player turns it on.
export function createSound() {
  let audio: AudioContext | null = null;
  let master: GainNode;
  let water: GainNode;
  let air: GainNode;
  let tone: BiquadFilterNode;
  let lastBeat = 0;

  function build() {
    audio = new AudioContext();
    master = audio.createGain();
    master.gain.value = 0;
    master.connect(audio.destination);
    const noise = audio.createBuffer(1, audio.sampleRate * 2, audio.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const hiss = (type: BiquadFilterType, hz: number, q: number) => {
      const source = audio!.createBufferSource();
      source.buffer = noise;
      source.loop = true;
      const filter = audio!.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = hz;
      filter.Q.value = q;
      const gain = audio!.createGain();
      gain.gain.value = 0;
      source.connect(filter).connect(gain).connect(master);
      source.start();
      return { filter, gain };
    };
    const pour = hiss('bandpass', 900, 3);
    water = pour.gain;
    tone = pour.filter;
    air = hiss('lowpass', 420, 0.4).gain;
  }

  function thump(at: number, hz: number, loud: number) {
    const o = audio!.createOscillator();
    const g = audio!.createGain();
    o.frequency.setValueAtTime(hz, at);
    o.frequency.exponentialRampToValueAtTime(hz * 0.55, at + 0.12);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(loud, at + 0.012);
    g.gain.exponentialRampToValueAtTime(0.001, at + 0.17);
    o.connect(g).connect(master);
    o.start(at);
    o.stop(at + 0.2);
  }

  return {
    // Returns whether sound is on now. Browsers allow it only after a click.
    toggle(): boolean {
      if (!audio) build();
      const on = master.gain.value < 0.01;
      void audio!.resume();
      master.gain.setTargetAtTime(on ? 0.5 : 0, audio!.currentTime, 0.08);
      return on;
    },
    // beat counts heartbeats, breath runs from 0 to 1 and back, fill is how full the stomach is.
    update(beat: number, breath: number, pouring: boolean, fill: number) {
      if (!audio || master.gain.value < 0.01) return;
      const t = audio.currentTime;
      if (Math.floor(beat) !== lastBeat) {
        lastBeat = Math.floor(beat);
        thump(t, 72, 0.55);
        thump(t + 0.16, 88, 0.32);
      }
      water.gain.setTargetAtTime(pouring ? 0.16 : 0, t, 0.06);
      // A vessel sounds higher as it fills up.
      tone.frequency.setTargetAtTime(650 + 1100 * fill + 160 * Math.sin(t * 31) * Math.sin(t * 13), t, 0.03);
      air.gain.setTargetAtTime(0.05 * breath, t, 0.1);
    },
  };
}
