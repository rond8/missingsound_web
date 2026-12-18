// Virtual instruments engine (Web Audio): synth keys + drum pads + recorder.
// All sounds are synthesized locally — no audio files needed.

let ctx = null
let master = null
let masterAnalyser = null
let noiseBuf = null
let mediaDest = null
let recorder = null
let chunks = []
let volume = 0.8

// Channel buses: keys / drums / click — each with gain + pan + meter
const BUS_NAMES = ['keys', 'drums', 'click']
const buses = {} // name -> { gain, pan, analyser }
const busState = {
  keys: { vol: 0.9, pan: 0, mute: false, solo: false },
  drums: { vol: 0.9, pan: 0, mute: false, solo: false },
  click: { vol: 0.7, pan: 0, mute: false, solo: false }
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export const KEY_VOICES = ['Piano', 'Synth', 'Organ', 'Bass', 'Guitar', 'Violin']

// --- Guitars: chord shapes, types & strumming -------------------------------
// Standard tuning, low E → high E (MIDI). Fret -1 = muted string.
export const GUITAR_STRINGS = [40, 45, 50, 52, 59, 64]
export const GUITAR_STRING_NAMES = ['E', 'A', 'D', 'G', 'B', 'e']

export const GUITAR_CHORDS = {
  C: [-1, 3, 2, 0, 1, 0],
  Cm: [-1, 3, 5, 5, 4, 3],
  G: [3, 2, 0, 0, 0, 3],
  Am: [-1, 0, 2, 2, 1, 0],
  F: [1, 3, 3, 2, 1, 1],
  D: [-1, -1, 0, 2, 3, 2],
  Dm: [-1, -1, 0, 2, 3, 1],
  Em: [0, 2, 2, 0, 0, 0],
  E: [0, 2, 2, 1, 0, 0],
  A: [-1, 0, 2, 2, 2, 0],
  D7: [-1, -1, 0, 2, 1, 2],
  G7: [3, 2, 0, 0, 0, 1]
}

export const GUITAR_TYPES = {
  Acoustic: { lp: 5200, fb: 0.965, gain: 0.8, drive: 0 },
  Nylon: { lp: 2800, fb: 0.97, gain: 0.7, drive: 0 },
  Electric: { lp: 6500, fb: 0.955, gain: 0.6, drive: 0 },
  Distorted: { lp: 4200, fb: 0.96, gain: 0.62, drive: 0.35 },
  Bass: { lp: 1200, fb: 0.972, gain: 0.9, drive: 0 }
}

// Strum safety: six overlapping plucks must never clip the master.
const STRUM_HEADROOM = 0.55

// Shared Karplus-Strong pluck. dest defaults to the keys bus.
function pluckString(context, dest, freq, { lp = 5200, fb = 0.965, gain = 0.8, drive = 0, sustain = false } = {}) {
  const t = context.currentTime
  const period = 1 / freq
  const n = Math.max(2, Math.round(context.sampleRate * period))
  // Excitation: noise burst pre-softened through a lowpass so the pick
  // attack is a "thock", not a white-noise click.
  const burst = context.createBuffer(1, n, context.sampleRate)
  const bd = burst.getChannelData(0)
  for (let i = 0; i < n; i++) bd[i] = Math.random() * 2 - 1
  const src = context.createBufferSource()
  src.buffer = burst
  const excite = context.createBiquadFilter()
  excite.type = 'lowpass'
  excite.frequency.value = Math.min(8000, Math.max(900, freq * 6))
  const delay = context.createDelay(0.05)
  delay.delayTime.value = period
  const damp = context.createBiquadFilter()
  damp.type = 'lowpass'
  damp.frequency.value = lp
  const feedback = context.createGain()
  feedback.gain.value = fb
  src.connect(excite)
  excite.connect(delay)
  delay.connect(damp)
  damp.connect(feedback)
  feedback.connect(delay)
  let tail = damp
  if (drive > 0) {
    const shaper = context.createWaveShaper()
    shaper.oversample = '2x'
    const k = drive * 24
    const curve = new Float32Array(256)
    for (let i = 0; i < 256; i++) {
      const x = (i / 255) * 2 - 1
      curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x))
    }
    shaper.curve = curve
    // Tame the harsh top end distortion creates
    const tone = context.createBiquadFilter()
    tone.type = 'lowpass'
    tone.frequency.value = 3600
    damp.connect(shaper)
    shaper.connect(tone)
    tail = tone
  }
  const pick = context.createGain()
  const level = gain * STRUM_HEADROOM
  // Fast fade-in kills the onset click; the loop then rings naturally
  pick.gain.setValueAtTime(0.0001, t)
  pick.gain.linearRampToValueAtTime(level, t + 0.004)
  tail.connect(pick)
  pick.connect(dest)
  // A whisper of direct fundamental fattens the thin metallic edge
  const body = context.createOscillator()
  body.type = 'sine'
  body.frequency.value = freq
  const bodyGain = context.createGain()
  bodyGain.gain.setValueAtTime(0.0001, t)
  bodyGain.gain.linearRampToValueAtTime(level * 0.35, t + 0.006)
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, t + 0.5)
  body.connect(bodyGain)
  bodyGain.connect(dest)
  body.start(t)
  body.stop(t + 0.6)
  const dur = sustain ? 2.6 : 1.7
  src.start(t)
  src.stop(t + 0.1)
  setTimeout(() => {
    try {
      src.disconnect(); excite.disconnect(); delay.disconnect(); damp.disconnect()
      feedback.disconnect(); pick.disconnect(); body.disconnect(); bodyGain.disconnect()
      if (tail !== damp) tail.disconnect()
    } catch (e) { /* noop */ }
  }, (dur + 0.3) * 1000)
  return dur
}

