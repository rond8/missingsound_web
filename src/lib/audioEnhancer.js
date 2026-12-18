// Shared Web Audio enhancer: EQ presets + bass/mid/treble + gentle compression.
// One AudioContext is shared; each <audio>/Audio element is attached once.
// If Web Audio is unavailable (or CORS blocks processing), playback falls
// back to the plain element — attach() never throws.

const STORE_KEY = 'ms_enhancer'

export const ENHANCER_PRESETS = {
  Normal: [0, 0, 0, 0, 0],
  'Bass Boost': [6, 4, 0, -1, 1],
  Bright: [-1, 0, 1, 4, 6],
  Vocal: [-2, 1, 5, 4, 1],
  Warm: [3, 2, 0, -2, -4],
  Punchy: [4, 2, 2, 3, 2]
}

// [freq, type, Q] for the 5 bands: bass, low-mid, mid, presence, treble
const BANDS = [
  [60, 'lowshelf', 0.7],
  [300, 'peaking', 1],
  [1000, 'peaking', 1],
  [4000, 'peaking', 1],
  [10000, 'highshelf', 0.7]
]

let ctx = null
const attached = new WeakMap() // audioEl -> { filters, compressor }

function loadState() {
  try {
    const raw = localStorage.getItem(STORE_KEY)
    if (raw) {
      const s = JSON.parse(raw)
      return {
        enabled: s.enabled !== false,
        preset: ENHANCER_PRESETS[s.preset] ? s.preset : 'Normal',
        bass: typeof s.bass === 'number' ? s.bass : 0,
        mid: typeof s.mid === 'number' ? s.mid : 0,
        treble: typeof s.treble === 'number' ? s.treble : 0
      }
    }
  } catch (e) { console.error(e) }
  return { enabled: true, preset: 'Normal', bass: 0, mid: 0, treble: 0 }
}

let state = loadState()

function saveState() {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(state))
  } catch (e) { console.error(e) }
}

function ensureCtx() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    return ctx
  }
  const AC = window.AudioContext || window.webkitAudioContext
  if (!AC) return null
  ctx = new AC()
  if (ctx.state === 'suspended') ctx.resume().catch(() => {})
  return ctx
}

// Gains for the 5 bands from preset + user bass/mid/treble offsets.
function currentGains() {
  const base = ENHANCER_PRESETS[state.preset] || ENHANCER_PRESETS.Normal
  return [
    base[0] + state.bass,
    base[1] + state.bass * 0.4,
    base[2] + state.mid,
    base[3] + state.mid * 0.3,
    base[4] + state.treble
  ]
}

function applyTo(entry) {
  const gains = state.enabled ? currentGains() : [0, 0, 0, 0, 0]
  entry.filters.forEach((f, i) => {
    f.gain.setTargetAtTime(gains[i], ctx.currentTime, 0.02)
  })
}

export function getEnhancerState() {
  return { ...state }
}

export function setEnhancerPreset(preset) {
  if (!ENHANCER_PRESETS[preset]) return { ...state }
  state = { ...state, preset }
  saveState()
  applyAll()
  return { ...state }
}

export function setEnhancerEnabled(enabled) {
  state = { ...state, enabled }
  saveState()
  applyAll()
  return { ...state }
}

export function setEnhancerTone({ bass, mid, treble }) {
  state = {
    ...state,
    ...(bass !== undefined ? { bass } : {}),
    ...(mid !== undefined ? { mid } : {}),
    ...(treble !== undefined ? { treble } : {})
  }
  saveState()
  applyAll()
  return { ...state }
}

function applyAll() {
  if (!ctx) return
  // WeakMap has no iterator — track entries in an array
  entries.forEach((entry) => applyTo(entry))
}

const entries = []

// Route an audio element through the enhancer chain. Safe to call
// repeatedly; attaches only once. Never throws.
export function attachEnhancer(audioEl) {
  try {
    if (!audioEl || attached.has(audioEl)) return true
    const context = ensureCtx()
    if (!context) return false
    // Required for cross-origin (Supabase storage) processing
    audioEl.crossOrigin = 'anonymous'
    const src = context.createMediaElementSource(audioEl)
    const filters = BANDS.map(([freq, type, q]) => {
      const f = context.createBiquadFilter()
      f.type = type
      f.frequency.value = freq
      f.Q.value = q
      f.gain.value = 0
      return f
    })
    const compressor = context.createDynamicsCompressor()
    compressor.threshold.value = -18
    compressor.knee.value = 24
    compressor.ratio.value = 3
    compressor.attack.value = 0.01
    compressor.release.value = 0.24

    src.connect(filters[0])
    for (let i = 0; i < filters.length - 1; i++) filters[i].connect(filters[i + 1])
    filters[filters.length - 1].connect(compressor)
    compressor.connect(context.destination)

    const entry = { filters, compressor }
    attached.set(audioEl, entry)
    entries.push(entry)
    applyTo(entry)
    return true
  } catch (e) {
    console.error('Audio enhancer attach failed, using plain playback', e)
    return false
  }
}
