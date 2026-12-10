import type { Weapon } from "@/types/game";

/**
 * Zero-file Web Audio synth. One shared AudioContext, unlocked on the first user gesture,
 * so every effect starts within a few milliseconds of the tap.
 */
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;

export function primeAudio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor({ latencyHint: "interactive" });
    master = ctx.createGain();
    master.gain.value = 0.6;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function tone(type: OscillatorType, from: number, to: number, dur: number, vol = 0.3, delay = 0) {
  const c = primeAudio();
  if (!c || !master) return;
  const t = c.currentTime + delay;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(from, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), t + dur);
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function burst(dur: number, filterFreq: number, vol = 0.3, filterType: BiquadFilterType = "lowpass", delay = 0) {
  const c = primeAudio();
  if (!c || !master || !noise) return;
  const t = c.currentTime + delay;
  const src = c.createBufferSource();
  src.buffer = noise;
  const f = c.createBiquadFilter();
  f.type = filterType;
  f.frequency.value = filterFreq;
  const g = c.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  src.connect(f).connect(g).connect(master);
  src.start(t, Math.random() * 0.5);
  src.stop(t + dur + 0.02);
}

export function playAttackSound(weapon: Weapon) {
  switch (weapon) {
    case "water":
      tone("sine", 900, 300, 0.12, 0.25);
      burst(0.08, 2500, 0.12, "bandpass");
      break;
    case "fire":
      burst(0.25, 900, 0.35);
      tone("sawtooth", 220, 80, 0.2, 0.12);
      break;
    case "ice":
      tone("triangle", 1800, 2400, 0.15, 0.2);
      tone("sine", 2600, 1900, 0.18, 0.12, 0.03);
      break;
    case "lightning":
      burst(0.18, 4000, 0.35, "highpass");
      tone("square", 120, 60, 0.15, 0.15);
      break;
  }
}

export function playCriticalSound() {
  tone("square", 660, 990, 0.08, 0.2);
  tone("square", 990, 1320, 0.1, 0.2, 0.07);
}

export function playImmuneSound() {
  tone("sine", 200, 120, 0.25, 0.3);
  burst(0.1, 300, 0.2);
}

export function playMinionPop() {
  tone("triangle", 500, 1200, 0.1, 0.25);
}

export function playUnlockSound() {
  [523, 659, 784, 1047].forEach((f, i) => tone("triangle", f, f, 0.18, 0.22, i * 0.08));
}

export function playRoarSound() {
  tone("sawtooth", 90, 40, 1.2, 0.35);
  tone("sawtooth", 135, 55, 1.1, 0.2, 0.05);
  burst(1.2, 400, 0.3);
}

export function playVictoryFanfare() {
  const notes = [523, 659, 784, 1047, 784, 1047, 1319];
  notes.forEach((f, i) => tone("square", f, f, 0.22, 0.18, i * 0.14));
  burst(1.5, 6000, 0.08, "highpass", 0.9);
}

export function playCountdownBeep(final = false) {
  tone("sine", final ? 1320 : 880, final ? 1320 : 880, final ? 0.5 : 0.12, 0.25);
}

/** Plays boss TTS audio (base64 mp3); falls back to the browser's speech synthesis. */
export async function playVoice(audioBase64: string | null | undefined, fallbackText: string) {
  const c = primeAudio();
  if (audioBase64 && c && master) {
    try {
      const bytes = Uint8Array.from(atob(audioBase64), (ch) => ch.charCodeAt(0));
      const buf = await c.decodeAudioData(bytes.buffer);
      const src = c.createBufferSource();
      src.buffer = buf;
      src.connect(master);
      src.start();
      return;
    } catch (err) {
      console.warn("[sound] TTS decode failed, using speechSynthesis", err);
    }
  }
  if (typeof window !== "undefined" && "speechSynthesis" in window && fallbackText) {
    const u = new SpeechSynthesisUtterance(fallbackText);
    u.pitch = 0.3;
    u.rate = 0.95;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(u);
  }
}
