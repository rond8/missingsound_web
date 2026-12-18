import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useParams, useNavigate } from 'react-router-dom'
import { ArrowLeft, Send, MoreVertical, ShieldAlert, UserMinus, Mic, Square } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient.js'
import AvatarCircle from '../components/AvatarCircle.jsx'
import MessageReactions from '../components/MessageReactions.jsx'

async function resolveVoiceUrls(messages) {
  return Promise.all((messages || []).map(async (message) => {
    if (!message.audio_path) return message
    const { data, error } = await supabase.storage.from('chat-voice').createSignedUrl(message.audio_path, 60 * 60 * 24 * 7)
    return { ...message, audioUrl: error ? null : data?.signedUrl || null }
  }))
}

export default function Chat() {
  const { id } = useParams()
  const { matches, session, sendMessage, sendVoiceMessage, unmatch, blockUser, fetchMessageReactions, toggleMessageReaction } = useApp()
  const [text, setText] = useState('')
  const [thread, setThread] = useState([])
  const [reactionsMap, setReactionsMap] = useState({})
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [recording, setRecording] = useState(false)
  const [recordingSeconds, setRecordingSeconds] = useState(0)
  const [voiceError, setVoiceError] = useState('')
  const [showMenu, setShowMenu] = useState(false)
  const bottomRef = useRef(null)
  const recorderRef = useRef(null)
  const mediaStreamRef = useRef(null)
  const audioChunksRef = useRef([])
  const recordingStartedAtRef = useRef(0)
  const myId = session?.user?.id

  const match = matches.find((m) => m.id === id)

  useEffect(() => () => {
    if (recorderRef.current?.state === 'recording') {
      recorderRef.current.onstop = null
      recorderRef.current.stop()
    }
    mediaStreamRef.current?.getTracks().forEach((track) => track.stop())
  }, [])

  useEffect(() => {
    if (!recording) return undefined
    const timer = setInterval(() => {
      const seconds = Math.floor((Date.now() - recordingStartedAtRef.current) / 1000)
      setRecordingSeconds(seconds)
      if (seconds >= 120 && recorderRef.current?.state === 'recording') recorderRef.current.stop()
    }, 250)
    return () => clearInterval(timer)
  }, [recording])

  useEffect(() => {
    if (!id) return
    let cancelled = false
    setLoading(true)
    supabase
      .from('messages')
      .select('*')
      .eq('match_id', id)
      .order('created_at', { ascending: true })
      .then(async ({ data, error }) => {
        if (cancelled) return
        if (error) console.error('Failed to load messages', error)
        setThread(await resolveVoiceUrls(data || []))
        setLoading(false)
      })

    const channel = supabase
      .channel(`messages:${id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'messages', filter: `match_id=eq.${id}` },
        async (payload) => {
          const [message] = await resolveVoiceUrls([payload.new])
          setThread((prev) => (prev.some((m) => m.id === message.id) ? prev : [...prev, message]))
        }
      )
      .subscribe()

    return () => {
      cancelled = true
      supabase.removeChannel(channel)
    }
  }, [id])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [thread.length])

  // Load reactions for visible messages
  useEffect(() => {
    if (thread.length === 0) return
    fetchMessageReactions(thread.map((m) => m.id)).then(setReactionsMap)
  }, [thread.map((m) => m.id).join(',')])

  // Live reaction updates
  useEffect(() => {
    if (!id) return
    const channel = supabase
      .channel(`reactions:${id}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'message_reactions' },
        (payload) => {
          setReactionsMap((prev) => {
            if (!thread.some((m) => m.id === payload.new.message_id)) return prev
            const list = prev[payload.new.message_id] || []
            if (list.some((r) => r.user_id === payload.new.user_id && r.emoji === payload.new.emoji)) return prev
            return { ...prev, [payload.new.message_id]: [...list, payload.new] }
          })
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'message_reactions' },
        (payload) => {
          const old = payload.old
          if (!old?.message_id) {
            fetchMessageReactions(thread.map((m) => m.id)).then(setReactionsMap)
            return
          }
          setReactionsMap((prev) => ({
            ...prev,
            [old.message_id]: (prev[old.message_id] || []).filter(
              (r) => !(r.user_id === old.user_id && r.emoji === old.emoji)
            )
          }))
        }
      )
      .subscribe()
    return () => {
      supabase.removeChannel(channel)
    }
  }, [id, thread.map((m) => m.id).join(',')])

  async function handleToggleReaction(messageId, emoji, hasReacted) {
    setReactionsMap((prev) => {
      const list = prev[messageId] || []
      if (hasReacted) {
        return { ...prev, [messageId]: list.filter((r) => !(r.user_id === myId && r.emoji === emoji)) }
      }
      return { ...prev, [messageId]: [...list, { message_id: messageId, user_id: myId, emoji }] }
    })
    await toggleMessageReaction(messageId, emoji, hasReacted)
  }

  if (!match) {
    return loading ? null : <Navigate to="/matches" replace />
  }

  const musician = match.otherProfile
  const navigate = useNavigate()

  async function handleUnmatch() {
    if (window.confirm(`Unmatch with ${musician.name}? You won't be able to message each other.`)) {
      const res = await unmatch(id)
      if (res.success) navigate('/matches')
      else alert(res.error)
    }
  }

  async function handleBlock() {
    if (window.confirm(`Block ${musician.name}? This will unmatch you and hide them from your discovery.`)) {
      const res = await blockUser(musician.id)
      if (res.success) navigate('/matches')
      else alert(res.error)
    }
  }

  function handleSend(e) {
    e.preventDefault()
    const trimmed = text.trim()
    if (!trimmed || sending) return
    setSending(true)
    setText('')
    Promise.resolve(sendMessage(id, trimmed)).finally(() => setSending(false))
  }

  async function startRecording() {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setVoiceError('Voice recording is not supported on this device or browser.')
      return
    }
    setVoiceError('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      mediaStreamRef.current = stream
      const preferredType = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'].find((mime) => MediaRecorder.isTypeSupported?.(mime))
      const recorder = preferredType ? new MediaRecorder(stream, { mimeType: preferredType }) : new MediaRecorder(stream)
      audioChunksRef.current = []
      recordingStartedAtRef.current = Date.now()
      recorder.ondataavailable = (event) => {
        if (event.data?.size) audioChunksRef.current.push(event.data)
      }
      recorder.onstop = async () => {
        stream.getTracks().forEach((track) => track.stop())
        mediaStreamRef.current = null
        setRecording(false)
        const duration = (Date.now() - recordingStartedAtRef.current) / 1000
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType || 'audio/webm' })
        audioChunksRef.current = []
        if (blob.size < 1000) {
          setVoiceError('That recording was too short. Hold the mic a little longer and try again.')
          return
        }
        setSending(true)
        const result = await sendVoiceMessage(id, blob, duration)
        setSending(false)
        if (result?.error) setVoiceError(`Could not send voice message: ${result.error}`)
      }
      recorder.onerror = () => setVoiceError('Recording failed. Check microphone access and try again.')
      recorderRef.current = recorder
      recorder.start()
      setRecordingSeconds(0)
      setRecording(true)
    } catch (error) {
      setVoiceError(error?.name === 'NotAllowedError' ? 'Allow microphone access to record a voice message.' : 'Could not start recording. Check microphone access and try again.')
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop())
      mediaStreamRef.current = null
    }
  }

  function stopRecording() {
    if (recorderRef.current?.state === 'recording') recorderRef.current.stop()
  }

  return (
    <div className="app-screen" style={{ display: 'flex', flexDirection: 'column' }}>
      <div className="chat-header" style={{ position: 'relative' }}>
        <Link to="/matches" className="back-link">
          <ArrowLeft size={16} />
        </Link>
        <div
          onClick={() => navigate(`/profile/${musician.id}`)}
          style={{ display: 'flex', alignItems: 'center', gap: 12, cursor: 'pointer', flex: 1 }}
        >
          <AvatarCircle url={musician.avatarUrl} name={musician.name} swatch={musician.swatch} />
          <div>
            <div className="match-row-name">{musician.name}</div>
            <div className="field-hint">
              {musician.instruments?.join(', ')} &middot; {musician.location}
            </div>
          </div>
        </div>

        <button
          className="btn-ghost"
          onClick={() => setShowMenu(!showMenu)}
          style={{ padding: 8, color: 'var(--ink-soft)' }}
        >
          <MoreVertical size={20} />
        </button>

        {showMenu && (
          <div style={{
            position: 'absolute',
            top: 50,
            right: 0,
            background: 'var(--bg-elevated)',
            border: '1px solid var(--line)',
            borderRadius: 8,
            boxShadow: 'var(--shadow)',
            zIndex: 100,
            overflow: 'hidden',
            minWidth: 160
          }}>
            <button
              onClick={handleUnmatch}
              style={{
                width: '100%',
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                background: 'none',
                border: 'none',
                color: 'var(--paper)',
                fontSize: 14,
                textAlign: 'left',
                cursor: 'pointer'
              }}
            >
              <UserMinus size={16} /> Unmatch
            </button>
            <button
              onClick={handleBlock}
              style={{
                width: '100%',
                padding: '12px 16px',
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                background: 'none',
                border: 'none',
                color: 'var(--venue-red)',
                fontSize: 14,
                textAlign: 'left',
                cursor: 'pointer',
                borderTop: '1px solid var(--line)'
              }}
            >
              <ShieldAlert size={16} /> Block User
            </button>
          </div>
        )}
      </div>

      <div className="chat-thread">
        {loading &&
          [0, 1, 2].map((i) => (
            <div
              key={i}
              className={`bubble ${i % 2 === 0 ? 'them' : 'me'} skeleton`}
              style={{ width: `${50 + i * 10}%`, height: 34 }}
            />
          ))}
        {thread.length === 0 && !loading && (
          <p className="field-hint" style={{ textAlign: 'center', marginTop: 20 }}>
            You matched! Say hello.
          </p>
        )}
        {!loading &&
          thread.map((msg) => (
            <div key={msg.id} style={{ display: 'flex', flexDirection: 'column', alignItems: msg.sender_id === myId ? 'flex-end' : 'flex-start' }}>
              <div className={`bubble ${msg.sender_id === myId ? 'me' : 'them'}`}>
                {msg.audio_path ? (
                  <div style={{ minWidth: 220, maxWidth: 'min(68vw, 360px)' }}>
                    {msg.audioUrl ? <audio controls preload="metadata" src={msg.audioUrl} style={{ display: 'block', width: '100%', maxWidth: 300 }} aria-label="Voice message" /> : <small>Voice message unavailable</small>}
                    {msg.audio_duration ? <small style={{ display: 'block', opacity: 0.75, marginTop: 4 }}>{Math.floor(msg.audio_duration / 60)}:{String(msg.audio_duration % 60).padStart(2, '0')}</small> : null}
                  </div>
                ) : msg.text}
              </div>
              <MessageReactions
                reactions={reactionsMap[msg.id] || []}
                userId={myId}
                onToggle={(emoji, hasReacted) => handleToggleReaction(msg.id, emoji, hasReacted)}
              />
            </div>
          ))}
        <div ref={bottomRef} />
      </div>

      <form className="chat-input-row" onSubmit={handleSend}>
        <button type="button" className={`btn ${recording ? 'btn-primary' : 'btn-outline'}`} onClick={recording ? stopRecording : startRecording} disabled={sending} aria-label={recording ? 'Stop and send voice message' : 'Record voice message'} title={recording ? 'Stop and send voice message' : 'Record voice message'} style={{ width: 48, height: 48, flexShrink: 0, color: recording ? undefined : 'var(--amber)' }}>
          {recording ? <Square size={17} fill="currentColor" /> : <Mic size={19} />}
        </button>
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={recording ? `Recording… ${recordingSeconds}s (max 2 min)` : 'Write a message...'}
          aria-label="Message"
          disabled={recording}
        />
        <button
          type="submit"
          className="btn btn-primary btn-icon"
          aria-label="Send"
          disabled={sending || !text.trim()}
          style={{ width: 48, height: 48 }}
        >
          {sending ? <span className="spinner" /> : <Send size={18} />}
        </button>
      </form>
      {voiceError && <p role="alert" className="field-hint" style={{ color: 'var(--venue-red)', margin: '6px 0' }}>{voiceError}</p>}
    </div>
  )
}
