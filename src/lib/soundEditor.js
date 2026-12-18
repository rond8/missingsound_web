// Sound editor engine: decode → trim / speed / EQ → gain / fades / normalize → WAV.
// Pure Web Audio + PCM math. No dependencies.

import { ENHANCER_PRESETS } from './audioEnhancer.js'

const EQ_FREQS = [60, 300, 1000, 4000, 10000]
const EQ_TYPES = ['lowshelf', 'peaking', 'peaking', 'peaking', 'highshelf']

let decodeCtx = null
function getDecodeCtx() {
  if (decodeCtx) return decodeCtx
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  decodeCtx = new AC()
  return decodeCtx
}

export async function decodeAudioData(arrayBuffer) {
  const context = getDecodeCtx()
  if (!context) throw new Error('Audio not supported on this device')
  if (context.state === 'suspended') await context.resume().catch(() => {})
  // decodeAudioData detaches the buffer — copy first so callers can reuse
  const copy = arrayBuffer.slice(0)
  return await context.decodeAudioData(copy)
}

export async function fetchAndDecode(url) {
  const res = await fetch(url, { mode: 'cors' })
  if (!res.ok) throw new Error(`Fetch failed (${res.status})`)
  return await decodeAudioData(await res.arrayBuffer())
}

export function bufferDuration(buffer) {
  return buffer?.duration || 0
}

// Min/max peaks per bucket for waveform drawing
export function computePeaks(buffer, buckets = 400) {
  if (!buffer) return []
  const ch = buffer.getChannelData(0)
  const block = Math.max(1, Math.floor(ch.length / buckets))
  const peaks = []
  for (let i = 0; i < buckets; i++) {
    const start = i * block
    let min = 1
    let max = -1
    const end = Math.min(ch.length, start + block)
    for (let j = start; j < end; j += Math.max(1, Math.floor(block / 50))) {
      const v = ch[j]
      if (v < min) min = v
      if (v > max) max = v
    }
    peaks.push({ min, max })
  }
  return peaks
}

function applyEqChain(context, source, destination, preset) {
  const gains = ENHANCER_PRESETS[preset] || ENHANCER_PRESETS.Normal
  let node = source
  EQ_FREQS.forEach((freq, i) => {
    const f = context.createBiquadFilter()
    f.type = EQ_TYPES[i]
    f.frequency.value = freq
    f.Q.value = 1
    f.gain.value = gains[i]
    node.connect(f)
    node = f
  })
  node.connect(destination)
  return node
}

// edits: { trimStart, trimEnd (0..1 fractions), speed, eqPreset,
//          gain (0..2 multiplier), fadeIn, fadeOut (seconds), normalize (bool) }
// Auto noise removal: DC/rumble strip + adaptive stereo-linked noise gate.
// The floor is learned from the quietest frames, so one tap adapts to the
// take (hiss/hum between phrases). strength 0..1 raises the gate threshold.
function denoiseGains(rendered, sampleRate, strength) {
  const block = 512
  const len = rendered.length
  const nCh = rendered.numberOfChannels
  const nBlocks = Math.max(1, Math.ceil(len / block))
  const rms = new Float32Array(nBlocks)
  const ch0 = rendered.getChannelData(0)
  const ch1 = nCh > 1 ? rendered.getChannelData(1) : null
  for (let b = 0; b < nBlocks; b++) {
    const start = b * block
    const end = Math.min(len, start + block)
    let sum = 0
    for (let i = start; i < end; i++) {
      const v0 = Math.abs(ch0[i])
      const v1 = ch1 ? Math.abs(ch1[i]) : 0
      const v = v0 > v1 ? v0 : v1
      sum += v * v
    }
    rms[b] = Math.sqrt(sum / Math.max(1, end - start))
  }
  const sorted = Float32Array.from(rms).sort()
  const floor = sorted[Math.floor(nBlocks * 0.15)] || 0
  if (floor < 1e-6) return null // effectively silent — nothing to gate
  const thr = floor * (1.5 + strength * 2.5)
  const openTh = thr * 1.25
  const closeTh = thr * 0.8
  const kA = Math.exp(-1 / (0.005 * sampleRate)) // 5ms attack
  const kR = Math.exp(-1 / (0.15 * sampleRate)) // 150ms release
  const out = new Float32Array(len)
  let g = 1
  let open = true
  for (let i = 0; i < len; i++) {
    const r = rms[Math.min(nBlocks - 1, (i / block) | 0)]
    if (open && r < closeTh) open = false
    else if (!open && r > openTh) open = true
    const target = open ? 1 : 0.02
    const k = target > g ? kA : kR
    g = target + (g - target) * k
    out[i] = g
  }
  return out
}

