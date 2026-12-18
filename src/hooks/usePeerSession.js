import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'

// 100% free P2P calling: no third-party video API, no API key, no card.
// Only public STUN servers are used to discover each peer's address.
export const RTC_ICE_SERVERS = [
  {
    urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302']
  }
]

// 1-on-1 artist sessions: camera + mic.
export const VIDEO_CALL_CONSTRAINTS = { video: true, audio: true }

// JamMeet: music-first audio. Browser voice processing is disabled so
// instruments and natural vocals are not squashed.
export const JAMMEET_CONSTRAINTS = {
  video: false,
  audio: {
    echoCancellation: false,
    noiseSuppression: false,
    autoGainControl: false
  }
}

// JamMeet rooms hold 2–5 musicians. Five is the practical ceiling for a
// full WebRTC mesh (everyone sends one audio track to everyone else).
export const JAM_MAX_MEMBERS = 5

const VOICE_MODE_CONSTRAINTS = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true
}

const MUSIC_MODE_CONSTRAINTS = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false
}

function peerKey(userId) {
  return String(userId || '')
}

export function describeMediaError(err) {
  const name = err?.name || ''
  if (name === 'NotAllowedError' || name === 'SecurityError') {
    return 'Camera and microphone permission was blocked. Allow access in your browser or app settings, then try again.'
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return 'No camera or microphone was found on this device.'
  }
  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return 'Your camera or microphone is already in use by another app.'
  }
  if (name === 'OverconstrainedError' || name === 'ConstraintNotSatisfiedError') {
    return 'This device cannot provide the requested audio/video settings.'
  }
  return err?.message || 'Could not start the live room. Check your camera and microphone permissions.'
}

function isOfferer(myId, remoteId) {
  // Deterministic role: the lower user id always creates the offer, so two
  // peers never send competing offers at the same time.
  return peerKey(myId) < peerKey(remoteId)
}

function serializeDescription(description) {
  if (!description) return null
  if (typeof description.toJSON === 'function') return description.toJSON()
  return { type: description.type, sdp: description.sdp }
}

/**
 * usePeerSession
 *
 * Captures local media, opens an RTCPeerConnection, and exchanges
 * offer / answer / ICE candidates over a Supabase Realtime Broadcast
 * channel named `call-room-<roomId>`.
 *
 * @param {object} options
 * @param {string} options.roomId       Unique room UUID (from SQL or lobby)
 * @param {string} options.userId       Current signed-in user id
 * @param {boolean} options.active      Start when true, tear down when false
 * @param {object} options.mediaConstraints  getUserMedia constraints
 * @param {() => void} options.onJoined Called once when signaling is live
 */
