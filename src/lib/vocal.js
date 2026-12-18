// ---------------------------------------------------------------------------
// Missing Sound — vocal lesson data + music theory helpers
// Shared by the range finder, practice canvas, lessons hub and AppContext.
// ---------------------------------------------------------------------------

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B']

export const VOCAL_CATEGORIES = [
  {
    id: 'warmups',
    name: 'Daily Warm-Ups',
    blurb: 'Loosen the voice, wake up the breath, and set a clean tone.',
    icon: '☀️',
    color: '#FF4D4D'
  },
  {
    id: 'pitch',
    name: 'Pitch Control',
    blurb: 'Train your ear-to-voice connection with intervals and agility.',
    icon: '🎯',
    color: '#FF7A7A'
  },
  {
    id: 'breath',
    name: 'Breath & Sustain',
    blurb: 'Build steady airflow and hold long notes without wobble.',
    icon: '🌬️',
    color: '#EF4444'
  },
  {
    id: 'range',
    name: 'Range Extension',
    blurb: 'Explore the edges of your voice safely with slides and leaps.',
    icon: '🚀',
    color: '#F43F5E'
  }
]

export const VOICE_TYPES = [
  { name: 'Bass', label: 'Bass', low: 40, high: 64, range: 'E2–E4', color: '#FF7A7A' },
  { name: 'Baritone', label: 'Baritone', low: 45, high: 69, range: 'A2–A4', color: '#DC2626' },
  { name: 'Tenor', label: 'Tenor', low: 48, high: 72, range: 'C3–C5', color: '#FB7185' },
  { name: 'Alto', label: 'Alto', low: 53, high: 77, range: 'F3–F5', color: '#E11D48' },
  { name: 'Mezzo-Soprano', label: 'Mezzo-Soprano', low: 57, high: 81, range: 'A3–A5', color: '#F43F5E' },
  { name: 'Soprano', label: 'Soprano', low: 60, high: 84, range: 'C4–C6', color: '#FF4D4D' }
]

export const DEFAULT_VOCAL_RANGE = {
  lowMidi: 48,
  highMidi: 72,
  voiceType: 'Unclassified',
  lowLabel: 'C3',
  highLabel: 'C5',
  source: 'default'
}

// ---------------------------------------------------------------------------
// Note / frequency helpers
// ---------------------------------------------------------------------------

export function midiToFreq(midi) {
  return 440 * Math.pow(2, (Number(midi) - 69) / 12)
}

export function freqToMidi(freq) {
  if (!Number.isFinite(freq) || freq <= 0) return null
  return 69 + 12 * Math.log2(freq / 440)
}

export function midiToParts(midi) {
  const rounded = Math.round(Number(midi))
  const name = NOTE_NAMES[((rounded % 12) + 12) % 12]
  const octave = Math.floor(rounded / 12) - 1
  return { midi: rounded, name, octave, label: `${name}${octave}` }
}

export function midiToLabel(midi) {
  return midiToParts(midi).label
}

export function freqToNote(freq) {
  const midiFloat = freqToMidi(freq)
  if (midiFloat == null) return null
  const midi = Math.round(midiFloat)
  const parts = midiToParts(midi)
  return {
    freq,
    midiFloat,
    midi,
    cents: (midiFloat - midi) * 100,
    ...parts
  }
}

export function centsFromTarget(freq, targetMidi) {
  const midiFloat = freqToMidi(freq)
  if (midiFloat == null) return null
  return (midiFloat - Number(targetMidi)) * 100
}

export function normalizeRange(range) {
  if (!range) return null
  const low = Number(range.lowMidi ?? range.low)
  const high = Number(range.highMidi ?? range.high)
  if (!Number.isFinite(low) || !Number.isFinite(high) || high <= low) return null
  return {
    ...range,
    lowMidi: Math.round(low),
    highMidi: Math.round(high),
    lowLabel: range.lowLabel || midiToLabel(low),
    highLabel: range.highLabel || midiToLabel(high)
  }
}

