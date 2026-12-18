import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import {
  ArrowLeft,
  Check,
  Copy,
  Headphones,
  Link2,
  Loader2,
  Mic,
  MicOff,
  Music2,
  PhoneOff,
  Radio,
  Search,
  ShieldCheck,
  Sparkles,
  Users,
  Volume2,
  X
} from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { JAMMEET_CONSTRAINTS, JAM_MAX_MEMBERS } from '../hooks/usePeerSession'
import { useJamMesh } from '../hooks/useJamMesh'
import { useJamLobby } from '../hooks/useJamLobby'
import { useAudioLevel } from '../hooks/useAudioLevel'
import { initials } from '../lib/videoCalls'
import { publicBaseUrl } from '../lib/appLinks'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

function makeRoomId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
    const random = (Math.random() * 16) | 0
    const value = char === 'x' ? random : (random & 0x3) | 0x8
    return value.toString(16)
  })
}

function parseRoomInput(value) {
  const raw = String(value || '').trim()
  if (!raw) return ''
  try {
    const url = new URL(raw)
    const fromQuery = url.searchParams.get('room')
    if (fromQuery) return fromQuery.trim()
  } catch {
    /* not a full URL */
  }
  return raw
}

function initialRoomFromUrl(searchParams) {
  const parsed = parseRoomInput(searchParams.get('room') || '')
  return UUID_RE.test(parsed) ? parsed.toLowerCase() : ''
}

// Remember when this tab joined a room so a reload keeps the same seat
// instead of looking like the newest arrival (which would be re-matched).
function readStoredJoinedAt(roomId) {
  if (!roomId) return Date.now()
  try {
    const stored = Number(sessionStorage.getItem(`jammeet-joined:${roomId}`))
    if (stored > 0 && stored <= Date.now()) return stored
  } catch {
    /* storage may be unavailable */
  }
  return Date.now()
}

function storeJoinedAt(roomId, joinedAt) {
  if (!roomId || !joinedAt) return
  try {
    sessionStorage.setItem(`jammeet-joined:${roomId}`, String(joinedAt))
  } catch {
    /* storage may be unavailable */
  }
}

// One remote musician: draws a reactive ring and plays their audio.
function JamRemotePeer({ peer, retryPlay, onBlocked }) {
  const audioRef = useRef(null)
  const level = useAudioLevel(peer.stream)
  const hasAudio = !!peer.stream
  const statusCopy = peer.muted
    ? 'Muted'
    : peer.voiceMode
      ? 'Voice mode'
      : hasAudio
        ? level > 0.06
          ? 'Playing'
          : 'Connected'
        : 'Connecting…'

  useEffect(() => {
    const el = audioRef.current
    if (!el) return
    el.srcObject = peer.stream || null
    if (!peer.stream) return
    el.play()
      .then(() => onBlocked?.(peer.id, false))
      .catch(() => onBlocked?.(peer.id, true))
  }, [peer.stream, retryPlay, peer.id, onBlocked])

  return (
    <div className="jm-ring-wrap">
      <div
        className={`jm-ring${hasAudio ? ' is-live' : ''}`}
        style={{ transform: `scale(${1 + (hasAudio ? level : 0.05) * 0.3})` }}
      >
        <span
          className="vc-admin-person__avatar jm-ring__avatar"
          style={peer.swatch ? { background: peer.swatch } : undefined}
        >
          {initials(peer.name || 'Musician')}
        </span>
      </div>
      <strong>{peer.name || 'Musician'}</strong>
      <em>{statusCopy}</em>
      <audio ref={audioRef} autoPlay playsInline />
    </div>
  )
}

