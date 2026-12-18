import {
  FaceLandmarker,
  FilesetResolver,
  HandLandmarker
} from '@mediapipe/tasks-vision'

// Pinned to the installed package version so the JS and WASM match.
const WASM_BASE = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm'
const FACE_MODEL =
  'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task'
const HAND_MODEL =
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'

export interface AirJamVision {
  face: FaceLandmarker
  hand: HandLandmarker
  close: () => void
}

async function withDelegate<T>(factory: (delegate: 'GPU' | 'CPU') => Promise<T>): Promise<T> {
  try {
    return await factory('GPU')
  } catch (error) {
    console.warn('AirJam: GPU delegate unavailable, falling back to CPU.', error)
    return factory('CPU')
  }
}

export async function createAirJamVision(): Promise<AirJamVision> {
  const fileset = await FilesetResolver.forVisionTasks(WASM_BASE)

  const face = await withDelegate((delegate) =>
    FaceLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: FACE_MODEL,
        delegate
      },
      runningMode: 'VIDEO',
      numFaces: 1,
      outputFaceBlendshapes: false,
      outputFacialTransformationMatrixes: false
    })
  )

  const hand = await withDelegate((delegate) =>
    HandLandmarker.createFromOptions(fileset, {
      baseOptions: {
        modelAssetPath: HAND_MODEL,
        delegate
      },
      runningMode: 'VIDEO',
      numHands: 2,
      minHandDetectionConfidence: 0.4,
      minHandPresenceConfidence: 0.4,
      minTrackingConfidence: 0.4
    })
  )

  return {
    face,
    hand,
    close: () => {
      try {
        face.close()
      } catch {
        /* already closed */
      }
      try {
        hand.close()
      } catch {
        /* already closed */
      }
    }
  }
}
