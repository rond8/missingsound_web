import type { NormalizedLandmark } from '@mediapipe/tasks-vision'
import type {
  ChordQuality,
  ChordRoot,
  FaceReading,
  HandReading,
  Point
} from './types'

export const CHORD_ROOTS: ChordRoot[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B']

/** Order of the frames inside chord-frames(-sheet).png. */
export const CHORD_SHEET_ORDER = ['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Am'] as const

/** Comfortable guitar-register root notes (C3 .. B3). */
export const ROOT_MIDI: Record<ChordRoot, number> = {
  C: 48,
  D: 50,
  E: 52,
  F: 53,
  G: 55,
  A: 57,
  B: 59
}

export const MAJOR_THIRD = 4
export const MINOR_THIRD = 3
export const PERFECT_FIFTH = 7

/** Thumb, index, middle, ring, pinky — 1 extended, 0 folded. */
export type FingerStates = [number, number, number, number, number]

export interface ChordGuideEntry {
  chord: ChordRoot
  fingers: FingerStates
  hint: string
  altFingers?: FingerStates
}

/** Deterministic hand signs, in C D E F G A B order. */
export const CHORD_GUIDE: ChordGuideEntry[] = [
  { chord: 'C', fingers: [0, 0, 0, 0, 0], hint: 'Fist' },
  { chord: 'D', fingers: [0, 1, 0, 0, 0], hint: 'Index up' },
  { chord: 'E', fingers: [0, 1, 1, 0, 0], hint: 'Index + middle' },
  { chord: 'F', fingers: [0, 1, 1, 1, 0], hint: 'Three fingers' },
  { chord: 'G', fingers: [0, 1, 1, 1, 1], hint: 'Four fingers, thumb tucked' },
  { chord: 'A', fingers: [1, 1, 1, 1, 1], hint: 'Open palm' },
  {
    chord: 'B',
    fingers: [0, 1, 0, 0, 1],
    hint: 'Horns or shaka',
    altFingers: [1, 0, 0, 0, 1]
  }
]

/**
 * Read a hand's five fingers from MediaPipe's 21 landmarks.
 * `handedness` is accepted for callers that have the MediaPipe label and
 * for future tuning; the rules below are orientation-agnostic.
 */
export function getFingerStates(landmarks: Point[], handedness?: string | null): FingerStates {
  void handedness
  const point = (index: number) => landmarks[index] || { x: 0, y: 0, z: 0 }
  const extended = (tip: number, pip: number) => (point(tip).y < point(pip).y - 0.02 ? 1 : 0)

  const thumbExtended =
    Math.abs(point(4).x - point(5).x) > Math.abs(point(3).x - point(5).x) + 0.02 ? 1 : 0

  return [
    thumbExtended,
    extended(8, 6),
    extended(12, 10),
    extended(16, 14),
    extended(20, 18)
  ]
}

/**
 * Exponential smoothing for the tracked pick-hand height. MediaPipe jitter of
 * ~0.04 per frame would otherwise pass the strum threshold on its own.
 */
export function smoothTipY(previous: number | null, tipY: number, alpha = 0.55): number {
  if (previous === null) return tipY
  return previous + (tipY - previous) * alpha
}

export interface StrumSample {
  /** Normalized y of the index fingertip (landmark 8). */
  y: number
  /** Timestamp in milliseconds. */
  t: number
}

/**
 * Vertical travel of the strum hand that counts as a strum at `now`, or 0 when
 * the motion is too small. The last sample must already be the current frame.
 * A fast flick is caught frame-to-frame; a slower musical strum is caught
 * against a sample ~70-220 ms old, so 24-60 fps cameras behave the same.
 * Implausibly large jumps (a different hand being tracked) are rejected.
 */
export function strumTravel(samples: StrumSample[], tipY: number, now: number): number {
  // Ignore the first few frames of a freshly detected pose: the jump from a
  // previously untracked hand is not a strum.
  const historyMs = samples.length > 0 ? now - samples[0].t : 0
  const previous = samples[samples.length - 2]
  if (previous && historyMs >= 60) {
    const step = tipY - previous.y
    if (Math.abs(step) > 0.032 && Math.abs(step) < 0.24) return step
  }

  const anchorIndex = samples.findIndex((sample) => {
    const age = now - sample.t
    return age >= 70 && age <= 220
  })
  if (anchorIndex >= 0) {
    const travel = tipY - samples[anchorIndex].y
    // A real strum moves one way across the window; hand jitter oscillates.
    let consistent = true
    for (let i = anchorIndex + 1; i < samples.length; i += 1) {
      const step = samples[i].y - samples[i - 1].y
      if (Math.abs(step) > 0.008 && Math.sign(step) !== Math.sign(travel)) {
        consistent = false
        break
      }
    }
    if (consistent && Math.abs(travel) > 0.032 && Math.abs(travel) < 0.32) return travel
  }

  return 0
}

/** Match a finger pattern against the 7 hand signs; null when nothing fits. */
export function chordFromFingerStates(states: FingerStates): ChordRoot | null {
  const key = states.join('')
  for (const entry of CHORD_GUIDE) {
    if (entry.fingers.join('') === key) return entry.chord
    if (entry.altFingers && entry.altFingers.join('') === key) return entry.chord
  }
  return null
}

/** Minimal hand shape needed to assign roles. */
export interface HandCandidate {
  landmarks: Point[]
  centerX: number
  centerY: number
  handedness?: string | null
}

export interface HandRoles {
  /** Index into the hand list, or -1. */
  chord: number
  /** Index into the hand list, or -1. */
  strum: number
  /** True when the chord hand is currently showing one of the 7 signs. */
  matched: boolean
}

/**
 * Decide which hand frets and which strums, for either handedness.
 *
 * 1. Exactly one hand shows a chord sign -> that hand frets, the other strums.
 * 2. Both show a chord sign -> keep last frame's chord hand, else the hand
 *    nearer shoulder/neck height (higher on screen).
 * 3. Neither shows a chord sign -> mirrored screen sides: left frets (C ready
 *    state), right strums.
 *
 * `previousChord` is the last chord hand's centre, used to keep the role
 * stable when both hands are ambiguous.
 */
export function assignHandRoles(
  hands: HandCandidate[],
  previousChord: { x: number; y: number } | null
): HandRoles {
  if (!hands.length) return { chord: -1, strum: -1, matched: false }

  const matching: number[] = []
  hands.forEach((hand, index) => {
    if (chordFromFingerStates(getFingerStates(hand.landmarks, hand.handedness))) {
      matching.push(index)
    }
  })

  const other = (index: number) => (hands.length > 1 ? (index === 0 ? 1 : 0) : -1)

  // Sticky role lock: once the fretting (chord) hand is anchored, keep it
  // locked to that physical hand so strumming hand movements never steal the
  // chord role mid-performance.
  if (hands.length > 1 && previousChord) {
    let nearestIdx = 0
    let nearestDist = Number.POSITIVE_INFINITY
    for (let i = 0; i < hands.length; i += 1) {
      const dist = Math.hypot(
        hands[i].centerX - previousChord.x,
        hands[i].centerY - previousChord.y
      )
      if (dist < nearestDist) {
        nearestDist = dist
        nearestIdx = i
      }
    }
    if (nearestDist < 0.28) {
      return {
        chord: nearestIdx,
        strum: other(nearestIdx),
        matched: matching.includes(nearestIdx)
      }
    }
  }

  if (matching.length === 1) {
    return { chord: matching[0], strum: other(matching[0]), matched: true }
  }

  if (matching.length > 1) {
    let chord = matching[0]
    if (previousChord) {
      let best = Number.POSITIVE_INFINITY
      for (const index of matching) {
        const distance = Math.hypot(
          hands[index].centerX - previousChord.x,
          hands[index].centerY - previousChord.y
        )
        if (distance < best) {
          best = distance
          chord = index
        }
      }
    } else {
      // Shoulder/neck height: the higher hand (smaller y) frets.
      for (const index of matching) {
        if (hands[index].centerY < hands[chord].centerY) chord = index
      }
    }
    return { chord, strum: other(chord), matched: true }
  }

  // No chord sign: mirrored screen side decides. Left frets, right strums.
  let leftmost = 0
  for (let index = 1; index < hands.length; index += 1) {
    if (hands[index].centerX < hands[leftmost].centerX) leftmost = index
  }
  if (hands.length === 1) {
    return hands[leftmost].centerX <= 0.5
      ? { chord: leftmost, strum: -1, matched: false }
      : { chord: -1, strum: leftmost, matched: false }
  }
  return { chord: leftmost, strum: other(leftmost), matched: false }
}

// MediaPipe Face Mesh landmark ids.
const LEFT_CHEEK = 234
const RIGHT_CHEEK = 454
const FOREHEAD = 10
const CHIN = 152
const NOSE_BRIDGE = 168
const NOSE_TIP = 1
const LEFT_EYE_OUTER = 33
const RIGHT_EYE_OUTER = 263

export function mirrorLandmarks(landmarks: NormalizedLandmark[]): Point[] {
  return landmarks.map((landmark) => ({
    x: 1 - landmark.x,
    y: landmark.y,
    z: landmark.z || 0
  }))
}

function centroid(landmarks: Point[]): { x: number; y: number } {
  let x = 0
  let y = 0
  for (const landmark of landmarks) {
    x += landmark.x
    y += landmark.y
  }
  return { x: x / landmarks.length, y: y / landmarks.length }
}

function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

export function readHand(landmarks: Point[]): HandReading {
  const center = centroid(landmarks)
  let span = 0
  for (let i = 1; i < landmarks.length; i += 1) {
    span = Math.max(span, distance(landmarks[0], landmarks[i]))
  }
  return {
    landmarks,
    centerX: center.x,
    centerY: center.y,
    wristY: landmarks[0]?.y ?? center.y,
    middleKnuckleY: landmarks[9]?.y ?? center.y,
    span
  }
}

/** Linear low-pass so the HUD does not jitter with every camera frame. */
export function smoothHand(previous: HandReading | undefined, next: HandReading, alpha = 0.38): HandReading {
  if (!previous) return next
  const mix = (oldValue: number, newValue: number) => oldValue + (newValue - oldValue) * alpha
  return {
    ...next,
    centerX: mix(previous.centerX, next.centerX),
    centerY: mix(previous.centerY, next.centerY),
    wristY: mix(previous.wristY, next.wristY),
    middleKnuckleY: mix(previous.middleKnuckleY, next.middleKnuckleY),
    span: mix(previous.span, next.span)
  }
}

export function readFace(landmarks: Point[]): FaceReading {
  const bridge = landmarks[NOSE_BRIDGE] || landmarks[0]
  const tip = landmarks[NOSE_TIP] || bridge
  return {
    landmarks,
    centerX: (bridge.x + tip.x) / 2,
    centerY: (bridge.y + tip.y) / 2
  }
}

export interface LandmarkRect {
  viewWidth: number
  viewHeight: number
  videoWidth: number
  videoHeight: number
  drawX: number
  drawY: number
  drawWidth: number
  drawHeight: number
}

export function toCanvasPoint(point: Point, rect: LandmarkRect): Point {
  return {
    x: rect.drawX + point.x * rect.drawWidth,
    y: rect.drawY + point.y * rect.drawHeight,
    z: point.z
  }
}

export function faceVisualFrom(face: FaceReading, rect: LandmarkRect) {
  const leftCheek = toCanvasPoint(face.landmarks[LEFT_CHEEK], rect)
  const rightCheek = toCanvasPoint(face.landmarks[RIGHT_CHEEK], rect)
  const forehead = toCanvasPoint(face.landmarks[FOREHEAD], rect)
  const chin = toCanvasPoint(face.landmarks[CHIN], rect)
  const leftEye = toCanvasPoint(face.landmarks[LEFT_EYE_OUTER], rect)
  const rightEye = toCanvasPoint(face.landmarks[RIGHT_EYE_OUTER], rect)
  const center = toCanvasPoint({ x: face.centerX, y: face.centerY, z: 0 }, rect)

  return {
    centerX: face.centerX,
    centerY: face.centerY,
    px: center.x,
    py: center.y,
    widthPx: Math.hypot(rightCheek.x - leftCheek.x, rightCheek.y - leftCheek.y),
    heightPx: Math.hypot(chin.x - forehead.x, chin.y - forehead.y),
    // Same rule as the spec, evaluated after mirroring and in canvas
    // pixels so the avatar rotates correctly for the rendered aspect.
    roll: Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x)
  }
}

