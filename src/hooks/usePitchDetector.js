import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { freqToMidi, midiToFreq, midiToParts } from '../lib/vocal'

// ---------------------------------------------------------------------------
// YIN pitch detection
// ---------------------------------------------------------------------------
// A compact YIN implementation. The analyser buffer is optionally decimated by
// 2 for high sample-rate devices — this cuts the difference-function cost by
// roughly 4x while keeping enough resolution for vocal fundamentals.
// ---------------------------------------------------------------------------

export function detectPitchYin(buffer, sampleRate, options = {}, scratch = null) {
  const {
    minFreq = 60,
    maxFreq = 1200,
    rmsThreshold = 0.012,
    yinThreshold = 0.12
  } = options

  if (!buffer || !buffer.length || !sampleRate) return null

  let data = buffer
  let sr = sampleRate

  if (sampleRate > 32000 && scratch && scratch.length >= Math.floor(buffer.length / 2)) {
    const half = Math.floor(buffer.length / 2)
    for (let i = 0; i < half; i++) {
      // Pair averaging acts as a gentle low-pass before decimation.
      scratch[i] = (buffer[i * 2] + buffer[i * 2 + 1]) * 0.5
    }
    data = scratch
    sr = sampleRate / 2
  }

  // RMS volume gate — ignore room noise and breath before doing any maths.
  let sumSquares = 0
  for (let i = 0; i < data.length; i++) {
    sumSquares += data[i] * data[i]
  }
  const rms = Math.sqrt(sumSquares / data.length)
  if (rms < rmsThreshold) return null

  const minLag = Math.max(2, Math.floor(sr / maxFreq))
  const maxLag = Math.min(Math.floor(data.length / 2) - 1, Math.ceil(sr / minFreq))
  const windowSize = data.length - maxLag

  if (maxLag <= minLag || windowSize < 64) return null

  const diff = new Float32Array(maxLag + 1)
  for (let tau = 1; tau <= maxLag; tau++) {
    let sum = 0
    for (let i = 0; i < windowSize; i++) {
      const delta = data[i] - data[i + tau]
      sum += delta * delta
    }
    diff[tau] = sum
  }

  // Cumulative mean normalized difference function (CMNDF).
  diff[0] = 1
  let runningSum = 0
  for (let tau = 1; tau <= maxLag; tau++) {
    runningSum += diff[tau]
    diff[tau] = runningSum === 0 ? 1 : (diff[tau] * tau) / runningSum
  }

  let tauEstimate = -1
  for (let tau = minLag; tau <= maxLag; tau++) {
    if (diff[tau] < yinThreshold) {
      while (tau + 1 <= maxLag && diff[tau + 1] < diff[tau]) tau++
      tauEstimate = tau
      break
    }
  }

  if (tauEstimate === -1) {
    // No value crossed the threshold — take the global minimum, but only
    // accept it when it is reasonably periodic.
    let bestValue = Infinity
    for (let tau = minLag; tau <= maxLag; tau++) {
      if (diff[tau] < bestValue) {
        bestValue = diff[tau]
        tauEstimate = tau
      }
    }
    if (bestValue > 0.38) return null
  }

  if (tauEstimate <= 0) return null

  // Parabolic interpolation around the chosen lag for sub-sample accuracy.
  const x1 = diff[tauEstimate - 1] || 0
  const x2 = diff[tauEstimate]
  const x3 = diff[tauEstimate + 1] || 0
  const a = (x1 + x3 - 2 * x2) / 2
  const b = (x3 - x1) / 2
  const shift = a !== 0 ? -b / (2 * a) : 0
  const period = tauEstimate + Math.max(-0.5, Math.min(0.5, shift))
  const freq = sr / period

  if (!Number.isFinite(freq) || freq < minFreq || freq > maxFreq) return null

  const confidence = Math.max(0, Math.min(1, 1 - diff[tauEstimate]))
  return { freq, rms, confidence }
}

// ---------------------------------------------------------------------------
// Hook
// ---------------------------------------------------------------------------