// Pluck one guitar string by MIDI note + type. Goes through keys bus
// (mixer, FX and recordings all apply).
export function playGuitarString(midi, type = 'Acoustic', { sustain = false } = {}) {
  try {
    const context = ensureCtx()
    if (!context) return
    const params = GUITAR_TYPES[type] || GUITAR_TYPES.Acoustic
    pluckString(context, busInput('keys'), midiToFreq(midi), { ...params, sustain })
  } catch (e) {
    console.error('playGuitarString failed', e)
  }
}

// Strum a chord shape. frets: 6 fret numbers (low E → high E, -1 muted).
// Direction 'down' (default) or 'up'; stagger ms between strings.
export function playGuitarStrum(frets, { type = 'Acoustic', capo = 0, direction = 'down', stagger = 14, sustain = false } = {}) {
  try {
    const order = direction === 'down' ? [0, 1, 2, 3, 4, 5] : [5, 4, 3, 2, 1, 0]
    order.forEach((s, i) => {
      const fret = frets[s]
      if (fret === undefined || fret < 0) return
      setTimeout(() => {
        playGuitarString(GUITAR_STRINGS[s] + capo + fret, type, { sustain })
      }, i * stagger)
    })
  } catch (e) {
    console.error('playGuitarStrum failed', e)
  }
}

export const DRUM_PADS = [
  { id: 'kick', label: 'Kick', color: '#C1443C' },
  { id: 'snare', label: 'Snare', color: '#F2A93B' },
  { id: 'hihat', label: 'Hi-Hat', color: '#3F6B63' },
  { id: 'clap', label: 'Clap', color: '#8A5A44' },
  { id: 'tom', label: 'Tom', color: '#6B5CA5' },
  { id: 'crash', label: 'Crash', color: '#5CA595' }
]

export function midiToFreq(m) {
  return 440 * Math.pow(2, (m - 69) / 12)
}

export function midiName(m) {
  return `${NOTE_NAMES[((m % 12) + 12) % 12]}${Math.floor(m / 12) - 1}`
}

export function isBlackKey(m) {
  return [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12)
}

function ensureCtx() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    return ctx
  }
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  ctx = new AC()
  master = ctx.createGain()
  master.gain.value = volume
  masterAnalyser = ctx.createAnalyser()
  masterAnalyser.fftSize = 256
  // Limiter: strummed chords sum hot — glue them before the speakers
  const limiter = ctx.createDynamicsCompressor()
  limiter.threshold.value = -9
  limiter.knee.value = 12
  limiter.ratio.value = 14
  limiter.attack.value = 0.002
  limiter.release.value = 0.16
  master.connect(masterAnalyser)
  masterAnalyser.connect(limiter)
  limiter.connect(ctx.destination)

  BUS_NAMES.forEach((name) => {
    const gain = ctx.createGain()
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null
    const analyser = ctx.createAnalyser()
    analyser.fftSize = 256
    const st = busState[name]
    gain.gain.value = st.vol
    if (pan) pan.pan.value = st.pan
    if (pan) {
      gain.connect(pan)
      pan.connect(analyser)
    } else {
      gain.connect(analyser)
    }
    analyser.connect(master)
    buses[name] = { gain, pan, analyser }
  })
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})

  // Shared 2s white-noise buffer for drums (built once)
  if (!noiseBuf) {
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate)
    const data = noiseBuf.getChannelData(0)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }
  if (!fx.shaper) buildFxChain()
  return ctx
}