export default function JamMeet() {
  const navigate = useNavigate()
  const { profile } = useApp()
  const [searchParams, setSearchParams] = useSearchParams()

  const [startRoom] = useState(() => initialRoomFromUrl(searchParams))
  const [mode, setMode] = useState(startRoom ? 'room' : 'lobby')
  const [roomId, setRoomId] = useState(startRoom)
  const [roomPrivate, setRoomPrivate] = useState(!!startRoom)
  const [joinedAt, setJoinedAt] = useState(() =>
    startRoom ? readStoredJoinedAt(startRoom) : Date.now()
  )
  const [notice, setNotice] = useState('')
  const [joinInput, setJoinInput] = useState(startRoom)
  const [joinError, setJoinError] = useState('')
  const [copied, setCopied] = useState(false)
  const [retryPlay, setRetryPlay] = useState(0)
  const [blockedPeers, setBlockedPeers] = useState([])

  const copyTimer = useRef(null)
  const roomsRef = useRef([])

  const { rooms, ready: lobbyReady } = useJamLobby({
    userId: profile?.id,
    active: !!profile?.id,
    roomId: mode === 'room' ? roomId : '',
    joinedAt,
    isPrivate: mode === 'room' ? roomPrivate : false
  })
  roomsRef.current = rooms

  const mesh = useJamMesh({
    roomId: mode === 'room' ? roomId : '',
    userId: profile?.id,
    name: profile?.name,
    swatch: profile?.swatch,
    joinedAt,
    active: mode === 'room' && !!roomId && !!profile?.id,
    mediaConstraints: JAMMEET_CONSTRAINTS,
    onRoomFull: () => {
      setNotice('That jam filled up. Finding you another room…')
      setMode('searching')
      setRoomId('')
      setRoomPrivate(false)
      setJoinedAt(Date.now())
      setSearchParams({}, { replace: true })
    }
  })

  const localLevel = useAudioLevel(mesh.localStream)
  const shareLink = useMemo(() => {
    if (!roomId) return ''
    try {
      const base = publicBaseUrl()
      return base ? `${base}/jammeet?room=${roomId}` : ''
    } catch {
      return ''
    }
  }, [roomId])

  useEffect(() => {
    if (mode === 'room' && roomId) storeJoinedAt(roomId, joinedAt)
  }, [mode, roomId, joinedAt])

  useEffect(() => {
    return () => {
      if (copyTimer.current) clearTimeout(copyTimer.current)
    }
  }, [])

  const joinRoom = useCallback(
    (id, { privateRoom = false } = {}) => {
      const next = String(id || '').toLowerCase()
      if (!next) return
      setRoomId(next)
      setRoomPrivate(privateRoom)
      setJoinedAt(Date.now())
      setMode('room')
      setNotice('')
      setJoinError('')
      setJoinInput(next)
      setSearchParams({ room: next }, { replace: true })
    },
    [setSearchParams]
  )

  const leaveToLobby = useCallback(() => {
    setMode('lobby')
    setRoomId('')
    setRoomPrivate(false)
    setJoinedAt(Date.now())
    setCopied(false)
    setBlockedPeers([])
    setSearchParams({}, { replace: true })
  }, [setSearchParams])

  // "Jam now": look for a room that already has 1–4 musicians. If nobody
  // is around after a couple of seconds, open a room and let others find
  // it. This is the whole matchmaker — no queue table or server needed.
  useEffect(() => {
    if (mode !== 'searching' || !lobbyReady) return undefined

    let stopped = false
    const startedAt = Date.now()

    const attempt = () => {
      if (stopped) return
      const candidates = roomsRef.current.filter(
        (room) => !room.isPrivate && room.count >= 1 && room.count < JAM_MAX_MEMBERS
      )
      if (candidates.length) {
        const pick = candidates[Math.floor(Math.random() * candidates.length)]
        joinRoom(pick.roomId)
        return
      }
      if (Date.now() - startedAt > 2000) {
        joinRoom(makeRoomId())
      }
    }

    attempt()
    const timer = setInterval(attempt, 1200)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [mode, lobbyReady, joinRoom])

  // Two people who both opened an empty room at the same time should end
  // up together. The newer room merges into the older one, deterministically.
  useEffect(() => {
    if (mode !== 'room' || roomPrivate || mesh.peers.length > 0) return undefined

    const mine = rooms.find((room) => room.roomId === roomId)
    const myOldest = mine?.oldestJoinedAt || joinedAt

    const timer = setInterval(() => {
      const older = roomsRef.current
        .filter(
          (room) =>
            !room.isPrivate &&
            room.roomId !== roomId &&
            room.count >= 1 &&
            room.count < JAM_MAX_MEMBERS &&
            room.oldestJoinedAt < myOldest
        )
        .sort((a, b) => a.oldestJoinedAt - b.oldestJoinedAt)
      if (older.length) joinRoom(older[0].roomId)
    }, 2000)

    return () => clearInterval(timer)
  }, [mode, roomPrivate, roomId, mesh.peers.length, rooms, joinedAt, joinRoom])

  const markBlocked = useCallback((peerId, blocked) => {
    setBlockedPeers((current) => {
      const has = current.includes(peerId)
      if (blocked === has) return current
      return blocked ? [...current, peerId] : current.filter((id) => id !== peerId)
    })
  }, [])

  const copyText = useCallback(async (text) => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      if (copyTimer.current) clearTimeout(copyTimer.current)
      copyTimer.current = setTimeout(() => setCopied(false), 2200)
    } catch {
      /* Clipboard may be unavailable; the code is still visible. */
    }
  }, [])

  function handleJoin(event) {
    event.preventDefault()
    const parsed = parseRoomInput(joinInput)
    if (!UUID_RE.test(parsed)) {
      setJoinError('Enter a valid JamMeet room code or paste the full invite link.')
      return
    }
    joinRoom(parsed, { privateRoom: true })
  }

  const memberTotal = mode === 'room' ? mesh.memberCount : 0
  const statusCopy =
    mesh.status === 'acquiring'
      ? 'Starting your microphone…'
      : mesh.status === 'connecting'
        ? 'Connecting to the room…'
        : mesh.status === 'connected'
          ? `${memberTotal} musician${memberTotal === 1 ? '' : 's'} live · peer-to-peer audio`
          : memberTotal > 1
            ? 'Connecting to the room…'
            : 'Waiting for more musicians…'

  return (
    <div className="app-screen cb-page jm-page">
      <div className="cb-page-head">
        <button
          type="button"
          className="btn btn-ghost"
          onClick={() => (mode === 'room' ? leaveToLobby() : navigate(-1))}
          aria-label="Back"
          style={{ padding: 6 }}
        >
          <ArrowLeft size={22} />
        </button>
        <div className="cb-page-head__title">
          <span className="eyebrow">Audio Rooms</span>
          <h1>JamMeet</h1>
        </div>
        {mode === 'room' && (
          <span className={`jm-live-pill${mesh.status === 'connected' ? ' is-live' : ''}`}>
            <span className="jm-live-pill__dot" />
            {mesh.status === 'connected' ? 'Live' : 'Waiting'}
          </span>
        )}
      </div>

      {notice && mode !== 'room' && (
        <div className="jm-notice" role="status">
          <Search size={15} />
          <span>{notice}</span>
        </div>
      )}

      {mode === 'lobby' && (
        <>
          <p className="cb-page-lead">
            Get matched with other musicians for a live audio jam. Rooms hold
            2–5 people, run directly between your devices, and are never
            recorded.
          </p>

          <section className="jm-card jm-card--hero">
            <div className="jm-card__icon">
              <Users size={24} />
            </div>
            <h2>Find a jam</h2>
            <p>
              One tap drops you into a room with random musicians who are also
              looking. More people can join until the room reaches five.
              Headphones recommended.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={() => {
                setNotice('')
                setMode('searching')
                setSearchParams({}, { replace: true })
              }}
              disabled={!profile?.id || !lobbyReady}
            >
              <Sparkles size={16} /> Jam now
            </button>
            {!profile?.id && <p className="form-error">Sign in to join JamMeet.</p>}
            {profile?.id && !lobbyReady && (
              <p className="jm-hint">
                <Loader2 size={13} className="cb-spin" /> Connecting to the
                JamMeet lobby…
              </p>
            )}
          </section>

          <div className="jm-lobby">
            <section className="jm-card">
              <div className="jm-card__icon">
                <Music2 size={24} />
              </div>
              <h2>Private room</h2>
              <p>
                Open a room and share the invite link with the musicians you
                want to jam with. Private rooms are skipped by random matching.
              </p>
              <button
                type="button"
                className="btn btn-outline btn-block"
                onClick={() => joinRoom(makeRoomId(), { privateRoom: true })}
                disabled={!profile?.id}
              >
                <Music2 size={16} /> Create private room
              </button>
            </section>

            <section className="jm-card">
              <div className="jm-card__icon">
                <Link2 size={24} />
              </div>
              <h2>Join a friend</h2>
              <p>Paste the room code or the invite link you received.</p>
              <form className="jm-form" onSubmit={handleJoin}>
                <input
                  value={joinInput}
                  onChange={(event) => {
                    setJoinInput(event.target.value)
                    setJoinError('')
                  }}
                  placeholder="Room code or invite link"
                  aria-label="JamMeet room code"
                />
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={!joinInput.trim() || !profile?.id}
                >
                  Join
                </button>
              </form>
              {joinError && <p className="form-error">{joinError}</p>}
            </section>
          </div>

          <div className="vc-info-card vc-info-card--compliance">
            <ShieldCheck size={18} />
            <div>
              <strong>Live-only audio rooms for 2–5 musicians</strong>
              <p>
                JamMeet is never recorded or replayed. Random matching only
                connects you to people who are also looking right now. Use
                headphones to avoid feedback, and keep it respectful.
              </p>
            </div>
          </div>
        </>
      )}

      {mode === 'searching' && (
        <section className="jm-search">
          <div className="jm-search__pulse">
            <Search size={30} />
          </div>
          <h2>Finding musicians…</h2>
          <p>
            Looking for an open jam room with 1–4 other people. If nobody is
            around, we’ll open a room you can share.
          </p>
          <div className="jm-search__bars" aria-hidden="true">
            <span />
            <span />
            <span />
          </div>
          <button
            type="button"
            className="btn btn-outline"
            onClick={() => {
              setNotice('')
              leaveToLobby()
            }}
          >
            <X size={16} /> Cancel
          </button>
        </section>
      )}

      {mode === 'room' && (
        <section className="jm-room">
          <div className="jm-room__top">
            <span
              className={`vc-room__connection${mesh.peers.length > 0 ? ' is-connected' : ''}`}
            >
              <Radio size={13} />
              {statusCopy}
            </span>
            <span className="jm-room__meta">
              <span className="jm-seats">
                <Users size={12} /> {memberTotal} / {JAM_MAX_MEMBERS}
              </span>
              <span className="jm-code">
                <code>{roomId}</code>
                <button
                  type="button"
                  className="btn btn-ghost jm-code__copy"
                  onClick={() => copyText(shareLink || roomId)}
                  aria-label={shareLink ? 'Copy invite link' : 'Copy room code'}
                >
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                </button>
              </span>
            </span>
          </div>

          <div className="jm-stage jm-stage--group">
            <div className="jm-ring-wrap">
              <div
                className="jm-ring is-self"
                style={{ transform: `scale(${1 + localLevel * 0.3})` }}
              >
                <span
                  className="vc-admin-person__avatar jm-ring__avatar"
                  style={{ background: profile?.swatch || '#c1443c' }}
                >
                  {initials(profile?.name || 'You')}
                </span>
              </div>
              <strong>{profile?.name || 'You'}</strong>
              <em>
                {mesh.muted ? 'Muted' : mesh.voiceMode ? 'Voice mode' : 'Music mode'}
              </em>
            </div>

            {mesh.peers.map((peer) => (
              <JamRemotePeer
                key={peer.id}
                peer={peer}
                retryPlay={retryPlay}
                onBlocked={markBlocked}
              />
            ))}

            {mesh.peers.length === 0 && mesh.status !== 'error' && (
              <div className="jm-waiting">
                <Music2 size={20} />
                <strong>Room is open</strong>
                <span>
                  {roomPrivate
                    ? 'Share the link to invite musicians.'
                    : 'More musicians can drop in until the room is full.'}
                </span>
              </div>
            )}

            {mesh.status === 'error' && (
              <div className="jm-error">
                <strong>Could not connect</strong>
                <p>{mesh.error}</p>
                <button type="button" className="btn btn-primary" onClick={mesh.retry}>
                  Try again
                </button>
              </div>
            )}
          </div>

          {blockedPeers.length > 0 && (
            <button
              type="button"
              className="btn btn-outline jm-sound"
              onClick={() => {
                setBlockedPeers([])
                setRetryPlay((value) => value + 1)
              }}
            >
              <Volume2 size={16} /> Tap to enable sound
            </button>
          )}

          <div className="jm-controls">
            <button
              type="button"
              className={`vc-ctrl${mesh.muted ? ' is-off' : ''}`}
              onClick={mesh.toggleAudio}
              disabled={mesh.status === 'error' || !mesh.localStream}
            >
              {mesh.muted ? <MicOff size={21} /> : <Mic size={21} />}
              <span>{mesh.muted ? 'Unmute' : 'Mute'}</span>
            </button>
            <button
              type="button"
              className={`vc-ctrl${mesh.voiceMode ? ' is-on' : ''}`}
              onClick={() => mesh.setVoiceMode(!mesh.voiceMode)}
              disabled={mesh.status === 'error' || !mesh.localStream}
            >
              <Headphones size={21} />
              <span>Voice Mode</span>
            </button>
            <button type="button" className="vc-ctrl" onClick={leaveToLobby}>
              <PhoneOff size={21} />
              <span>Leave</span>
            </button>
          </div>

          <div className="jm-share">
            <div>
              <strong>Invite another musician</strong>
              <p>
                {shareLink
                  ? 'Send this link. It opens this room and marks it invite-only.'
                  : 'Copy the room code and send it in a chat. Invite links need a public web URL.'}
              </p>
            </div>
            <button
              type="button"
              className="btn btn-outline"
              onClick={() => copyText(shareLink || roomId)}
            >
              {copied ? <Check size={15} /> : <Copy size={15} />}
              {shareLink ? 'Copy invite link' : 'Copy room code'}
            </button>
          </div>

          <div className="vc-room__badges">
            <span><ShieldCheck size={13} /> Live-only · never recorded</span>
            <span><Users size={13} /> 2–5 musicians</span>
            <span><Music2 size={13} /> Music-first audio</span>
          </div>

          {mesh.status === 'acquiring' && (
            <p className="vc-room__hint">
              <Loader2 size={13} className="cb-spin" /> Allow microphone access
              when prompted.
            </p>
          )}
        </section>
      )}
    </div>
  )
}
