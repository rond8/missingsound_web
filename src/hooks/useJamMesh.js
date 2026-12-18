import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '../lib/supabaseClient'
import {
  JAM_MAX_MEMBERS,
  RTC_ICE_SERVERS,
  describeMediaError
} from './usePeerSession'

const MUSIC_MODE_CONSTRAINTS = {
  echoCancellation: false,
  noiseSuppression: false,
  autoGainControl: false
}

const VOICE_MODE_CONSTRAINTS = {
  echoCancellation: true,
  noiseSuppression: true,
  autoGainControl: true
}

function peerKey(userId) {
  return String(userId || '')
}

function isOfferer(myId, remoteId) {
  // For each pair, only the lower user id offers. With a room full of
  // people this avoids offer glare without any server-side coordination.
  return peerKey(myId) < peerKey(remoteId)
}

function serializeDescription(description) {
  if (!description) return null
  if (typeof description.toJSON === 'function') return description.toJSON()
  return { type: description.type, sdp: description.sdp }
}

function sortMembers(a, b) {
  return a.joinedAt - b.joinedAt || String(a.id).localeCompare(String(b.id))
}

/**
 * useJamMesh
 *
 * A small full-mesh WebRTC audio session for 2–5 musicians.
 *
 * Everyone subscribes to the same Supabase Realtime Broadcast channel
 * (`jam-room-<roomId>`) and announces themselves with Presence. Each pair
 * of musicians then opens its own RTCPeerConnection, so audio travels
 * directly between devices. No media server is involved.
 */