export function setStudioVolume(v) {
  volume = Math.min(1, Math.max(0, v))
  if (master && ctx) master.gain.setTargetAtTime(volume, ctx.currentTime, 0.02)
}

export function getBusState() {
  return JSON.parse(JSON.stringify(busState))
}

function applyBus(name) {
  if (!ctx || !buses[name]) return
  const st = busState[name]
  const anySolo = BUS_NAMES.some((n) => busState[n].solo)
  const audible = !st.mute && (!anySolo || st.solo)
  buses[name].gain.gain.setTargetAtTime(audible ? st.vol : 0, ctx.currentTime, 0.015)
  if (buses[name].pan) buses[name].pan.pan.setTargetAtTime(st.pan, ctx.currentTime, 0.015)
}

export function setBusVolume(name, v) {
  if (!busState[name]) return getBusState()
  busState[name].vol = Math.min(1.2, Math.max(0, v))
  applyBus(name)
  return getBusState()
}

export function setBusPan(name, v) {
  if (!busState[name]) return getBusState()
  busState[name].pan = Math.min(1, Math.max(-1, v))
  applyBus(name)
  return getBusState()
}

export function toggleBusMute(name) {
  if (!busState[name]) return getBusState()
  busState[name].mute = !busState[name].mute
  applyBus(name)
  return getBusState()
}

export function toggleBusSolo(name) {
  if (!busState[name]) return getBusState()
  busState[name].solo = !busState[name].solo
  BUS_NAMES.forEach(applyBus)
  return getBusState()
}

function busInput(name) {
  return buses[name] ? buses[name].gain : master
}

export function getStudioTime() {
  return ctx ? ctx.currentTime : 0
}

// --- Master FX chain: distortion insert + delay/reverb sends -------------
const fx = {
  shaper: null,
  dry: null,
  delay: null,
  delayGain: null,
  feedback: null,
  verb: null,
  wet: null,
  state: { reverb: 0, echo: 0, dirt: 0 }
}

export const FX_PRESETS = {
  Clean: { reverb: 0, echo: 0, dirt: 0 },
  Room: { reverb: 0.3, echo: 0, dirt: 0 },
  Echo: { reverb: 0.12, echo: 0.38, dirt: 0 },
  Crunch: { reverb: 0.08, echo: 0, dirt: 0.55 },
  Vocal: { reverb: 0.32, echo: 0.18, dirt: 0 },
  Wide: { reverb: 0.45, echo: 0.25, dirt: 0.1 }
}

function makeImpulse(context, seconds = 1.8, decay = 3) {
  const rate = context.sampleRate
  const len = Math.floor(rate * seconds)
  const buf = context.createBuffer(2, len, rate)
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c)
    for (let i = 0; i < len; i++) {
      d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay)
    }
  }
  return buf
}

function dirtCurve(amount) {
  const n = 256
  const curve = new Float32Array(n)
  const k = amount * 60
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1
    curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x))
  }
  return curve
}

function buildFxChain() {
  // Rewire: master -> shaper -> dry -> analyser -> dest
  //                      |-> delay -> delayGain -^  (feedback loop)
  //                      |-> verb  -> wetGain   -^
  try { master.disconnect() } catch (e) { /* first build */ }
  const shaper = ctx.createWaveShaper()
  shaper.oversample = '2x'
  const dry = ctx.createGain()
  const delay = ctx.createDelay(2)
  delay.delayTime.value = 0.34
  const delayGain = ctx.createGain()
  const feedback = ctx.createGain()
  const verb = ctx.createConvolver()
  verb.buffer = makeImpulse(ctx)
  const wet = ctx.createGain()

  master.connect(shaper)
  shaper.connect(dry)
  dry.connect(masterAnalyser)
  shaper.connect(delay)
  delay.connect(delayGain)
  delayGain.connect(masterAnalyser)
  delay.connect(feedback)
  feedback.connect(delay)
  shaper.connect(verb)
  verb.connect(wet)
  wet.connect(masterAnalyser)

  fx.shaper = shaper
  fx.dry = dry
  fx.delay = delay
  fx.delayGain = delayGain
  fx.feedback = feedback
  fx.verb = verb
  fx.wet = wet
  applyFx()
}