function stripDc(data) {
  // One-pole high-pass (~20Hz): kills DC offset and mic rumble.
  let y = 0
  let prev = 0
  for (let i = 0; i < data.length; i++) {
    const x = data[i]
    y = x - prev + 0.995 * y
    prev = x
    data[i] = y
  }
}

export async function renderEdits(buffer, edits) {
  const sampleRate = buffer.sampleRate
  const channels = Math.min(2, buffer.numberOfChannels)
  const startSec = Math.max(0, Math.min(0.999, edits.trimStart)) * buffer.duration
  const endSec = Math.max(startSec + 0.05, Math.min(1, edits.trimEnd) * buffer.duration)
  const sliceDur = endSec - startSec
  const speed = Math.min(1.5, Math.max(0.5, edits.speed || 1))
  const outLen = Math.max(1, Math.ceil((sliceDur / speed) * sampleRate))

  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext
  if (!Offline) throw new Error('Offline rendering not supported on this device')
  const ctx = new Offline(channels, outLen, sampleRate)

  const src = ctx.createBufferSource()
  src.buffer = buffer
  src.playbackRate.value = speed
  applyEqChain(ctx, src, ctx.destination, edits.eqPreset || 'Normal')
  // Play only the trimmed slice (offset into source, in source-seconds)
  src.start(0, startSec, sliceDur)
  const rendered = await ctx.startRendering()

  // Post-process: denoise, gain, fades, normalize (performed on raw samples)
  let gate = null
  if (edits.denoise?.enabled) {
    for (let c = 0; c < rendered.numberOfChannels; c++) stripDc(rendered.getChannelData(c))
    gate = denoiseGains(rendered, sampleRate, edits.denoise.strength ?? 0.6)
  }
  let peak = 0
  if (edits.normalize) {
    for (let c = 0; c < rendered.numberOfChannels; c++) {
      const d = rendered.getChannelData(c)
      for (let i = 0; i < d.length; i++) {
        const a = Math.abs(d[i])
        if (a > peak) peak = a
      }
    }
  }
  const normMul = edits.normalize && peak > 0.001 ? 0.89 / peak : 1
  const gain = (edits.gain ?? 1) * normMul
  const fadeInN = Math.floor((edits.fadeIn || 0) * sampleRate)
  const fadeOutN = Math.floor((edits.fadeOut || 0) * sampleRate)
  const len = rendered.length

  for (let c = 0; c < rendered.numberOfChannels; c++) {
    const d = rendered.getChannelData(c)
    for (let i = 0; i < len; i++) {
      let mul = gain
      if (gate) mul *= gate[i]
      if (fadeInN > 0 && i < fadeInN) mul *= i / fadeInN
      if (fadeOutN > 0 && i >= len - fadeOutN) mul *= (len - 1 - i) / fadeOutN
      d[i] = Math.max(-1, Math.min(1, d[i] * mul))
    }
  }
  return rendered
}

export function bufferToWavBlob(buffer) {  const numCh = Math.min(2, buffer.numberOfChannels)
  const sampleRate = buffer.sampleRate
  const len = buffer.length
  const bytesPerSample = 2
  const blockAlign = numCh * bytesPerSample
  const dataSize = len * blockAlign
  const ab = new ArrayBuffer(44 + dataSize)
  const v = new DataView(ab)

  function writeStr(offset, str) {
    for (let i = 0; i < str.length; i++) v.setUint8(offset + i, str.charCodeAt(i))
  }
  writeStr(0, 'RIFF')
  v.setUint32(4, 36 + dataSize, true)
  writeStr(8, 'WAVE')
  writeStr(12, 'fmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, 1, true)
  v.setUint16(22, numCh, true)
  v.setUint32(24, sampleRate, true)
  v.setUint32(28, sampleRate * blockAlign, true)
  v.setUint16(32, blockAlign, true)
  v.setUint16(34, 16, true)
  writeStr(36, 'data')
  v.setUint32(40, dataSize, true)

  const channels = []
  for (let c = 0; c < numCh; c++) channels.push(buffer.getChannelData(c))
  let offset = 44
  for (let i = 0; i < len; i++) {
    for (let c = 0; c < numCh; c++) {
      const s = Math.max(-1, Math.min(1, channels[c][i]))
      v.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true)
      offset += 2
    }
  }
  return new Blob([ab], { type: 'audio/wav' })
}