export function smoothFace(
  previous: { centerX: number; centerY: number; px: number; py: number; widthPx: number; heightPx: number; roll: number } | null,
  next: { centerX: number; centerY: number; px: number; py: number; widthPx: number; heightPx: number; roll: number },
  alpha = 0.34
) {
  if (!previous) return next
  // Roll can wrap around ±π; choose the shortest path.
  let delta = next.roll - previous.roll
  if (delta > Math.PI) delta -= Math.PI * 2
  if (delta < -Math.PI) delta += Math.PI * 2
  const mix = (oldValue: number, newValue: number) => oldValue + (newValue - oldValue) * alpha
  return {
    centerX: mix(previous.centerX, next.centerX),
    centerY: mix(previous.centerY, next.centerY),
    px: mix(previous.px, next.px),
    py: mix(previous.py, next.py),
    widthPx: mix(previous.widthPx, next.widthPx),
    heightPx: mix(previous.heightPx, next.heightPx),
    roll: previous.roll + delta * alpha
  }
}

/**
 * Major when the fretting hand's wrist is at or above the face line, minor
 * when it drops below. Without a face, the screen's middle (0.45) is the split.
 */
export function chordQualityFor(chordHandY: number, faceCenterY: number | null): ChordQuality {
  if (faceCenterY === null) {
    return chordHandY <= 0.45 ? 'major' : 'minor'
  }
  return chordHandY <= faceCenterY + 0.04 ? 'major' : 'minor'
}

export function chordLabel(root: ChordRoot, quality: ChordQuality): string {
  return quality === 'minor' ? `${root}m` : root
}

/** Exact triad: root, major/minor third, perfect fifth. */
export function triadMidi(root: ChordRoot, quality: ChordQuality): number[] {
  const base = ROOT_MIDI[root]
  const third = quality === 'minor' ? MINOR_THIRD : MAJOR_THIRD
  return [base, base + third, base + PERFECT_FIFTH]
}

/** Width of one chord lane, in pixels, for the on-canvas guide. */
export function chordLaneWidth(viewWidth: number): number {
  return viewWidth / CHORD_ROOTS.length
}