function applyFx() {
  if (!ctx || !fx.shaper) return
  const { reverb, echo, dirt } = fx.state
  fx.shaper.curve = dirtCurve(dirt)
  fx.dry.gain.setTargetAtTime(1, ctx.currentTime, 0.02)
  fx.delayGain.gain.setTargetAtTime(echo * 0.6, ctx.currentTime, 0.02)
  fx.feedback.gain.setTargetAtTime(Math.min(0.65, echo * 1.1), ctx.currentTime, 0.02)
  fx.wet.gain.setTargetAtTime(reverb * 0.7, ctx.currentTime, 0.02)
}

export function getFxState() {
  return { ...fx.state }
}

export function setFx(patch) {
  fx.state = { ...fx.state, ...patch }
  applyFx()
  return getFxState()
}

export function setFxPreset(name) {
  if (FX_PRESETS[name]) {
    fx.state = { ...FX_PRESETS[name] }
    applyFx()
  }
  return getFxState()
}

// Route an HTMLAudio element (e.g. take playback) into the studio master
// so overdubs capture it. Attaches only once. Never throws.
const mediaAttached = new WeakSet()
export function attachMediaToMaster(el) {
  try {
    if (!el || mediaAttached.has(el)) return true
    const context = ensureCtx()
    if (!context) return false
    el.crossOrigin = 'anonymous'
    const src = context.createMediaElementSource(el)
    src.connect(master)
    mediaAttached.add(el)
    return true
  } catch (e) {
    console.error('attachMediaToMaster failed', e)
    return false
  }
}

// Peak level 0..1 for meters. Pass 'master' for the main bus.
export function getBusLevel(name) {
  const analyser = name === 'master'
    ? masterAnalyser
    : buses[name]?.analyser
  if (!analyser) return 0
  const data = new Uint8Array(analyser.fftSize)
  analyser.getByteTimeDomainData(data)
  let peak = 0
  for (let i = 0; i < data.length; i++) {
    const v = Math.abs(data[i] - 128) / 128
    if (v > peak) peak = v
  }
  return Math.min(1, peak)
}

function env(gainNode, t, peak, decay) {
  gainNode.gain.setValueAtTime(0.0001, t)
  gainNode.gain.exponentialRampToValueAtTime(Math.max(0.001, peak), t + 0.008)
  gainNode.gain.exponentialRampToValueAtTime(0.0001, t + decay)
}

