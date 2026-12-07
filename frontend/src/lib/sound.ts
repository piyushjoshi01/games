/** Tiny synthesized sound effects (no audio files). Players can turn them off; the choice is remembered. */
export type Sfx = 'click' | 'tick' | 'go' | 'step' | 'complete' | 'victory' | 'defeat';

const KEY = 'closer.sound';
let ctx: AudioContext | null = null;

export const soundEnabled = () => { try { return localStorage.getItem(KEY) !== 'off'; } catch { return true; } };
export const setSoundEnabled = (on: boolean) => { try { localStorage.setItem(KEY, on ? 'on' : 'off'); } catch { /* storage blocked */ } };

// [frequency Hz, start s, duration s]
const NOTES: Record<Sfx, { type: OscillatorType; gain: number; notes: [number, number, number][] }> = {
  click: { type: 'triangle', gain: 0.04, notes: [[520, 0, 0.05]] },
  tick: { type: 'square', gain: 0.04, notes: [[440, 0, 0.09]] },
  go: { type: 'square', gain: 0.05, notes: [[880, 0, 0.25]] },
  step: { type: 'triangle', gain: 0.08, notes: [[523, 0, 0.08], [784, 0.07, 0.12]] },
  complete: { type: 'triangle', gain: 0.08, notes: [[392, 0, 0.12], [392, 0.14, 0.2]] },
  victory: { type: 'sawtooth', gain: 0.055, notes: [[523, 0, 0.14], [659, 0.13, 0.14], [784, 0.26, 0.14], [1047, 0.39, 0.5], [784, 0.39, 0.5]] },
  defeat: { type: 'sine', gain: 0.09, notes: [[392, 0, 0.25], [311, 0.22, 0.25], [262, 0.44, 0.5]] },
};

export function play(name: Sfx) {
  if (typeof window === 'undefined' || !soundEnabled()) return;
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    const { type, gain, notes } = NOTES[name];
    for (const [freq, at, dur] of notes) {
      const osc = ctx.createOscillator();
      const vol = ctx.createGain();
      const t = ctx.currentTime + at;
      osc.type = type;
      osc.frequency.value = freq;
      vol.gain.setValueAtTime(gain, t);
      vol.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(vol).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + dur);
    }
  } catch { /* audio unavailable */ }
}