export function useJamMesh({
  roomId,
  userId,
  name,
  swatch,
  joinedAt,
  active = false,
  mediaConstraints,
  onRoomFull
}) {
  const [status, setStatus] = useState('idle')
  const [error, setError] = useState('')
  const [localStream, setLocalStream] = useState(null)
  const [peers, setPeers] = useState([])
  const [memberCount, setMemberCount] = useState(1)
  const [muted, setMuted] = useState(false)
  const [voiceMode, setVoiceMode] = useState(false)
  const [retryKey, setRetryKey] = useState(0)

  const channelRef = useRef(null)
  const localStreamRef = useRef(null)
  const peersRef = useRef(new Map())
  const allowedRef = useRef(new Set())
  const mutedRef = useRef(false)
  const voiceModeRef = useRef(false)
  const fullNotifiedRef = useRef(false)
  const onRoomFullRef = useRef(onRoomFull)
  const trackSelfRef = useRef(() => {})
  const nameRef = useRef(name)
  const swatchRef = useRef(swatch)
  const joinedAtRef = useRef(joinedAt)

  useEffect(() => {
    onRoomFullRef.current = onRoomFull
  }, [onRoomFull])

  useEffect(() => {
    nameRef.current = name
    trackSelfRef.current()
  }, [name])

  useEffect(() => {
    swatchRef.current = swatch
    trackSelfRef.current()
  }, [swatch])

  useEffect(() => {
    joinedAtRef.current = joinedAt
    trackSelfRef.current()
  }, [joinedAt])

  useEffect(() => {
    if (!active || !roomId || !userId) return undefined

    const myKey = peerKey(userId)
    // A fresh id on every mount lets the other side detect a rejoin (for
    // example after a reload) even though the presence key is unchanged.
    const sessionId = `${myKey}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`
    let cancelled = false
    let pingTimer = null

    peersRef.current.clear()
    allowedRef.current = new Set()
    fullNotifiedRef.current = false
    mutedRef.current = false
    voiceModeRef.current = false

    setStatus('acquiring')
    setError('')
    setPeers([])
    setMemberCount(1)
    setMuted(false)
    setVoiceMode(false)
    setLocalStream(null)

    function syncPeerList() {
      if (cancelled) return
      const list = []
      for (const [id, entry] of peersRef.current) {
        if (!entry.meta) continue
        list.push({
          ...entry.meta,
          id,
          stream: entry.stream
        })
      }
      list.sort(sortMembers)
      setPeers(list)
      const hasAudio = list.some((peer) => !!peer.stream)
      setStatus((current) =>
        current === 'error' ? current : hasAudio ? 'connected' : 'waiting'
      )
    }

    function closeEntry(entry) {
      if (!entry) return
      entry.pc.onicecandidate = null
      entry.pc.ontrack = null
      entry.pc.onconnectionstatechange = null
      try {
        entry.pc.close()
      } catch {
        /* already closed */
      }
    }

    function sendSignal(type, data = {}) {
      const channel = channelRef.current
      if (!channel) return
      Promise.resolve(
        channel.send({
          type: 'broadcast',
          event: 'signal',
          payload: { type, from: myKey, ...data }
        })
      ).catch(() => {
        /* channel may still be joining */
      })
    }

    function trackSelf() {
      const channel = channelRef.current
      if (!channel || cancelled) return
      Promise.resolve(
        channel.track({
          name: nameRef.current || 'Musician',
          swatch: swatchRef.current || '',
          joinedAt: joinedAtRef.current || Date.now(),
          muted: mutedRef.current,
          voiceMode: voiceModeRef.current,
          session: sessionId
        })
      ).catch(() => {})
    }

    trackSelfRef.current = trackSelf

    function createPeer(peerId) {
      const pc = new RTCPeerConnection({ iceServers: RTC_ICE_SERVERS })
      const stream = localStreamRef.current
      stream?.getTracks().forEach((track) => pc.addTrack(track, stream))

      const entry = {
        pc,
        stream: null,
        meta: null,
        pending: [],
        lastOfferAt: 0,
        makingOffer: false,
        remoteSession: '',
        createdAt: Date.now(),
        disconnectedAt: 0
      }

      pc.onicecandidate = (event) => {
        if (!event.candidate) return
        sendSignal('ice', {
          to: peerId,
          candidate:
            typeof event.candidate.toJSON === 'function'
              ? event.candidate.toJSON()
              : event.candidate
        })
      }

      pc.ontrack = (event) => {
        if (cancelled) return
        const incoming = event.streams?.[0]
        entry.stream = incoming || new MediaStream([event.track])
        syncPeerList()
      }

      pc.onconnectionstatechange = () => {
        if (cancelled || peersRef.current.get(peerId) !== entry) return
        if (pc.connectionState === 'failed') {
          entry.stream = null
          if (isOfferer(myKey, peerId)) {
            rebuildPeer(peerId)
          } else {
            // The callee resets its side and asks the offerer for a fresh
            // handshake, so a one-sided failure can still recover.
            rebuildPeer(peerId)
            sendSignal('restart', { to: peerId })
          }
        } else if (pc.connectionState === 'connected') {
          syncPeerList()
        }
      }

      peersRef.current.set(peerId, entry)
      return entry
    }

    function ensurePeer(peerId) {
      return peersRef.current.get(peerId) || createPeer(peerId)
    }

    async function makeOffer(peerId) {
      const entry = peersRef.current.get(peerId)
      if (!entry || entry.makingOffer) return
      const pc = entry.pc
      if (pc.signalingState !== 'stable') return
      entry.makingOffer = true
      try {
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        entry.lastOfferAt = Date.now()
        sendSignal('offer', {
          to: peerId,
          sdp: serializeDescription(pc.localDescription)
        })
      } catch (err) {
        /* the retry timer will try again */
      } finally {
        entry.makingOffer = false
      }
    }

    function rebuildPeer(peerId) {
      const entry = peersRef.current.get(peerId)
      if (!entry) return
      const meta = entry.meta
      const remoteSession = entry.remoteSession
      closeEntry(entry)
      peersRef.current.delete(peerId)
      const fresh = createPeer(peerId)
      fresh.meta = meta
      fresh.remoteSession = remoteSession
      setStatus('connecting')
      if (isOfferer(myKey, peerId)) makeOffer(peerId)
      syncPeerList()
    }

    async function flushCandidates(entry) {
      const pc = entry.pc
      if (!pc.remoteDescription) return
      const queued = entry.pending
      entry.pending = []
      for (const candidate of queued) {
        try {
          await pc.addIceCandidate(candidate)
        } catch {
          /* a stale candidate is harmless */
        }
      }
    }

    function handlePresence() {
      if (cancelled) return
      const channel = channelRef.current
      if (!channel) return

      const state = channel.presenceState() || {}
      const members = []

      for (const [presenceKey, metas] of Object.entries(state)) {
        const meta = metas?.[metas.length - 1] || {}
        members.push({
          id: presenceKey,
          name: meta.name || 'Musician',
          swatch: meta.swatch || '',
          joinedAt: Number(meta.joinedAt) || 0,
          muted: !!meta.muted,
          voiceMode: !!meta.voiceMode,
          session: String(meta.session || '')
        })
      }

      members.sort(sortMembers)

      // Our own presence may not have landed yet on the first sync. Do not
      // interpret that as being unseated.
      const selfSeated = members.some((member) => member.id === myKey)
      if (!selfSeated) {
        setMemberCount(Math.max(1, Math.min(members.length + 1, JAM_MAX_MEMBERS)))
        return
      }

      // Capacity is enforced from the same presence snapshot on every
      // client, so the newest arrival is the one who steps out.
      const seated = members.slice(0, JAM_MAX_MEMBERS)
      const allowed = new Set(seated.map((member) => member.id))
      allowedRef.current = allowed
      setMemberCount(Math.max(1, Math.min(members.length, JAM_MAX_MEMBERS)))

      if (!allowed.has(myKey)) {
        if (!fullNotifiedRef.current) {
          fullNotifiedRef.current = true
          onRoomFullRef.current?.()
        }
        return
      }

      // Drop connections to anyone who is not in the room's first five.
      for (const [id, entry] of peersRef.current) {
        if (!allowed.has(id)) {
          closeEntry(entry)
          peersRef.current.delete(id)
        }
      }

      for (const member of seated) {
        if (member.id === myKey) continue
        const entry = ensurePeer(member.id)
        const rejoined =
          !!entry.remoteSession &&
          !!member.session &&
          entry.remoteSession !== member.session

        entry.meta = member

        if (rejoined) {
          // The other side reloaded or restarted its hook. Drop the stale
          // connection: the offerer immediately re-offers, the callee waits
          // for that fresh offer.
          entry.remoteSession = member.session
          rebuildPeer(member.id)
          const fresh = ensurePeer(member.id)
          fresh.meta = member
          fresh.remoteSession = member.session
          continue
        }

        if (!entry.remoteSession) entry.remoteSession = member.session
        if (!entry.pc.remoteDescription && entry.pc.signalingState === 'stable') {
          if (isOfferer(myKey, member.id)) makeOffer(member.id)
        }
      }

      syncPeerList()
    }

    async function handleSignal(payload) {
      if (cancelled || !payload) return
      const from = peerKey(payload.from)
      if (!from || from === myKey) return
      if (payload.to && peerKey(payload.to) !== myKey) return
      if (!allowedRef.current.has(from)) return

      const entry = ensurePeer(from)
      const pc = entry.pc

      try {
        if (payload.type === 'offer') {
          if (pc.signalingState !== 'stable') {
            await pc.setLocalDescription({ type: 'rollback' })
          }
          await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
          await flushCandidates(entry)
          const answer = await pc.createAnswer()
          await pc.setLocalDescription(answer)
          sendSignal('answer', {
            to: from,
            sdp: serializeDescription(pc.localDescription)
          })
        } else if (payload.type === 'answer') {
          if (pc.signalingState === 'have-local-offer') {
            await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp))
            await flushCandidates(entry)
          }
        } else if (payload.type === 'restart') {
          const current = peersRef.current.get(from)
          if (
            isOfferer(myKey, from) &&
            current &&
            current.pc.connectionState !== 'connected'
          ) {
            rebuildPeer(from)
          }
        } else if (payload.type === 'ice') {
          if (!payload.candidate) return
          if (pc.remoteDescription) {
            try {
              await pc.addIceCandidate(payload.candidate)
            } catch {
              /* stale candidate */
            }
          } else {
            entry.pending.push(payload.candidate)
          }
        }
      } catch (err) {
        // ignore; retry timer will recover
      }
    }

    function retryConnections() {
      if (cancelled) return
      for (const [peerId, entry] of peersRef.current) {
        const pc = entry.pc
        if (pc.connectionState === 'disconnected' && !entry.disconnectedAt) {
          entry.disconnectedAt = Date.now()
        } else if (pc.connectionState !== 'disconnected') {
          entry.disconnectedAt = 0
        }

        const stalledDisconnected =
          pc.connectionState === 'disconnected' &&
          Date.now() - entry.disconnectedAt > 6000

        if (isOfferer(myKey, peerId)) {
          if (pc.connectionState === 'failed' || stalledDisconnected) {
            rebuildPeer(peerId)
            continue
          }
          if (!pc.remoteDescription) {
            if (pc.signalingState === 'stable') makeOffer(peerId)
          } else if (
            pc.signalingState === 'have-local-offer' &&
            Date.now() - entry.lastOfferAt > 7000
          ) {
            pc.setLocalDescription({ type: 'rollback' })
              .then(() => makeOffer(peerId))
              .catch(() => {})
          }
        } else if (
          pc.connectionState === 'failed' ||
          stalledDisconnected ||
          (Date.now() - entry.createdAt > 9000 && !pc.remoteDescription)
        ) {
          // Callee side: reset and ask the offerer for a new handshake.
          rebuildPeer(peerId)
          sendSignal('restart', { to: peerId })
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

        localStreamRef.current = stream
        setLocalStream(stream)

        const channel = supabase.channel(`jam-room-${roomId}`, {
          config: {
            presence: { key: myKey },
            broadcast: { self: false }
          }
        })
        channelRef.current = channel

        channel
          .on('broadcast', { event: 'signal' }, ({ payload }) => {
            handleSignal(payload)
          })
          .on('presence', { event: 'sync' }, handlePresence)
          .on('presence', { event: 'join' }, handlePresence)
          .on('presence', { event: 'leave' }, handlePresence)
          .subscribe((subscribeStatus) => {
            if (cancelled) return
            if (subscribeStatus === 'SUBSCRIBED') {
              trackSelf()
              setStatus('waiting')
              if (!pingTimer) {
                pingTimer = setInterval(() => {
                  retryConnections()
                }, 3000)
              }
            } else if (
              subscribeStatus === 'CHANNEL_ERROR' ||
              subscribeStatus === 'TIMED_OUT'
            ) {
              setStatus('error')
              setError(
                'Could not reach the JamMeet room. Check your internet connection and try again.'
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
      trackSelfRef.current = () => {}
      if (pingTimer) {
        clearInterval(pingTimer)
        pingTimer = null
      }
      for (const entry of peersRef.current.values()) closeEntry(entry)
      peersRef.current.clear()
      allowedRef.current = new Set()
      const channel = channelRef.current
      channelRef.current = null
      if (channel) supabase.removeChannel(channel)
      const stream = localStreamRef.current
      localStreamRef.current = null
      if (stream) stream.getTracks().forEach((track) => track.stop())
      setLocalStream(null)
      setPeers([])
      setMemberCount(1)
    }
    // mediaConstraints is a stable module-level object for JamMeet.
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
    trackSelfRef.current()
  }, [])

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
        for (const entry of peersRef.current.values()) {
          const sender = entry.pc
            .getSenders()
            .find((item) => item.track === track)
          if (sender) await sender.replaceTrack(nextTrack)
        }
        stream.removeTrack(track)
        stream.addTrack(nextTrack)
        track.stop()
      } catch (err) {
        setError(describeMediaError(err))
        return
      }
    }
    voiceModeRef.current = enabled
    setVoiceMode(enabled)
    trackSelfRef.current()
  }, [])

  return {
    status,
    error,
    localStream,
    peers,
    memberCount,
    muted,
    voiceMode,
    retry,
    toggleAudio,
    setVoiceMode: setVoiceModeEnabled
  }
}