export function classifyVoiceType(lowMidi, highMidi) {
  const low = Number(lowMidi)
  const high = Number(highMidi)
  if (!Number.isFinite(low) || !Number.isFinite(high) || high <= low) {
    return { ...VOICE_TYPES[2], name: 'Unclassified', label: 'Unclassified', confidence: 0 }
  }
  const observedCenter = (low + high) / 2
  const observedSpan = high - low
  let best = VOICE_TYPES[2]
  let bestScore = Infinity

  for (const type of VOICE_TYPES) {
    const center = (type.low + type.high) / 2
    const centerDistance = Math.abs(observedCenter - center)
    const outside = Math.max(0, type.low - low) + Math.max(0, high - type.high)
    const spanPenalty = Math.max(0, observedSpan - (type.high - type.low)) * 0.5
    const score = centerDistance + outside * 1.6 + spanPenalty
    if (score < bestScore) {
      bestScore = score
      best = type
    }
  }

  return {
    ...best,
    confidence: Math.max(35, Math.min(99, Math.round(100 - bestScore * 3)))
  }
}

export function voiceTypeByName(name) {
  return VOICE_TYPES.find((v) => v.name === name) || VOICE_TYPES[2]
}

// ---------------------------------------------------------------------------
// Seeded lessons — the module is fully playable before any SQL is run.
// Sequences are semitone offsets from the lesson's base MIDI note. The app
// automatically transposes each lesson to fit the singer's saved range.
// ---------------------------------------------------------------------------

export const SEEDED_VOCAL_LESSONS = [
  {
    id: 'seed-five-tone-major-scale',
    slug: 'five-tone-major-scale',
    title: '5-Tone Major Scale',
    category: 'Daily Warm-Ups',
    description: 'A gentle 1-2-3-4-5-4-3-2-1 pattern to wake up clean onsets and steady pitch.',
    level: 'Beginner',
    bpm: 90,
    noteDuration: 0.5,
    baseMidi: 60,
    rounds: 2,
    sequence: [0, 2, 4, 5, 7, 5, 4, 2, 0],
    focus: 'Clean onsets',
    tips: 'Use a relaxed "ah". Keep the jaw loose and let each note start without a scoop.',
    accent: '#FF4D4D',
    sortOrder: 10
  },
  {
    id: 'seed-lip-trill-sirens',
    slug: 'lip-trill-sirens',
    title: 'Lip Trill Sirens',
    category: 'Daily Warm-Ups',
    description: 'Rolling lip trills through a five-note siren. Great for releasing jaw and tongue tension.',
    level: 'Beginner',
    bpm: 76,
    noteDuration: 0.65,
    baseMidi: 57,
    rounds: 2,
    sequence: [0, 4, 7, 12, 7, 4, 0],
    focus: 'Breath support',
    tips: 'Keep the trill bubbling gently. If it stalls, use a little more steady air — not more throat.',
    accent: '#FF7A7A',
    sortOrder: 20
  },
  {
    id: 'seed-descending-cool-down',
    slug: 'descending-cool-down',
    title: 'Descending Cool-Down',
    category: 'Daily Warm-Ups',
    description: 'A slow descending scale that settles the voice after a long practice or performance.',
    level: 'Beginner',
    bpm: 80,
    noteDuration: 0.55,
    baseMidi: 64,
    rounds: 2,
    sequence: [12, 11, 9, 7, 5, 4, 2, 0],
    focus: 'Smooth releases',
    tips: 'Let the air taper naturally. Do not press the last note — float it.',
    accent: '#EF4444',
    sortOrder: 30
  },
  {
    id: 'seed-interval-jumps',
    slug: 'interval-jumps-thirds-fifths',
    title: 'Interval Jumps: 3rds & 5ths',
    category: 'Pitch Control',
    description: 'Leap between thirds and fifths, then return home. Trains reliable pitch placement.',
    level: 'Intermediate',
    bpm: 84,
    noteDuration: 0.55,
    baseMidi: 60,
    rounds: 2,
    sequence: [0, 4, 0, 7, 0, 4, 7, 12, 7, 4, 0],
    focus: 'Interval accuracy',
    tips: 'Hear the interval in your head before you sing it. Aim for the centre of the target bar.',
    accent: '#FF7A7A',
    sortOrder: 40
  },
  {
    id: 'seed-agility-runs',
    slug: 'agility-runs',
    title: 'Agility & Runs',
    category: 'Pitch Control',
    description: 'A fast up-and-down run through the major scale. Builds independence between notes.',
    level: 'Advanced',
    bpm: 120,
    noteDuration: 0.3,
    baseMidi: 60,
    rounds: 2,
    sequence: [0, 2, 4, 5, 7, 9, 11, 12, 11, 9, 7, 5, 4, 2, 0],
    focus: 'Agility',
    tips: 'Start slow with the guide tones on. Speed only comes after every note is clean.',
    accent: '#E11D48',
    sortOrder: 50
  },
  {
    id: 'seed-sustained-note-stability',
    slug: 'sustained-note-stability',
    title: 'Sustained Note Stability',
    category: 'Breath & Sustain',
    description: 'Hold each note for over a second and keep the pitch dead centre without wobble.',
    level: 'Beginner',
    bpm: 60,
    noteDuration: 1.15,
    baseMidi: 60,
    rounds: 1,
    sequence: [0, 0, 7, 7, 5, 5, 4, 4],
    focus: 'Steady pitch',
    tips: 'Keep the ribcage open and imagine the note travelling on a smooth stream of air.',
    accent: '#EF4444',
    sortOrder: 60
  },
  {
    id: 'seed-breath-pulse-holds',
    slug: 'breath-pulse-holds',
    title: 'Breath Pulse Holds',
    category: 'Breath & Sustain',
    description: 'Three repeated notes per pitch, then move up. Teaches steady support without squeezing.',
    level: 'Intermediate',
    bpm: 66,
    noteDuration: 0.9,
    baseMidi: 57,
    rounds: 1,
    sequence: [0, 0, 0, 4, 4, 4, 7, 7, 7],
    focus: 'Breath control',
    tips: 'Keep the shoulders down. The belly moves, the throat stays free.',
    accent: '#DC2626',
    sortOrder: 70
  },
  {
    id: 'seed-octave-slide',
    slug: 'octave-slide',
    title: 'Octave Slide',
    category: 'Range Extension',
    description: 'Slide cleanly between the root and its octave, then land back home.',
    level: 'Intermediate',
    bpm: 72,
    noteDuration: 0.8,
    baseMidi: 60,
    rounds: 2,
    sequence: [0, 12, 0, 12, 0, 12],
    focus: 'Register transition',
    tips: 'Do not flip or shout the top note. Let the larynx stay relaxed as you slide.',
    accent: '#F43F5E',
    sortOrder: 80
  },
  {
    id: 'seed-wide-leap-builder',
    slug: 'wide-leap-builder',
    title: 'Wide Leap Builder',
    category: 'Range Extension',
    description: 'A bold leap up a fifth, then an octave, then higher. Expand carefully with guide tones.',
    level: 'Advanced',
    bpm: 70,
    noteDuration: 0.7,
    baseMidi: 57,
    rounds: 2,
    sequence: [0, 7, 12, 19, 12, 7, 0],
    focus: 'Range confidence',
    tips: 'Stop if anything pinches. Range grows through relaxation, not force.',
    accent: '#FF4D4D',
    sortOrder: 90
  }
]

