import type { ChordQuality, ChordRoot } from './types'

// AirJam audio: real nylon-string guitar samples decoded into memory, mixed
// with a tiny Karplus-Strong synth that covers the first moments before the
// MP3s finish decoding (and any file that fails). Everything is local.

const NOTE_BASE = '/assets/notes'

/** Persisted output level: 1 = 100%, up to 150% for quiet devices. */
export const DEFAULT_VOLUME = 1
export const MAX_VOLUME = 1.5

/** Open-position nylon voicings, low string to high string. */
export const CHORD_VOICINGS: Record<string, string[]> = {
  C: ['C3', 'E3', 'G3', 'C4', 'E4'],
  Cm: ['C3', 'G3', 'C4', 'Eb4', 'G4'],
  D: ['D3', 'A3', 'D4', 'Gb4'],
  Dm: ['D3', 'A3', 'D4', 'F4'],
  E: ['E2', 'B2', 'E3', 'Ab3', 'B3', 'E4'],
  Em: ['E2', 'B2', 'E3', 'G3', 'B3', 'E4'],
  F: ['F2', 'C3', 'F3', 'A3', 'C4', 'F4'],
  Fm: ['F2', 'C3', 'F3', 'Ab3', 'C4', 'F4'],
  G: ['G2', 'B2', 'D3', 'G3', 'B3', 'G4'],
  Gm: ['G2', 'D3', 'G3', 'Bb3', 'D4', 'G4'],
  A: ['A2', 'E3', 'A3', 'Db4', 'E4'],
  Am: ['A2', 'E3', 'A3', 'C4', 'E4'],
  B: ['B2', 'Gb3', 'B3', 'Eb4', 'Gb4'],
  Bm: ['B2', 'Gb3', 'B3', 'D4', 'Gb4']
}

const PITCH_CLASS: Record<string, number> = {
  C: 0,
  'C#': 1,
  Db: 1,
  D: 2,
  'D#': 3,
  Eb: 3,
  E: 4,
  F: 5,
  'F#': 6,
  Gb: 6,
  G: 7,
  'G#': 8,
  Ab: 8,
  A: 9,
  'A#': 10,
  Bb: 10,
  B: 11
}