// --- Keys ---------------------------------------------------------------
export function playKey(midi, voice = 'Piano', sustain = false) {
  try {
    const context = ensureCtx()
    if (!context) return
    const t = context.currentTime
    const freq = midiToFreq(midi)
    const rel = sustain ? 2.4 : 1.2
    const out = context.createGain()
    out.connect(busInput('keys'))

    if (voice === 'Piano') {
      const o1 = context.createOscillator()
      o1.type = 'triangle'
      o1.frequency.value = freq
      const o2 = context.createOscillator()
      o2.type = 'sine'
      o2.frequency.value = freq * 2
      const g2 = context.createGain()
      g2.gain.value = 0.25
      const lp = context.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 3800
      o1.connect(out)
      o2.connect(g2)
      g2.connect(lp)
      lp.connect(out)
      env(out, t, 0.7, rel)
      o1.start(t)
      o2.start(t)
      o1.stop(t + rel + 0.1)
      o2.stop(t + rel + 0.1)
    } else if (voice === 'Synth') {
      const o = context.createOscillator()
      o.type = 'sawtooth'
      o.frequency.value = freq
      const lp = context.createBiquadFilter()
      lp.type = 'lowpass'
      lp.Q.value = 6
      lp.frequency.setValueAtTime(4200, t)
      lp.frequency.exponentialRampToValueAtTime(600, t + rel * 0.7)
      o.connect(lp)
      lp.connect(out)
      env(out, t, 0.55, rel)
      o.start(t)
      o.stop(t + rel + 0.1)
    } else if (voice === 'Organ') {
      ;[1, 2, 3].forEach((mult, i) => {
        const o = context.createOscillator()
        o.type = 'sine'
        o.frequency.value = freq * mult
        const g = context.createGain()
        g.gain.value = [0.5, 0.28, 0.14][i]
        o.connect(g)
        g.connect(out)
        o.start(t)
        o.stop(t + rel + 0.6)
      })
      // Organ holds then releases
      out.gain.setValueAtTime(0.0001, t)
      out.gain.exponentialRampToValueAtTime(0.6, t + 0.03)
      out.gain.setValueAtTime(0.6, t + Math.max(0.05, rel - 0.5))
      out.gain.exponentialRampToValueAtTime(0.0001, t + rel + 0.5)
    } else if (voice === 'Guitar') {
      // Plucked string via Karplus-Strong: noise burst into a tuned
      // feedback delay with damping.
      const period = 1 / freq
      const n = Math.max(2, Math.round(context.sampleRate * period))
      const burst = context.createBuffer(1, n, context.sampleRate)
      const bd = burst.getChannelData(0)
      for (let i = 0; i < n; i++) bd[i] = Math.random() * 2 - 1
      const src = context.createBufferSource()
      src.buffer = burst
      const delay = context.createDelay(0.05)
      delay.delayTime.value = period
      const damp = context.createBiquadFilter()
      damp.type = 'lowpass'
      damp.frequency.value = 4200
      const fb = context.createGain()
      fb.gain.value = 0.965
      const pick = context.createGain()
      pick.gain.value = 0.9
      src.connect(delay)
      delay.connect(damp)
      damp.connect(fb)
      fb.connect(delay)
      damp.connect(pick)
      pick.connect(out)
      // Gentle pick attack then natural decay
      out.gain.setValueAtTime(0.0001, t)
      out.gain.exponentialRampToValueAtTime(0.75, t + 0.005)
      out.gain.exponentialRampToValueAtTime(0.0001, t + (sustain ? 2.6 : 1.7))
      src.start(t)
      src.stop(t + 0.1)
      setTimeout(() => {
        try { src.disconnect(); delay.disconnect(); damp.disconnect(); fb.disconnect(); pick.disconnect() } catch (e) { /* noop */ }
      }, ((sustain ? 2.6 : 1.7) + 0.3) * 1000)
    } else if (voice === 'Violin') {
      // Bowed string: detuned saws + vibrato through a warm lowpass
      const dur = sustain ? 2.6 : 1.6
      const lp = context.createBiquadFilter()
      lp.type = 'lowpass'
      lp.frequency.value = 2900
      lp.connect(out)
      const lfo = context.createOscillator()
      lfo.type = 'sine'
      lfo.frequency.value = 5.5
      const lfoGain = context.createGain()
      lfoGain.gain.value = freq * 0.006
      lfo.connect(lfoGain)
      ;[-4, 3].forEach((cents) => {
        const o = context.createOscillator()
        o.type = 'sawtooth'
        o.frequency.value = freq
        o.detune.value = cents
        lfoGain.connect(o.frequency)
        const g = context.createGain()
        g.gain.value = 0.32
        o.connect(g)
        g.connect(lp)
        o.start(t)
        o.stop(t + dur + 0.2)
      })
      lfo.start(t)
      lfo.stop(t + dur + 0.2)
      out.gain.setValueAtTime(0.0001, t)
      out.gain.exponentialRampToValueAtTime(0.55, t + 0.09)
      out.gain.setValueAtTime(0.55, t + Math.max(0.1, dur - 0.35))
      out.gain.exponentialRampToValueAtTime(0.0001, t + dur)
    } else {
      // Bass — one octave down, round sub
      const o1 = context.createOscillator()
      o1.type = 'sine'
      o1.frequency.value = freq / 2
      const o2 = context.createOscillator()
      o2.type = 'triangle'
      o2.frequency.value = freq / 2
      const g2 = context.createGain()
      g2.gain.value = 0.4
      o1.connect(out)
      o2.connect(g2)
      g2.connect(out)
      env(out, t, 0.8, sustain ? 1.8 : 0.9)
      o1.start(t)
      o2.start(t)
      o1.stop(t + 2.2)
      o2.stop(t + 2.2)
    }
  } catch (e) {
    console.error('playKey failed', e)
  }
}