export const LESSON_LEVELS = ['Beginner', 'Intermediate', 'Advanced']

export function categoryMeta(name) {
  return VOCAL_CATEGORIES.find((c) => c.name === name) || VOCAL_CATEGORIES[0]
}

export function transposeLesson(lesson, range) {
  const raw = Array.isArray(lesson?.sequence) ? lesson.sequence : []
  const offsets = raw.map(Number).filter((n) => Number.isFinite(n))
  const safeOffsets = offsets.length ? offsets : [0, 2, 4, 5, 7, 5, 4, 2, 0]
  const baseMidi = Number.isFinite(Number(lesson?.baseMidi)) ? Number(lesson.baseMidi) : 60
  const minOff = Math.min(...safeOffsets)
  const maxOff = Math.max(...safeOffsets)
  const normalized = normalizeRange(range)
  let root = baseMidi

  if (normalized) {
    const { lowMidi, highMidi } = normalized
    const span = maxOff - minOff
    const available = highMidi - lowMidi
    const candidates = []

    for (let candidate = baseMidi - 24; candidate <= baseMidi + 24; candidate++) {
      const lo = candidate + minOff
      const hi = candidate + maxOff
      if (lo >= lowMidi && hi <= highMidi) candidates.push(candidate)
    }

    if (candidates.length) {
      candidates.sort((a, b) => Math.abs(a - baseMidi) - Math.abs(b - baseMidi))
      root = candidates[0]
    } else if (span <= available) {
      root = Math.round(lowMidi + (available - span) / 2 - minOff)
    } else {
      // The exercise is wider than the saved range — centre it so the user
      // still sees a useful highway instead of an off-screen sequence.
      root = Math.round((lowMidi + highMidi) / 2 - (minOff + maxOff) / 2)
    }
  }

  const notes = safeOffsets.map((off) => Math.max(24, Math.min(96, root + off)))
  return { root, notes, offsets: safeOffsets, range: normalized }
}

