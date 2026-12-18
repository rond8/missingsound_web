/* Synthesizes a 30s upbeat loop (WAV, 44.1k stereo) — no dependencies.
 * Usage: node make-track.cjs <out.wav> <bpm> <prog> [seed]
 * progs: promo (Am F C G), tools (Em C G D)
 */
const fs = require('fs');

const SR = 44100;
const DUR = 30;

const PROGS = {
  promo: {
    chords: [
      {pad: [57, 60, 64], bass: 45},
      {pad: [53, 57, 60], bass: 41},
      {pad: [60, 64, 67], bass: 48},
      {pad: [55, 59, 62], bass: 43},
    ],
    bright: 1.0,
  },
  tools: {
    chords: [
      {pad: [52, 55, 59], bass: 40},
      {pad: [48, 52, 55], bass: 48},
      {pad: [55, 59, 62], bass: 43},
      {pad: [50, 54, 57], bass: 50},
    ],
    bright: 0.8,
  },
  awards: {
    chords: [
      {pad: [60, 64, 67], bass: 48},
      {pad: [55, 59, 62], bass: 43},
      {pad: [57, 60, 64], bass: 45},
      {pad: [53, 57, 60], bass: 41},
    ],
    bright: 1.1,
  },
};

function midi(m) {
  return 440 * Math.pow(2, (m - 69) / 12);
}
// deterministic noise
let nseed = 123456789;
function noise() {
  nseed = (nseed * 1103515245 + 12345) & 0x7fffffff;
  return nseed / 0x3fffffff - 1;
}