// --- Drums --------------------------------------------------------------
function noiseHit({ type = 'highpass', freq = 6000, q = 1, dur = 0.15, peak = 0.6, bus = 'drums', at = null }) {
  const t = at !== null ? at : ctx.currentTime
  const src = ctx.createBufferSource()
  src.buffer = noiseBuf
  const f = ctx.createBiquadFilter()
  f.type = type
  f.frequency.value = freq
  f.Q.value = q
  const g = ctx.createGain()
  src.connect(f)
  f.connect(g)
  g.connect(busInput(bus))
  env(g, t, peak, dur)
  src.start(t)
  src.stop(t + dur + 0.1)
}

function toneHit({ from = 150, to = 50, dur = 0.35, peak = 0.9, type = 'sine', bus = 'drums', at = null }) {
  const t = at !== null ? at : ctx.currentTime
  const o = ctx.createOscillator()
  o.type = type
  o.frequency.setValueAtTime(from, t)
  o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + dur * 0.7)
  const g = ctx.createGain()
  o.connect(g)
  g.connect(busInput(bus))
  env(g, t, peak, dur)
  o.start(t)
  o.stop(t + dur + 0.1)
}

export function playDrum(padId, at = null) {
  try {
    if (!ensureCtx()) return
    switch (padId) {
      case 'kick':
        toneHit({ from: 160, to: 48, dur: 0.4, peak: 1, at })
        break
      case 'snare':
        noiseHit({ type: 'bandpass', freq: 1800, q: 0.8, dur: 0.2, peak: 0.7, at })
        toneHit({ from: 190, to: 120, dur: 0.12, peak: 0.5, type: 'triangle', at })
        break
      case 'hihat':
        noiseHit({ type: 'highpass', freq: 7500, dur: 0.06, peak: 0.4, at })
        break
      case 'clap':
        noiseHit({ type: 'bandpass', freq: 1200, q: 1.5, dur: 0.25, peak: 0.6, at })
        break
      case 'tom':
        toneHit({ from: 130, to: 60, dur: 0.32, peak: 0.85, at })
        break
      case 'crash':
        noiseHit({ type: 'highpass', freq: 5000, dur: 1.2, peak: 0.5, at })
        break
      default:
        break
    }
  } catch (e) {
    console.error('playDrum failed', e)
  }
}

export function playClick(accent = false) {
  try {
    if (!ensureCtx()) return
    toneHit({ from: accent ? 1600 : 1100, to: accent ? 1200 : 900, dur: 0.07, peak: 0.5, type: 'square', bus: 'click' })
  } catch (e) {
    console.error('click failed', e)
  }
}

// --- Recorder (captures master bus) --------------------------------------
export function startStudioRecording() {
  const context = ensureCtx()
  if (!context) return { error: 'Audio not supported on this device' }
  try {
    if (!mediaDest) {
      mediaDest = context.createMediaStreamDestination()
      master.connect(mediaDest)
    }
    chunks = []
    const mime = window.MediaRecorder?.isTypeSupported('audio/webm')
      ? 'audio/webm'
      : ''
    recorder = mime ? new MediaRecorder(mediaDest.stream, { mimeType: mime }) : new MediaRecorder(mediaDest.stream)
    recorder.ondataavailable = (e) => {
      if (e.data?.size) chunks.push(e.data)
    }
    recorder.start()
    return { success: true }
  } catch (e) {
    console.error('record start failed', e)
    return { error: e.message }
  }
}

export function stopStudioRecording() {
  return new Promise((resolve) => {
    if (!recorder) return resolve({ error: 'Not recording' })
    recorder.onstop = () => {
      const type = recorder.mimeType || 'audio/webm'
      resolve({ success: true, blob: new Blob(chunks, { type }), mimeType: type })
      recorder = null
    }
    try {
      recorder.stop()
    } catch (e) {
      resolve({ error: e.message })
    }
  })
}

export function isStudioRecording() {
  return !!recorder && recorder.state === 'recording'
}