export function buildTimeline(lesson, range) {
  const { notes } = transposeLesson(lesson, range)
  const noteDuration = Math.max(0.18, Number(lesson?.noteDuration) || 0.55)
  const rounds = Math.max(1, Math.min(6, Math.round(Number(lesson?.rounds) || 1)))
  const leadIn = 0.8
  const timeline = []

  for (let round = 0; round < rounds; round++) {
    notes.forEach((midi) => {
      const index = timeline.length
      const parts = midiToParts(midi)
      timeline.push({
        midi,
        index,
        round,
        start: leadIn + index * noteDuration,
        end: leadIn + (index + 1) * noteDuration,
        ...parts
      })
    })
  }

  return {
    timeline,
    noteDuration,
    leadIn,
    rounds,
    totalDuration: leadIn + timeline.length * noteDuration + 0.35
  }
}

export function lessonDurationSeconds(lesson) {
  const { totalDuration } = buildTimeline(lesson, null)
  return Math.round(totalDuration)
}

export function mapDbLesson(row) {
  if (!row) return null
  return {
    id: row.id,
    slug: row.slug,
    title: row.title,
    category: row.category,
    description: row.description || '',
    level: row.level || 'Beginner',
    bpm: Number(row.bpm) || 80,
    noteDuration: Number(row.note_duration) || 0.55,
    baseMidi: Number(row.base_midi) || 60,
    sequence: Array.isArray(row.sequence) ? row.sequence.map(Number) : [],
    rounds: Number(row.rounds) || 2,
    focus: row.focus || '',
    tips: row.tips || '',
    accent: row.accent || '#FF4D4D',
    sortOrder: Number(row.sort_order) || 100,
    isCustom: true
  }
}

export function mergeLessons(remoteLessons, seededLessons = SEEDED_VOCAL_LESSONS) {
  const bySlug = new Map(seededLessons.map((lesson) => [lesson.slug, lesson]))
  for (const remote of remoteLessons || []) {
    if (!remote?.slug) continue
    bySlug.set(remote.slug, { ...(bySlug.get(remote.slug) || {}), ...remote })
  }
  const categoryOrder = new Map(VOCAL_CATEGORIES.map((c, index) => [c.name, index]))
  return [...bySlug.values()].sort((a, b) => {
    const catA = categoryOrder.get(a.category) ?? 99
    const catB = categoryOrder.get(b.category) ?? 99
    if (catA !== catB) return catA - catB
    const sortA = Number(a.sortOrder) || 100
    const sortB = Number(b.sortOrder) || 100
    if (sortA !== sortB) return sortA - sortB
    return String(a.title).localeCompare(String(b.title))
  })
}

// ---------------------------------------------------------------------------
// Local persistence — keeps the feature working offline / before SQL is run.
// ---------------------------------------------------------------------------

const PROFILE_KEY = 'ms_vocal_profile'
const LOGS_KEY = 'ms_vocal_practice_logs'

function safeParse(value, fallback) {
  try {
    return value ? JSON.parse(value) : fallback
  } catch {
    return fallback
  }
}

export function readLocalVocalProfile() {
  if (typeof window === 'undefined') return null
  try {
    return safeParse(window.localStorage.getItem(PROFILE_KEY), null)
  } catch {
    return null
  }
}

export function writeLocalVocalProfile(data) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(data))
  } catch {
    /* storage may be unavailable in private mode */
  }
}

