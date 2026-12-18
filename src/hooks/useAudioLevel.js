import { useEffect, useState } from 'react'

// JamMeet can have up to 5 rings on screen. Browsers cap the number of
// live AudioContexts, so every ring shares one context instead of opening
// its own.
let sharedCtx = null

function getAudioContext() {
  if (typeof window === 'undefined') return null
  const AudioCtx = window.AudioContext || window.webkitAudioContext
  if (!AudioCtx) return null
  if (!sharedCtx || sharedCtx.state === 'closed') {
    try {
      sharedCtx = new AudioCtx()
    } catch {
      sharedCtx = null
    }
  }
  return sharedCtx
}

// Returns a smoothed 0..1 loudness value for a MediaStream. Used by the
// JamMeet visualizer rings. Fails silently on browsers without Web Audio.
export function useAudioLevel(stream) {
  const [level, setLevel] = useState(0)

  useEffect(() => {
    if (!stream) {
      setLevel(0)
      return undefined
    }

    const ctx = getAudioContext()
    if (!ctx) return undefined

    let source
    let analyser
    let raf = 0
    let smoothed = 0
    let lastEmit = 0

    try {
      source = ctx.createMediaStreamSource(stream)
      analyser = ctx.createAnalyser()
      analyser.fftSize = 512
      analyser.smoothingTimeConstant = 0.75
      source.connect(analyser)
    } catch {
      analyser = null
      source = null
      return undefined
    }

    const data = new Uint8Array(analyser.frequencyBinCount)

    const tick = () => {
      analyser.getByteFrequencyData(data)
      let sum = 0
      for (let i = 0; i < data.length; i += 1) sum += data[i]
      const average = sum / data.length / 255
      smoothed = smoothed * 0.8 + average * 0.2
      // ~12 updates per second keeps the rings smooth without re-rendering
      // the whole page on every animation frame.
      const now = performance.now()
      if (now - lastEmit > 80) {
        lastEmit = now
        setLevel(smoothed)
      }
      raf = requestAnimationFrame(tick)
    }

    // The room is entered through a click, so resuming is allowed.
    ctx.resume?.().catch(() => {})
    tick()

    return () => {
      cancelAnimationFrame(raf)
      try {
        source?.disconnect()
      } catch {
        /* already disconnected */
      }
      try {
        analyser?.disconnect()
      } catch {
        /* already disconnected */
      }
      // The shared context stays open for the other rings.
    }
  }, [stream])

  return level
}