function main() {
  const [out, bpmArg, progName, seedArg] = process.argv.slice(2);
  const bpm = parseFloat(bpmArg) || 116;
  const prog = PROGS[progName] || PROGS.promo;
  if (seedArg) nseed = parseInt(seedArg, 10) || nseed;

  const N = Math.floor(SR * DUR);
  const L = new Float64Array(N);
  const beat = 60 / bpm;
  const barLen = beat * 4;
  const totalBars = Math.ceil(DUR / barLen) + 1;

  function add(fn, t0, dur, gain) {
    const s0 = Math.max(0, Math.floor(t0 * SR));
    const s1 = Math.min(N, Math.floor((t0 + dur) * SR));
    for (let i = s0; i < s1; i++) {
      L[i] += fn((i - s0) / SR, dur) * gain;
    }
  }
  const exp = (t, d) => Math.exp(-t / d);

  // --- drums ---
  function kick(t) {
    const f = 45 + 110 * Math.exp(-t / 0.03);
    let ph = 0;
    // integrate approx: phase = 2*pi*(45*t + 110*0.03*(1-exp(-t/0.03)))
    ph = 2 * Math.PI * (45 * t + 110 * 0.03 * (1 - Math.exp(-t / 0.03)));
    return Math.sin(ph) * exp(t, 0.09);
  }
  function hat(t, open) {
    const n = noise();
    const hp = n - 0.96 * (hat._p || 0);
    hat._p = n;
    return hp * exp(t, open ? 0.1 : 0.03);
  }
  function snare(t) {
    return (noise() * 0.7 + Math.sin(2 * Math.PI * 190 * t) * 0.5) * exp(t, 0.09);
  }

  // --- pitched ---
  function saw(f, t) {
    let v = 0;
    for (let k = 1; k <= 6; k++) v += Math.sin(2 * Math.PI * f * k * t) / k;
    return v * 0.55;
  }
  function bassN(freq, t, dur) {
    const a = Math.min(1, t / 0.008);
    const r = Math.min(1, (dur - t) / 0.06);
    return saw(freq, t) * Math.min(a, r) * 0.8;
  }
  function padN(freqs, t, dur) {
    const a = Math.min(1, t / 0.4);
    const r = Math.min(1, (dur - t) / 0.5);
    let v = 0;
    for (const f of freqs) v += Math.sin(2 * Math.PI * f * t) + 0.3 * Math.sin(4 * Math.PI * f * t);
    return (v / freqs.length) * a * r;
  }
  function pluck(freq, t) {
    const f = 2 * Math.PI * freq * t;
    return (Math.sin(f) + 0.4 * Math.sin(3 * f) + 0.2 * Math.sin(5 * f)) * exp(t, 0.12);
  }

  const arpSteps = [0, 1, 2, 1, 0, 2, 1, 2]; // indexes into pad chord tones (+octave sparkle)

  for (let bar = 0; bar < totalBars; bar++) {
    const t0 = bar * barLen;
    if (t0 > DUR) break;
    const ch = prog.chords[bar % 4];
    const padF = ch.pad.map(midi);
    const bassF = midi(ch.bass);

    // pad whole bar
    add((t, d) => padN(padF, t, d), t0, barLen, 0.20);
    // kick four on floor
    for (let b = 0; b < 4; b++) add(kick, t0 + b * beat, 0.3, 0.95);
    // snare on 2 & 4
    add(snare, t0 + beat, 0.25, 0.5);
    add(snare, t0 + 3 * beat, 0.25, 0.5);
    // hats offbeat + 16th ticks
    for (let s = 0; s < 16; s++) {
      const tt = t0 + (s * beat) / 4;
      if (s % 2 === 0) add((t) => hat(t, false), tt, 0.08, 0.22);
      else add((t) => hat(t, s % 4 === 3), tt, 0.15, 0.16);
    }
    // bass eighths root
    for (let e = 0; e < 8; e++) add((t, d) => bassN(bassF, t, d), t0 + (e * beat) / 2, beat / 2, 0.5);
    // arp 16ths
    for (let s = 0; s < 16; s++) {
      const tone = ch.pad[arpSteps[s % arpSteps.length] % ch.pad.length];
      const oct = s % 8 === 6 ? 12 : 0;
      add((t) => pluck(midi(tone + oct), t), t0 + (s * beat) / 4, 0.25, 0.26 * prog.bright);
    }
  }

  // risers into each 5s scene change
  for (let k = 1; k < 6; k++) {
    const t0 = k * 5 - 0.6;
    let lp = 0;
    add(
      (t, d) => {
        const p = t / d;
        const alpha = 0.02 + 0.3 * p;
        lp += alpha * (noise() - lp);
        return lp * 3 * p;
      },
      t0,
      0.6,
      0.28
    );
    // downbeat accent tick
    add(kick, k * 5, 0.3, 0.7);
  }

  // fades + normalize
  let peak = 0;
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    let g = 1;
    if (t < 0.3) g = t / 0.3;
    if (t > DUR - 1.2) g = Math.max(0, (DUR - t) / 1.2);
    L[i] *= g;
    const a = Math.abs(L[i]);
    if (a > peak) peak = a;
  }
  const norm = peak > 0 ? 0.89 / peak : 1;

  // stereo with tiny Haas width on right
  const delaySamp = Math.floor(SR * 0.008);
  const data = Buffer.alloc(44 + N * 2 * 2);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + N * 4, 4);
  data.write('WAVE', 8);
  data.write('fmt ', 12);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(SR, 24);
  data.writeUInt32LE(SR * 4, 28);
  data.writeUInt16LE(4, 32);
  data.writeUInt16LE(16, 34);
  data.write('data', 36);
  data.writeUInt32LE(N * 4, 40);
  for (let i = 0; i < N; i++) {
    const sL = Math.max(-1, Math.min(1, Math.tanh(L[i] * norm)));
    const rSrc = i - delaySamp >= 0 ? L[i - delaySamp] : 0;
    const sR = Math.max(-1, Math.min(1, Math.tanh(rSrc * norm)));
    data.writeInt16LE(Math.round(sL * 32767), 44 + i * 4);
    data.writeInt16LE(Math.round(sR * 32767), 44 + i * 4 + 2);
  }
  fs.mkdirSync(require('path').dirname(out), {recursive: true});
  fs.writeFileSync(out, data);
  console.log('wrote', out, (data.length / 1048576).toFixed(1) + 'MB');
}

main();