function noteToMidi(note: string): number | null {
  const match = /^([A-G](?:#|b)?)(-?\d+)$/.exec(note)
  if (!match) return null
  const pitch = PITCH_CLASS[match[1]]
  if (pitch === undefined) return null
  return 12 * (Number(match[2]) + 1) + pitch
}

/** C -> "C", C minor -> "Cm": key into CHORD_VOICINGS. */
export function chordKey(root: ChordRoot, quality: ChordQuality): string {
  return quality === 'minor' ? `${root}m` : root
}

let context: AudioContext | null = null
let master: GainNode | null = null
let limiter: DynamicsCompressorNode | null = null
let analyser: AnalyserNode | null = null
let streamDestination: MediaStreamAudioDestinationNode | null = null
let frequencyBytes: Uint8Array<ArrayBuffer> | null = null
const buffers = new Map<string, AudioBuffer>()
let loading: Promise<number> | null = null
let loadToken = 0
let disposed = false
let volume = DEFAULT_VOLUME

function ensureContext(): AudioContext | null {
  if (disposed) return null
  if (context && context.state !== 'closed') {
    if (context.state === 'suspended') context.resume().catch(() => {})
    return context
  }

  const Ctor =
    typeof window !== 'undefined'
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      : null
  if (!Ctor) return null

  context = new Ctor()
  master = context.createGain()
  master.gain.value = volume

  // Six nylon notes stacked 26 ms apart can clip; catch the peaks hard.
  limiter = context.createDynamicsCompressor()
  limiter.threshold.value = -8
  limiter.knee.value = 10
  limiter.ratio.value = 8
  limiter.attack.value = 0.002
  limiter.release.value = 0.2

  analyser = context.createAnalyser()
  analyser.fftSize = 1024
  analyser.smoothingTimeConstant = 0.82

  streamDestination = context.createMediaStreamDestination()

  master.connect(limiter)
  limiter.connect(analyser)
  analyser.connect(context.destination)
  analyser.connect(streamDestination)

  frequencyBytes = new Uint8Array(new ArrayBuffer(analyser.frequencyBinCount))
  return context
}

function applyVolume(): void {
  if (!context || !master || context.state === 'closed') return
  const now = context.currentTime
  master.gain.cancelScheduledValues(now)
  master.gain.setTargetAtTime(volume, now, 0.03)
}

function playSample(ctx: AudioContext, buffer: AudioBuffer, when: number, velocity: number) {
  if (!master) return
  const source = ctx.createBufferSource()
  source.buffer = buffer

  const gain = ctx.createGain()
  const level = 0.58 * velocity
  const end = when + buffer.duration
  gain.gain.setValueAtTime(0.0001, when)
  gain.gain.linearRampToValueAtTime(level, when + 0.006)
  gain.gain.setValueAtTime(level, Math.max(when + 0.007, end - 0.06))
  gain.gain.linearRampToValueAtTime(0.0001, end)

  source.connect(gain)
  gain.connect(master)
  source.start(when)
  source.stop(end + 0.02)
  source.onended = () => {
    try {
      source.disconnect()
      gain.disconnect()
    } catch {
      /* already torn down */
    }
  }
}

/**
 * Karplus-Strong plucked string used only as a fallback while the MP3 samples
 * are still loading (or if a file is missing).
 */
function pluckSynth(ctx: AudioContext, midi: number, when: number, velocity: number) {
  if (!master) return
  const frequency = 440 * Math.pow(2, (midi - 69) / 12)
  const period = 1 / frequency
  const samples = Math.max(2, Math.round(ctx.sampleRate * period))

  const burst = ctx.createBuffer(1, samples, ctx.sampleRate)
  const data = burst.getChannelData(0)
  let smoothedNoise = 0
  for (let i = 0; i < samples; i += 1) {
    const white = Math.random() * 2 - 1
    smoothedNoise = smoothedNoise * 0.55 + white * 0.45
    data[i] = smoothedNoise
  }

  const source = ctx.createBufferSource()
  source.buffer = burst

  const excite = ctx.createBiquadFilter()
  excite.type = 'lowpass'
  excite.frequency.value = Math.min(9000, Math.max(1200, frequency * 8))

  const delay = ctx.createDelay(0.05)
  delay.delayTime.value = period

  const damp = ctx.createBiquadFilter()
  damp.type = 'lowpass'
  damp.frequency.value = 5600

  const feedback = ctx.createGain()
  feedback.gain.value = 0.965

  source.connect(excite)
  excite.connect(delay)
  delay.connect(damp)
  damp.connect(feedback)
  feedback.connect(delay)

  const out = ctx.createGain()
  const level = 0.32 * velocity
  const start = Math.max(when, ctx.currentTime + 0.001)

  out.gain.setValueAtTime(0.0001, start)
  out.gain.linearRampToValueAtTime(level, start + 0.005)
  out.gain.exponentialRampToValueAtTime(0.0001, start + 1.55)
  damp.connect(out)
  out.connect(master)

  const body = ctx.createOscillator()
  body.type = 'sine'
  body.frequency.value = frequency
  const bodyGain = ctx.createGain()
  bodyGain.gain.setValueAtTime(0.0001, start)
  bodyGain.gain.linearRampToValueAtTime(level * 0.26, start + 0.009)
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.72)
  body.connect(bodyGain)
  bodyGain.connect(master)

  source.start(start)
  source.stop(start + 0.12)
  body.start(start)
  body.stop(start + 0.78)

  window.setTimeout(() => {
    try {
      source.disconnect()
      excite.disconnect()
      delay.disconnect()
      damp.disconnect()
      feedback.disconnect()
      out.disconnect()
      body.disconnect()
      bodyGain.disconnect()
    } catch {
      /* already torn down */
    }
  }, 1800)
}

export const airjamAudio = {
  /** 0 = silent, 1 = default, MAX_VOLUME = boost. Kept across sessions. */
  setVolume(value: number): number {
    const next = Number.isFinite(value)
      ? Math.min(MAX_VOLUME, Math.max(0, value))
      : DEFAULT_VOLUME
    volume = next
    applyVolume()
    return next
  },

  getVolume(): number {
    return volume
  },

  async resume(): Promise<boolean> {
    disposed = false
    const ctx = ensureContext()
    if (!ctx) return false
    try {
      await ctx.resume()
      return ctx.state === 'running'
    } catch {
      return false
    }
  },

  /**
   * Fetch and decode every note used by the 14 chord voicings. Safe to call
   * more than once; already-decoded notes are skipped.
   */
  preload(): Promise<number> {
    const ctx = ensureContext()
    if (!ctx) return Promise.resolve(0)
    if (loading) return loading

    const token = (loadToken += 1)
    const notes = Array.from(new Set(Object.values(CHORD_VOICINGS).flat()))
    loading = Promise.allSettled(
      notes.map(async (note) => {
        if (buffers.has(note)) return
        const response = await fetch(`${NOTE_BASE}/${encodeURIComponent(note)}.mp3`)
        if (!response.ok) throw new Error(`${note}: HTTP ${response.status}`)
        const bytes = await response.arrayBuffer()
        const buffer = await ctx.decodeAudioData(bytes)
        if (token === loadToken) buffers.set(note, buffer)
      })
    ).then((results) => {
      const failed = results.filter((result) => result.status === 'rejected')
      if (failed.length) {
        console.warn(
          `AirJam: ${failed.length} guitar samples missing, synth covers them.`,
          failed.slice(0, 3)
        )
      }
      return buffers.size
    })
    loading.finally(() => {
      loading = null
    })
    return loading
  },

  strum(root: ChordRoot, quality: ChordQuality, direction: 'down' | 'up'): void {
    const ctx = ensureContext()
    if (!ctx) return
    ctx.resume().catch(() => {})

    const voicing = CHORD_VOICINGS[chordKey(root, quality)]
    if (!voicing?.length) return

    const ordered = direction === 'down' ? voicing : [...voicing].reverse()
    const start = ctx.currentTime + 0.012
    const samplesReady = ordered.every((note) => buffers.has(note))

    ordered.forEach((note, index) => {
      const when = start + index * 0.026
      const velocity = index === 0 ? 1 : 0.9
      const buffer = buffers.get(note)
      if (samplesReady && buffer) {
        playSample(ctx, buffer, when, velocity)
        return
      }
      const midi = noteToMidi(note)
      if (midi !== null) pluckSynth(ctx, midi, when, velocity)
    })
  },

  frequencyData(): Uint8Array | null {
    if (!analyser || !frequencyBytes) return null
    analyser.getByteFrequencyData(frequencyBytes)
    return frequencyBytes
  },

  audioStream(): MediaStream | null {
    const ctx = ensureContext()
    if (!ctx || !streamDestination) return null
    return streamDestination.stream
  },

  dispose(): void {
    disposed = true
    loadToken += 1
    loading = null
    const ctx = context
    context = null
    master = null
    limiter = null
    analyser = null
    streamDestination = null
    frequencyBytes = null
    if (ctx && ctx.state !== 'closed') {
      ctx.close().catch(() => {})
    }
  }
}