export function formatTime(sec) {
  if (!isFinite(sec) || sec < 0) return '0:00'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${s.toString().padStart(2, '0')}`
}

// --- AutoPitch: snap vocals to a key/scale (hard-tune style) --------------
export const PITCH_KEYS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']
export const PITCH_SCALES = {
  Chromatic: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
  Major: [0, 2, 4, 5, 7, 9, 11],
  Minor: [0, 2, 3, 5, 7, 8, 10]
}

function detectPitchFrame(data, sampleRate) {
  let rms = 0
  for (let i = 0; i < data.length; i++) rms += data[i] * data[i]
  rms = Math.sqrt(rms / data.length)
  if (rms < 0.02) return 0
  const minLag = Math.floor(sampleRate / 1000)
  const maxLag = Math.floor(sampleRate / 50)
  let bestLag = -1
  let bestCorr = 0
  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0
    for (let i = 0; i + lag < data.length; i++) corr += data[i] * data[i + lag]
    if (corr > bestCorr) {
      bestCorr = corr
      bestLag = lag
    }
  }
  if (bestLag <= 0) return 0
  return sampleRate / bestLag
}

// Renders a pitch-corrected copy. onProgress(0..1) keeps UI alive.
// strength 0..1 blends toward full snap.
export async function correctPitch(buffer, { key = 0, scale = 'Chromatic', strength = 1 } = {}, onProgress) {
  const pcs = PITCH_SCALES[scale] || PITCH_SCALES.Chromatic
  const sr = buffer.sampleRate
  const channels = buffer.numberOfChannels
  const hop = 1024
  const win = 2048
  const fade = 128

  // Detect on channel 0, apply the same ratio to all channels
  const src = buffer.getChannelData(0)
  const out = []
  for (let c = 0; c < channels; c++) out.push(new Float32Array(buffer.length))

  const prevRatio = { v: 1 }
  for (let pos = 0; pos < src.length; pos += hop) {
    const frame = src.subarray(pos, Math.min(src.length, pos + win))
    const f0 = detectPitchFrame(frame, sr)
    let ratio = 1
    if (f0 > 40 && f0 < 1200) {
      const midiF = 69 + 12 * Math.log2(f0 / 440)
      const octave = Math.floor(midiF / 12)
      const pc = ((Math.round(midiF) % 12) + 12) % 12
      let best = pcs[0]
      let bestDist = 99
      pcs.forEach((p) => {
        const d = Math.min(Math.abs(p - pc), 12 - Math.abs(p - pc))
        if (d < bestDist) {
          bestDist = d
          best = p
        }
      })
      // Candidate in the requested key, nearest octave
      const targetMidi = octave * 12 + ((key + best) % 12)
      const targetF = 440 * Math.pow(2, (targetMidi - 69) / 12)
      ratio = Math.max(0.5, Math.min(2, targetF / f0))
      // Smooth to avoid warble
      ratio = prevRatio.v * 0.6 + ratio * 0.4
      prevRatio.v = ratio
    }
    const r = 1 + (ratio - 1) * strength
    const n = Math.min(hop, src.length - pos)
    for (let c = 0; c < channels; c++) {
      const ch = buffer.getChannelData(c)
      const dst = out[c]
      for (let i = 0; i < n; i++) {
        const srcIdx = pos + i * r
        const i0 = Math.floor(srcIdx)
        const frac = srcIdx - i0
        const a = ch[Math.min(ch.length - 1, Math.max(0, i0))]
        const b = ch[Math.min(ch.length - 1, Math.max(0, i0 + 1))]
        let v = a + (b - a) * frac
        // Crossfade the seam
        if (i < fade && pos > 0) {
          const t = i / fade
          v = dst[pos + i] * (1 - t) + v * t
        }
        dst[pos + i] = v
      }
    }
    if (onProgress && pos % (hop * 20) === 0) {
      onProgress(pos / src.length)
      await new Promise((r) => setTimeout(r, 0))
    }
  }

  const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext
  const outCtx = new Offline(channels, buffer.length, sr)
  const outBuf = outCtx.createBuffer(channels, buffer.length, sr)
  for (let c = 0; c < channels; c++) outBuf.getChannelData(c).set(out[c])
  if (onProgress) onProgress(1)
  return outBuf
}
