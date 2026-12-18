// Shared pitch helpers (extracted from Tuner.jsx — same algorithm).
// Autocorrelation pitch detection + frequency-to-note conversion.

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export function freqToNote(freq) {
  const n = 12 * Math.log2(freq / 440) + 69
  const rounded = Math.round(n)
  const cents = Math.round((n - rounded) * 100)
  return { name: NOTE_NAMES[((rounded % 12) + 12) % 12], octave: Math.floor(rounded / 12) - 1, cents, freq }
}

// Returns Hz, or -1 when silent/unclear.
export function autoCorrelate(buf, sampleRate) {
  const SIZE = buf.length
  let rms = 0
  for (let i = 0; i < SIZE; i++) {
    const v = buf[i]
    rms += v * v
  }
  rms = Math.sqrt(rms / SIZE)
  if (rms < 0.01) return -1

  let r1 = 0
  let r2 = SIZE - 1
  const thres = 0.2
  for (let i = 0; i < SIZE / 2; i++) {
    if (Math.abs(buf[i]) < thres) { r1 = i; break }
  }
  for (let i = 1; i < SIZE / 2; i++) {
    if (Math.abs(buf[SIZE - i]) < thres) { r2 = SIZE - i; break }
  }
  const b = buf.slice(r1, r2)
  const N = b.length
  if (N < 32) return -1

  const c = new Array(N).fill(0)
  for (let i = 0; i < N; i++) {
    for (let j = 0; j < N - i; j++) c[i] += b[j] * b[j + i]
  }
  let d = 0
  while (d < N - 1 && c[d] > c[d + 1]) d++
  let maxVal = -1
  let maxPos = -1
  for (let i = d; i < N; i++) {
    if (c[i] > maxVal) { maxVal = c[i]; maxPos = i }
  }
  if (maxPos <= 0) return -1
  const x1 = c[maxPos - 1] || 0
  const x2 = c[maxPos]
  const x3 = c[maxPos + 1] || 0
  const a = (x1 + x3 - 2 * x2) / 2
  const b2 = (x3 - x1) / 2
  const shift = a !== 0 ? -b2 / (2 * a) : 0
  return sampleRate / (maxPos + shift)
}

export function rmsOf(buf) {
  let s = 0
  for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i]
  return Math.sqrt(s / buf.length)
}