export function normalizeLog(log) {
  if (!log) return null
  const accuracy = Number(log.accuracy)
  const duration = Number(log.durationSeconds ?? log.duration_seconds)
  return {
    id: log.id || `local-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    lessonId: log.lessonId ?? log.lesson_id ?? null,
    lessonSlug: log.lessonSlug ?? log.lesson_slug ?? '',
    lessonTitle: log.lessonTitle ?? log.lesson_title ?? 'Vocal lesson',
    category: log.category || 'Daily Warm-Ups',
    accuracy: Number.isFinite(accuracy) ? Math.max(0, Math.min(100, Math.round(accuracy))) : 0,
    durationSeconds: Number.isFinite(duration) ? Math.max(0, Math.round(duration)) : 0,
    notesHit: Number(log.notesHit ?? log.notes_hit) || 0,
    notesTotal: Number(log.notesTotal ?? log.notes_total) || 0,
    createdAt: log.createdAt || log.created_at || new Date().toISOString(),
    local: Boolean(log.local)
  }
}

export function readLocalPracticeLogs() {
  if (typeof window === 'undefined') return []
  try {
    const raw = safeParse(window.localStorage.getItem(LOGS_KEY), [])
    return Array.isArray(raw) ? raw.map(normalizeLog).filter(Boolean) : []
  } catch {
    return []
  }
}

export function writeLocalPracticeLogs(logs) {
  if (typeof window === 'undefined') return
  try {
    window.localStorage.setItem(LOGS_KEY, JSON.stringify((logs || []).slice(0, 300)))
  } catch {
    /* ignore */
  }
}

export function appendLocalPracticeLog(log) {
  const normalized = normalizeLog({ ...log, local: true })
  const logs = [normalized, ...readLocalPracticeLogs()]
  writeLocalPracticeLogs(logs)
  return normalized
}

export function removeLocalPracticeLog(id) {
  if (!id) return
  writeLocalPracticeLogs(readLocalPracticeLogs().filter((log) => log.id !== id))
}

export function mergeVocalLogs(...groups) {
  const byId = new Map()
  const fingerprints = new Set()

  for (const group of groups) {
    for (const raw of group || []) {
      const log = normalizeLog(raw)
      if (!log) continue
      const fingerprint = `${log.lessonSlug}|${log.createdAt}|${log.accuracy}`
      if (byId.has(log.id) || fingerprints.has(fingerprint)) continue
      byId.set(log.id, log)
      fingerprints.add(fingerprint)
    }
  }

  return [...byId.values()].sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
}

// ---------------------------------------------------------------------------
// Streaks, stats and badges
// ---------------------------------------------------------------------------

export function localDateKey(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function computeCurrentStreak(daySet) {
  const set = daySet instanceof Set ? daySet : new Set(daySet || [])
  const cursor = new Date()
  if (!set.has(localDateKey(cursor))) {
    cursor.setDate(cursor.getDate() - 1)
    if (!set.has(localDateKey(cursor))) return 0
  }
  let streak = 0
  while (set.has(localDateKey(cursor))) {
    streak++
    cursor.setDate(cursor.getDate() - 1)
  }
  return streak
}

export function computeLongestStreak(daySet) {
  const days = [...(daySet instanceof Set ? daySet : new Set(daySet || []))].sort()
  let longest = 0
  let run = 0
  let previous = null
  for (const key of days) {
    const t = new Date(`${key}T12:00:00`).getTime()
    if (!Number.isFinite(t)) continue
    run = previous != null && Math.round((t - previous) / 86400000) === 1 ? run + 1 : 1
    longest = Math.max(longest, run)
    previous = t
  }
  return longest
}

export const VOCAL_BADGES = [
  {
    id: 'first-warmup',
    title: 'First Warm-Up',
    description: 'Complete your first vocal lesson.',
    icon: '🌅',
    color: '#FF4D4D',
    check: (stats) => stats.totalSessions >= 1
  },
  {
    id: 'pitch-perfect',
    title: 'Pitch Perfect 90%+',
    description: 'Finish a lesson with 90% accuracy or higher.',
    icon: '🎯',
    color: '#FF7A7A',
    check: (stats) => stats.bestAccuracy >= 90
  },
  {
    id: 'seven-day-streak',
    title: '7-Day Vocal Streak',
    description: 'Practice on seven days in a row.',
    icon: '🔥',
    color: '#F43F5E',
    check: (stats) => stats.longestStreak >= 7
  },
  {
    id: 'range-explorer',
    title: 'Range Explorer',
    description: 'Save your vocal range and voice type.',
    icon: '🧭',
    color: '#FB7185',
    check: (_stats, options) => Boolean(options?.hasRange)
  },
  {
    id: 'ten-sessions',
    title: 'Ten Sessions Strong',
    description: 'Complete 10 vocal lessons.',
    icon: '💪',
    color: '#EF4444',
    check: (stats) => stats.totalSessions >= 10
  },
  {
    id: 'golden-pipes',
    title: 'Golden Pipes',
    description: 'Score 97% or higher in a single lesson.',
    icon: '🏆',
    color: '#FF4D4D',
    check: (stats) => stats.bestAccuracy >= 97
  }
]

export function evaluateBadges(stats, options = {}) {
  return VOCAL_BADGES.filter((badge) => {
    try {
      return badge.check(stats, options)
    } catch {
      return false
    }
  }).map(({ check, ...badge }) => badge)
}

export function computeVocalStats(logs, options = {}) {
  const list = (logs || []).map(normalizeLog).filter(Boolean)
  const accuracies = list.map((log) => log.accuracy).filter(Number.isFinite)
  const totalSessions = list.length
  const bestAccuracy = accuracies.length ? Math.max(...accuracies) : 0
  const avgAccuracy = accuracies.length
    ? Math.round(accuracies.reduce((sum, value) => sum + value, 0) / accuracies.length)
    : 0
  const totalSeconds = list.reduce((sum, log) => sum + (log.durationSeconds || 0), 0)
  const daySet = new Set(list.map((log) => localDateKey(log.createdAt)).filter(Boolean))
  const currentStreak = computeCurrentStreak(daySet)
  const longestStreak = computeLongestStreak(daySet)

  const today = new Date()
  const last7 = []
  for (let offset = 6; offset >= 0; offset--) {
    const day = new Date(today)
    day.setDate(today.getDate() - offset)
    const key = localDateKey(day)
    const dayLogs = list.filter((log) => localDateKey(log.createdAt) === key)
    last7.push({
      key,
      label: day.toLocaleDateString(undefined, { weekday: 'short' }).slice(0, 2),
      practiced: dayLogs.length > 0,
      sessions: dayLogs.length,
      accuracy: dayLogs.length
        ? Math.round(dayLogs.reduce((sum, log) => sum + log.accuracy, 0) / dayLogs.length)
        : 0
    })
  }

  const categoryCounts = {}
  for (const log of list) {
    categoryCounts[log.category] = (categoryCounts[log.category] || 0) + 1
  }

  const stats = {
    totalSessions,
    bestAccuracy,
    avgAccuracy,
    totalSeconds,
    totalMinutes: Math.round((totalSeconds / 60) * 10) / 10,
    currentStreak,
    longestStreak,
    days: daySet,
    last7,
    categoryCounts,
    lastPracticed: list[0]?.createdAt || null
  }

  stats.badges = evaluateBadges(stats, options)
  return stats
}

export function bestScoreForLesson(logs, lesson) {
  if (!lesson) return null
  const scores = (logs || [])
    .map(normalizeLog)
    .filter(Boolean)
    .filter((log) => {
      if (lesson.slug && log.lessonSlug === lesson.slug) return true
      if (lesson.id && log.lessonId === lesson.id) return true
      return false
    })
    .map((log) => log.accuracy)
  return scores.length ? Math.max(...scores) : null
}

// ---------------------------------------------------------------------------
// Display helpers
// ---------------------------------------------------------------------------

export function gradeForAccuracy(accuracy) {
  const value = Math.max(0, Math.min(100, Math.round(Number(accuracy) || 0)))
  if (value >= 95) return { letter: 'S', label: 'Studio ready', color: '#FF4D4D' }
  if (value >= 90) return { letter: 'A', label: 'Pitch perfect', color: '#EF4444' }
  if (value >= 80) return { letter: 'B', label: 'Solid work', color: '#FF7A7A' }
  if (value >= 65) return { letter: 'C', label: 'Keep shaping it', color: '#FB923C' }
  return { letter: 'D', label: 'Take it slow', color: '#F43F5E' }
}

export function pitchTone(cents) {
  const value = Math.abs(Number(cents) || 0)
  if (value <= 15) return { color: '#FF4D4D', glow: 'rgba(255, 77, 77, 0.6)', label: 'In tune' }
  if (value <= 35) return { color: '#FB923C', glow: 'rgba(251, 146, 60, 0.55)', label: 'Slightly off' }
  return { color: '#F43F5E', glow: 'rgba(244, 63, 94, 0.55)', label: 'Out of tune' }
}

export function formatSeconds(seconds) {
  const value = Math.max(0, Math.round(Number(seconds) || 0))
  const mins = Math.floor(value / 60)
  const secs = value % 60
  return mins > 0 ? `${mins}:${String(secs).padStart(2, '0')}` : `${secs}s`
}

export function isUuid(value) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    String(value || '')
  )
}