const DEFAULT_OPTIONS = {
  fftSize: 2048,
  minFreq: 60,
  maxFreq: 1200,
  rmsThreshold: 0.012,
  yinThreshold: 0.12,
  smoothing: 0.25,
  analysisIntervalMs: 28,
  stateIntervalMs: 60
}

export default function usePitchDetector(options = {}) {
  const optionsRef = useRef({ ...DEFAULT_OPTIONS, ...options })
  optionsRef.current = { ...DEFAULT_OPTIONS, ...options }

  const [supported, setSupported] = useState(() => {
    if (typeof navigator === 'undefined') return false
    return Boolean(navigator.mediaDevices?.getUserMedia)
  })
  const [listening, setListening] = useState(false)
  const [error, setError] = useState('')
  const [pitch, setPitch] = useState(null)
  const [level, setLevel] = useState(0)

  const pitchRef = useRef(null)
  const levelRef = useRef(0)
  const listeningRef = useRef(false)
  const disposedRef = useRef(false)

  const streamRef = useRef(null)
  const contextRef = useRef(null)
  const sourceRef = useRef(null)
  const analyserRef = useRef(null)
  const rafRef = useRef(null)
  const scratchRef = useRef(null)
  const smoothedFreqRef = useRef(null)
  const missesRef = useRef(0)
  const lastAnalysisRef = useRef(0)
  const lastStateRef = useRef(0)

  const synthContextRef = useRef(null)
  const activeOscillatorsRef = useRef(new Set())

  // ---- Reference synth ----------------------------------------------------
  const ensureSynthContext = useCallback(() => {
    if (typeof window === 'undefined') return null
    const AC = window.AudioContext || window.webkitAudioContext
    if (!AC) return null

    if (!synthContextRef.current || synthContextRef.current.state === 'closed') {
      synthContextRef.current = new AC({ latencyHint: 'interactive' })
    }
    const ctx = synthContextRef.current
    if (ctx.state === 'suspended') ctx.resume().catch(() => {})
    return ctx
  }, [])

  const stopTones = useCallback(() => {
    for (const osc of activeOscillatorsRef.current) {
      try {
        osc.stop()
      } catch {
        /* already stopped */
      }
    }
    activeOscillatorsRef.current.clear()
  }, [])

  const playTone = useCallback(
    (midi, toneOptions = {}) => {
      const ctx = ensureSynthContext()
      if (!ctx) return
      const {
        duration = 0.55,
        when = 0,
        gain = 0.1,
        type = 'triangle',
        harmonics = true
      } = toneOptions

      const startAt = ctx.currentTime + Math.max(0, when)
      const endAt = startAt + Math.max(0.08, duration)
      const frequency = midiToFreq(midi)

      const master = ctx.createGain()
      master.gain.setValueAtTime(0.0001, startAt)
      master.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain), startAt + 0.02)
      master.gain.setValueAtTime(Math.max(0.0002, gain), Math.max(startAt + 0.021, endAt - 0.08))
      master.gain.exponentialRampToValueAtTime(0.0001, endAt)
      master.connect(ctx.destination)

      const fundamental = ctx.createOscillator()
      fundamental.type = type
      fundamental.frequency.setValueAtTime(frequency, startAt)
      fundamental.connect(master)

      const nodes = [fundamental]
      if (harmonics) {
        const shimmer = ctx.createOscillator()
        const shimmerGain = ctx.createGain()
        shimmer.type = 'sine'
        shimmer.frequency.setValueAtTime(frequency * 2, startAt)
        shimmerGain.gain.setValueAtTime(0.22, startAt)
        shimmer.connect(shimmerGain)
        shimmerGain.connect(master)
        nodes.push(shimmer, shimmerGain)
      }

      const tracked = {
        stop() {
          for (const node of nodes) {
            try {
              node.stop?.()
            } catch {
              /* ignore */
            }
          }
        }
      }

      activeOscillatorsRef.current.add(tracked)
      fundamental.onended = () => {
        activeOscillatorsRef.current.delete(tracked)
        for (const node of nodes) {
          try {
            node.disconnect?.()
          } catch {
            /* ignore */
          }
        }
        try {
          master.disconnect()
        } catch {
          /* ignore */
        }
      }

      fundamental.start(startAt)
      fundamental.stop(endAt + 0.02)
      if (nodes[1]) {
        nodes[1].start(startAt)
        nodes[1].stop(endAt + 0.02)
      }
    },
    [ensureSynthContext]
  )

  const playSequence = useCallback(
    (midis, sequenceOptions = {}) => {
      const notes = Array.isArray(midis) ? midis.filter((n) => Number.isFinite(Number(n))) : []
      if (!notes.length) return () => {}
      const {
        noteDuration = 0.55,
        gap = 0.035,
        gain = 0.1,
        type = 'triangle',
        leadIn = 0.08
      } = sequenceOptions

      ensureSynthContext()
      notes.forEach((midi, index) => {
        playTone(midi, {
          duration: Math.max(0.12, noteDuration * 0.9),
          when: leadIn + index * (noteDuration + gap),
          gain,
          type
        })
      })

      return stopTones
    },
    [ensureSynthContext, playTone, stopTones]
  )

  const previewNote = useCallback(
    (midi) => playTone(midi, { duration: 0.8, gain: 0.11, type: 'triangle' }),
    [playTone]
  )

  // ---- Microphone lifecycle ----------------------------------------------
  const stop = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current)
    rafRef.current = null

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop()
        } catch {
          /* ignore */
        }
      })
      streamRef.current = null
    }

    try {
      sourceRef.current?.disconnect()
    } catch {
      /* ignore */
    }
    try {
      analyserRef.current?.disconnect()
    } catch {
      /* ignore */
    }
    sourceRef.current = null
    analyserRef.current = null
    scratchRef.current = null

    const context = contextRef.current
    contextRef.current = null
    if (context && context.state !== 'closed') {
      context.close().catch(() => {})
    }

    listeningRef.current = false
    smoothedFreqRef.current = null
    missesRef.current = 0
    pitchRef.current = null
    levelRef.current = 0
    setListening(false)
    setPitch(null)
    setLevel(0)
  }, [])

  const start = useCallback(async () => {
    if (listeningRef.current) return true
    if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
      setSupported(false)
      setError('Microphone capture is not supported in this browser.')
      return false
    }

    setError('')
    const opts = optionsRef.current

    let pendingStream = null
    let pendingContext = null

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: false
        }
      })
      pendingStream = stream

      // The user may have left the screen or backgrounded the app while the
      // permission prompt was up.
      if (disposedRef.current || (typeof document !== 'undefined' && document.hidden)) {
        stream.getTracks().forEach((track) => {
          try {
            track.stop()
          } catch {
            /* ignore */
          }
        })
        return false
      }

      const AC = window.AudioContext || window.webkitAudioContext
      if (!AC) {
        stream.getTracks().forEach((track) => track.stop())
        pendingStream = null
        setError('Web Audio is not supported on this device.')
        return false
      }

      const context = new AC({ latencyHint: 'interactive' })
      pendingContext = context
      if (context.state === 'suspended') {
        await context.resume().catch(() => {})
      }

      const source = context.createMediaStreamSource(stream)
      const analyser = context.createAnalyser()
      analyser.fftSize = Math.max(512, Math.min(8192, Number(opts.fftSize) || 2048))
      analyser.smoothingTimeConstant = 0.2
      source.connect(analyser)
      // Deliberately do NOT connect the analyser to the destination — that
      // would create feedback through the device speakers.

      const buffer = new Float32Array(analyser.fftSize)
      const byteBuffer = new Uint8Array(analyser.fftSize)
      scratchRef.current = new Float32Array(Math.floor(analyser.fftSize / 2))

      streamRef.current = stream
      contextRef.current = context
      sourceRef.current = source
      analyserRef.current = analyser
      listeningRef.current = true
      lastAnalysisRef.current = 0
      lastStateRef.current = 0
      missesRef.current = 0
      smoothedFreqRef.current = null
      setListening(true)
      setError('')

      const loop = (now) => {
        rafRef.current = requestAnimationFrame(loop)
        if (!listeningRef.current) return

        const currentOpts = optionsRef.current
        if (now - lastAnalysisRef.current < currentOpts.analysisIntervalMs) return
        lastAnalysisRef.current = now

        if (typeof analyser.getFloatTimeDomainData === 'function') {
          analyser.getFloatTimeDomainData(buffer)
        } else {
          analyser.getByteTimeDomainData(byteBuffer)
          for (let i = 0; i < byteBuffer.length; i++) buffer[i] = (byteBuffer[i] - 128) / 128
        }

        const detected = detectPitchYin(
          buffer,
          context.sampleRate,
          currentOpts,
          scratchRef.current
        )

        if (detected && detected.confidence >= 0.4) {
          missesRef.current = 0
          const previous = smoothedFreqRef.current
          let frequency = detected.freq
          if (previous && Math.abs(Math.log2(frequency / previous)) < 0.5) {
            frequency = previous + (frequency - previous) * (1 - currentOpts.smoothing)
          }
          smoothedFreqRef.current = frequency

          const midiFloat = freqToMidi(frequency)
          const midi = Math.round(midiFloat)
          const parts = midiToParts(midi)
          const reading = {
            freq: frequency,
            midiFloat,
            midi,
            cents: (midiFloat - midi) * 100,
            rms: detected.rms,
            confidence: detected.confidence,
            ...parts,
            ts: now
          }
          pitchRef.current = reading
          levelRef.current = Math.min(1, detected.rms * 14)

          if (now - lastStateRef.current >= currentOpts.stateIntervalMs) {
            lastStateRef.current = now
            setPitch(reading)
            setLevel(levelRef.current)
          }
        } else {
          missesRef.current++
          if (missesRef.current > 3) {
            pitchRef.current = null
            smoothedFreqRef.current = null
            levelRef.current = 0
            if (now - lastStateRef.current >= currentOpts.stateIntervalMs) {
              lastStateRef.current = now
              setPitch(null)
              setLevel(0)
            }
          }
        }
      }

      rafRef.current = requestAnimationFrame(loop)
      // Setup succeeded — hand ownership to the refs so the catch block does
      // not tear down a live microphone.
      pendingStream = null
      pendingContext = null
      return true
    } catch (err) {
      // Tear down anything acquired before the failure so the mic indicator
      // does not stay lit after a failed start.
      if (pendingStream) {
        pendingStream.getTracks().forEach((track) => {
          try {
            track.stop()
          } catch {
            /* ignore */
          }
        })
      }
      if (pendingContext && pendingContext.state !== 'closed') {
        pendingContext.close().catch(() => {})
      }
      console.error('Microphone start failed', err)
      const name = err?.name || ''
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setError('Microphone blocked. Allow mic access for Missing Sound, then try again.')
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setError('No microphone was found on this device.')
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        setError('The microphone is busy in another app. Close it and try again.')
      } else {
        setError('Could not access the microphone. Check Android permissions and try again.')
      }
      return false
    }
  }, [])

  const toggle = useCallback(async () => {
    if (listeningRef.current) {
      stop()
      return false
    }
    return start()
  }, [start, stop])

  // Stop the stream when the tab is hidden or the component unmounts.
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden) stop()
    }
    document.addEventListener('visibilitychange', handleVisibility)
    window.addEventListener('pagehide', stop)
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility)
      window.removeEventListener('pagehide', stop)
    }
  }, [stop])

  useEffect(() => {
    disposedRef.current = false
    return () => {
      disposedRef.current = true
      stop()
      stopTones()
      const synth = synthContextRef.current
      synthContextRef.current = null
      if (synth && synth.state !== 'closed') synth.close().catch(() => {})
    }
  }, [stop, stopTones])

  const synth = useMemo(
    () => ({
      ensureContext: ensureSynthContext,
      playTone,
      playSequence,
      previewNote,
      stopTones
    }),
    [ensureSynthContext, playTone, playSequence, previewNote, stopTones]
  )

  return {
    supported,
    listening,
    error,
    pitch,
    pitchRef,
    level,
    levelRef,
    start,
    stop,
    toggle,
    synth
  }
}