export function usePeerSession({
  roomId,
  userId,
  active = false,
  mediaConstraints = VIDEO_CALL_CONSTRAINTS,
  onJoined
}) {
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const [localStream, setLocalStream] = useState(null)
  const [remoteStream, setRemoteStream] = useState(null)
  const [remotePresent, setRemotePresent] = useState(false)
  const [muted, setMuted] = useState(false)
  const [cameraOff, setCameraOff] = useState(false)
  const [voiceMode, setVoiceMode] = useState(false)
  const [retryKey, setRetryKey] = useState(0)

  const pcRef = useRef(null)
  const localStreamRef = useRef(null)
  const remoteStreamRef = useRef(null)
  const pendingCandidatesRef = useRef([])
  const remotePeerRef = useRef('')
  const mutedRef = useRef(false)
  const cameraOffRef = useRef(false)
  const joinedRef = useRef(false)
  const onJoinedRef = useRef(onJoined)

  useEffect(() => {
    onJoinedRef.current = onJoined
  }, [onJoined])

  useEffect(() => {
    if (!active || !roomId || !userId) return undefined

    let cancelled = false
    let channel = null
    let local = null
    let pingTimer = null
    let offerPending = false
    let lastOfferAt = 0
    // A fresh id per signaling session lets the offerer tell a re-joined
    // peer apart from duplicate pings on an already-live connection.
    const sessionId = `${peerKey(userId)}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
    let lastRemoteSession = ''

    pendingCandidatesRef.current = []
    remotePeerRef.current = ''
    joinedRef.current = false
    mutedRef.current = false
    cameraOffRef.current = false

    setStatus('acquiring')
    setError('')
    setRemotePresent(false)
    setRemoteStream(null)
    setLocalStream(null)
    setMuted(false)
    setCameraOff(false)
    setVoiceMode(false)

    function sendSignal(type, data = {}) {
      if (!channel) return
      Promise.resolve(
        channel.send({
          type: 'broadcast',
          event: 'signal',
          payload: { type, from: peerKey(userId), session: sessionId, ...data }
        })
      ).catch(() => {
        /* channel may still be joining */
      })
    }

    function createPeer(stream) {
      const pc = new RTCPeerConnection({ iceServers: RTC_ICE_SERVERS })

      stream?.getTracks().forEach((track) => pc.addTrack(track, stream))

      pc.onicecandidate = (event) => {
        if (!event.candidate) return
        sendSignal('ice', {
          candidate:
            typeof event.candidate.toJSON === 'function'
              ? event.candidate.toJSON()
              : event.candidate
        })
      }

      pc.ontrack = (event) => {
        if (cancelled) return
        const incoming = event.streams?.[0]
        if (!incoming) return
        remoteStreamRef.current = incoming
        setRemoteStream(incoming)
        setRemotePresent(true)
        setStatus('connected')
      }

      pc.onconnectionstatechange = () => {
        if (cancelled || pcRef.current !== pc) return
        const state = pc.connectionState
        if (state === 'connected') {
          setStatus('connected')
        } else if (state === 'connecting') {
          setStatus('connecting')
        } else if (state === 'failed') {
          // The offerer re-creates the connection once; the callee waits
          // for a fresh offer from the other side.
          if (remotePeerRef.current && isOfferer(userId, remotePeerRef.current)) {
            rebuildAndOffer()
          } else {
            setStatus('error')
            setError('The call connection could not be established. Check your network and try again.')
          }
        }
      }

      return pc
    }

    async function flushCandidates() {
      const pc = pcRef.current
      if (!pc || !pc.remoteDescription) return
      const queued = pendingCandidatesRef.current
      pendingCandidatesRef.current = []
      for (const candidate of queued) {
        try {
          await pc.addIceCandidate(candidate)
        } catch {
          /* a stale candidate is harmless */
        }
      }
    }

    async function makeOffer() {
      const pc = pcRef.current
      if (!pc || offerPending || pc.signalingState !== 'stable') return
      offerPending = true
      try {
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        lastOfferAt = Date.now()
        sendSignal('offer', { sdp: serializeDescription(pc.localDescription) })
      } catch (err) {
        if (!cancelled) {
          setStatus('error')
          setError(err?.message || 'Could not start the peer connection.')
        }
      } finally {
        offerPending = false
      }
    }

    function rebuildAndOffer() {
      if (cancelled) return
      const stream = localStreamRef.current
      if (!stream) return
      const old = pcRef.current
      const fresh = createPeer(stream)
      pcRef.current = fresh
      pendingCandidatesRef.current = []
      try {
        old?.close()
      } catch {
        /* already closed */
      }
      setStatus('connecting')
      makeOffer()
    }

    async function handleSignal(payload) {
      if (cancelled || !payload || payload.from === peerKey(userId)) return
      const pc = pcRef.current
      if (!pc) return

      if (payload.type === 'hello') {
        const remoteSession = payload.session || ''
        const isNewSession = remoteSession && remoteSession !== lastRemoteSession
        lastRemoteSession = remoteSession
        remotePeerRef.current = payload.from
        setRemotePresent(true)

        if (!isOfferer(userId, payload.from)) {
          // Answer the offerer's ping so a peer that joined first (and
          // missed our original hello) still learns we are here.
          if (isNewSession || pc.connectionState !== 'connected') {
            sendSignal('hello')
          }
          return
        }

        // Only the lower user id creates offers. Rebuild only when the
        // other side restarted its signaling session.
        if (isNewSession && (pc.currentRemoteDescription || pc.connectionState === 'connected')) {
          rebuildAndOffer()
        } else if (pc.signalingState === 'stable' && pc.connectionState !== 'connected') {
          setStatus('connecting')
          await makeOffer()
        }
        return
      }

      if (payload.type === 'bye') {
        remotePeerRef.current = ''
        setRemotePresent(false)
        setRemoteStream(null)
        setStatus((current) => (current === 'error' ? current : 'waiting'))
        return
      }

      if (payload.type === 'offer') {
        remotePeerRef.current = payload.from
        setRemotePresent(true)
        try {
          if (pc.signalingState !== 'stable') {
            await pc.setLocalDescription({ type: 'rollback' })
          }
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
          await flushCandidates()
          const answer = await pc.createAnswer()
          await pc.setLocalDescription(answer)
          sendSignal('answer', { sdp: serializeDescription(pc.localDescription) })
          setStatus('connecting')
        } catch (err) {
          if (!cancelled) {
            setStatus('error')
            setError(err?.message || 'Could not answer the call.')
          }
        }
        return
      }

      if (payload.type === 'answer') {
        try {
          if (pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
            await flushCandidates()
          }
        } catch (err) {
          if (!cancelled) {
            setStatus('error')
            setError(err?.message || 'Could not complete the call handshake.')
          }
        }
        return
      }

      if (payload.type === 'ice') {
        const candidate = payload.candidate
        if (!candidate) return
        if (pc.remoteDescription) {
          try {
            await pc.addIceCandidate(candidate)
          } catch {
            /* stale candidate */
          }
        } else {
          pendingCandidatesRef.current.push(candidate)
        }
      }
    }

    async function start() {
      try {
        const stream = await navigator.mediaDevices.getUserMedia(mediaConstraints)
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop())
          return
        }

        local = stream
        localStreamRef.current = stream
        setLocalStream(stream)
        setMuted(false)
        setCameraOff(!stream.getVideoTracks().length)

        pcRef.current = createPeer(stream)

        channel = supabase.channel(`call-room-${roomId}`, {
          config: { broadcast: { self: false } }
        })
        channel
          .on('broadcast', { event: 'signal' }, ({ payload }) => {
            handleSignal(payload)
          })
          .subscribe((subscribeStatus) => {
            if (cancelled) return
            if (subscribeStatus === 'SUBSCRIBED') {
              sendSignal('hello')
              if (!pingTimer) {
                // Keep announcing until the peer connection is live. This
                // covers both join orders and basic message loss.
                pingTimer = setInterval(() => {
                  if (cancelled || !channel) return
                  const pc = pcRef.current
                  if (!pc || pc.connectionState === 'connected') return
                  sendSignal('hello')
                  if (!remotePeerRef.current || !isOfferer(userId, remotePeerRef.current)) {
                    return
                  }
                  if (pc.signalingState === 'stable') {
                    makeOffer()
                  } else if (
                    pc.signalingState === 'have-local-offer' &&
                    Date.now() - lastOfferAt > 6000
                  ) {
                    // The offer (or its answer) was lost. Roll back and
                    // try a fresh handshake.
                    pc.setLocalDescription({ type: 'rollback' })
                      .then(() => makeOffer())
                      .catch(() => {})
                  }
                }, 2600)
              }
              if (!joinedRef.current) {
                joinedRef.current = true
                onJoinedRef.current?.()
              }
              setStatus((current) =>
                current === 'connected' || current === 'connecting' ? current : 'waiting'
              )
            } else if (
              subscribeStatus === 'CHANNEL_ERROR' ||
              subscribeStatus === 'TIMED_OUT'
            ) {
              setStatus('error')
              setError(
                'Could not reach the live signaling service. Check your internet connection and try again.'
              )
            }
          })
      } catch (err) {
        if (cancelled) return
        setStatus('error')
        setError(describeMediaError(err))
      }
    }

    start()

    return () => {
      cancelled = true
      joinedRef.current = false
      if (pingTimer) {
        clearInterval(pingTimer)
        pingTimer = null
      }
      if (channel) {
        try {
          sendSignal('bye')
        } catch {
          /* already gone */
        }
        supabase.removeChannel(channel)
        channel = null
      }
      const pc = pcRef.current
      pcRef.current = null
      if (pc) {
        pc.onicecandidate = null
        pc.ontrack = null
        pc.onconnectionstatechange = null
        try {
          pc.close()
        } catch {
          /* already closed */
        }
      }
      const stream = localStreamRef.current
      localStreamRef.current = null
      if (stream) stream.getTracks().forEach((track) => track.stop())
      remoteStreamRef.current = null
      pendingCandidatesRef.current = []
      setLocalStream(null)
      setRemoteStream(null)
      setRemotePresent(false)
    }
    // mediaConstraints is a stable module-level object for each call type.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, roomId, userId, mediaConstraints, retryKey])

  const retry = useCallback(() => {
    setError('')
    setStatus('idle')
    setRetryKey((value) => value + 1)
  }, [])

  const toggleAudio = useCallback(() => {
    const stream = localStreamRef.current
    const nextMuted = !mutedRef.current
    mutedRef.current = nextMuted
    stream?.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted
    })
    setMuted(nextMuted)
  }, [])

  const toggleCamera = useCallback(() => {
    const stream = localStreamRef.current
    if (!stream?.getVideoTracks().length) return
    const nextOff = !cameraOffRef.current
    cameraOffRef.current = nextOff
    stream.getVideoTracks().forEach((track) => {
      track.enabled = !nextOff
    })
    setCameraOff(nextOff)
  }, [])

  // JamMeet "Voice Mode": re-enable browser voice cleanup for talking, then
  // return to raw music mode when switched back.
  const setVoiceModeEnabled = useCallback(async (enabled) => {
    const stream = localStreamRef.current
    if (!stream) return
    const track = stream.getAudioTracks()[0]
    if (!track) return
    const constraints = enabled ? VOICE_MODE_CONSTRAINTS : MUSIC_MODE_CONSTRAINTS
    try {
      await track.applyConstraints(constraints)
    } catch {
      try {
        const fresh = await navigator.mediaDevices.getUserMedia({ audio: constraints })
        const nextTrack = fresh.getAudioTracks()[0]
        if (!nextTrack) return
        const pc = pcRef.current
        const sender = pc?.getSenders().find((item) => item.track === track)
        if (sender) await sender.replaceTrack(nextTrack)
        stream.removeTrack(track)
        stream.addTrack(nextTrack)
        track.stop()
      } catch (err) {
        setError(describeMediaError(err))
        return
      }
    }
    setVoiceMode(enabled)
  }, [])

  return {
    status,
    error,
    localStream,
    remoteStream,
    remotePresent,
    muted,
    cameraOff,
    voiceMode,
    retry,
    toggleAudio,
    toggleCamera,
    setVoiceMode: setVoiceModeEnabled
  }
}
