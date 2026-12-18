// Shared types for the AirJam AR feature.

export type ChordRoot = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B'
export type ChordQuality = 'major' | 'minor'
export type StrumStatus = 'analyzing' | 'not-detected' | 'strumming'

export interface Point {
  x: number
  y: number
  z: number
}

export interface HandReading {
  /** 21 landmarks, already mirrored into on-screen coordinates. */
  landmarks: Point[]
  /** MediaPipe handedness label for the source image, when available. */
  handedness?: string | null
  /** Smoothed centroid, normalized 0..1. */
  centerX: number
  centerY: number
  /** Smoothed wrist height, normalized 0..1. */
  wristY: number
  /** Smoothed middle-finger knuckle height, normalized 0..1. */
  middleKnuckleY: number
  /** Rough hand span, normalized. */
  span: number
}

export interface FaceReading {
  /** 478 landmarks, already mirrored into on-screen coordinates. */
  landmarks: Point[]
  /** Nose-bridge / mid-face centre, normalized 0..1. */
  centerX: number
  centerY: number
}

export interface FaceVisual {
  /** Normalized mid-face centre. */
  centerX: number
  centerY: number
  /** Canvas pixel centre. */
  px: number
  py: number
  /** Cheekbone-to-cheekbone width in canvas pixels. */
  widthPx: number
  /** Forehead-to-chin height in canvas pixels. */
  heightPx: number
  /** Head roll in radians, measured in mirrored canvas pixels. */
  roll: number
}

export interface HudState {
  label: string
  root: ChordRoot | ''
  quality: ChordQuality
  status: StrumStatus
  face: boolean
  hands: number
}
