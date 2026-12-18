import { useState, useEffect, useRef, useMemo } from 'react'
import { useNavigate, useSearchParams, useParams } from 'react-router-dom'
import {
  Send,
  ChevronLeft,
  Reply,
  AtSign,
  User,
  UserPlus,
  MessageCircle,
  X
} from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'
import AvatarCircle from '../components/AvatarCircle.jsx'
import MessageReactions from '../components/MessageReactions.jsx'

export default function CommunityChat() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { userId: routeUserId } = useParams()
  const {
    userId,
    profile,
    fetchCommunityMessages,
    sendCommunityMessage,
    fetchCommunityReactions,
    toggleCommunityReaction,
    fetchDirectConversations,
    fetchDirectMessages,
    sendDirectMessage,
    markDirectMessagesRead
  } = useApp()

  const [messages, setMessages] = useState([])
  const [reactionsMap, setReactionsMap] = useState({})
  const [newMessage, setNewMessage] = useState('')
  const [loading, setLoading] = useState(true)
  const [sending, setSending] = useState(false)
  const [replyingTo, setReplyingTo] = useState(null) // { id, text, authorName }
  const [mentionedUsers, setMentionedUsers] = useState([]) // [{id, name}]
  const [mentionSearch, setMentionSearch] = useState('')
  const [mentionResults, setMentionResults] = useState([])
  const [mentionPickerOpen, setMentionPickerOpen] = useState(false)
  const [dmWith, setDmWith] = useState(null) // userId to open DM with
  const [dmMessages, setDmMessages] = useState([])
  const [dmOtherUser, setDmOtherUser] = useState(null)
  const [dmSending, setDmSending] = useState(false)
  const [newDmMessage, setNewDmMessage] = useState('')
  const scrollRef = useRef(null)
  const dmScrollRef = useRef(null)

  // All users for mention picker
  const [allUsers, setAllUsers] = useState([])

  useEffect(() => {
    loadMessages()
    loadUsers()

    const channel = supabase
      .channel('community_chat')
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'community_messages' },
        async (payload) => {
          const { data, error } = await supabase
            .from('community_messages')
            .select(`
              *,
              profiles(name, avatar_url, swatch, role),
              reply_to_msg:reply_to(*, profiles:profiles(name, avatar_url, swatch))
            `)
            .eq('id', payload.new.id)
            .single()

          if (data) {
            const msg = {
              ...data,
              author: {
                id: data.profiles.id,
                name: data.profiles.name,
                avatarUrl: data.profiles.avatar_url,
                swatch: data.profiles.swatch,
                role: data.profiles.role
              },
              replyTo: data.reply_to_msg
                ? {
                    id: data.reply_to_msg.id,
                    text: data.reply_to_msg.text,
                    author: {
                      id: data.reply_to_msg.profiles.id,
                      name: data.reply_to_msg.profiles.name,
                      avatarUrl: data.reply_to_msg.profiles.avatar_url,
                      swatch: data.reply_to_msg.profiles.swatch
                    }
                  }
                : null,
              mentions: data.mentions || []
            }
            setMessages((prev) => [...prev, msg])
          }
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [])

  // Auto-open DM from URL param (?dm=USER_ID or /dm/:id route)
  useEffect(() => {
    const dmParam = searchParams.get('dm') || routeUserId
    if (dmParam && !dmWith) {
      const user = allUsers.find((u) => u.id === dmParam)
      if (user) {
        setDmWith(user.id)
        setDmOtherUser(user)
        loadDmMessages()
      }
    }
  }, [searchParams, allUsers, userId, routeUserId])

  // Real-time DM channel
  useEffect(() => {
    if (!dmWith) return
    const channel = supabase
      .channel(`dm:${userId}:${dmWith}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'direct_messages' },
        async (payload) => {
          const { data } = await supabase
            .from('direct_messages')
            .select('*, profiles(name, avatar_url, swatch)')
            .eq('id', payload.new.id)
            .single()
          if (data) {
            const msg = {
              ...data,
              author: {
                id: data.profiles.id,
                name: data.profiles.name,
                avatarUrl: data.profiles.avatar_url,
                swatch: data.profiles.swatch
              },
              isMe: data.sender_id === userId
            }
            setDmMessages((prev) => [...prev, msg])
          }
        }
      )
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [dmWith, userId])

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  useEffect(() => {
    if (dmScrollRef.current) {
      dmScrollRef.current.scrollTop = dmScrollRef.current.scrollHeight
    }
  }, [dmMessages])

  async function loadMessages() {
    setLoading(true)
    const data = await fetchCommunityMessages()
    setMessages(data)
    setLoading(false)
  }

  async function loadUsers() {
    const { data } = await supabase
      .from('profiles')
      .select('id, name, avatar_url, swatch')
      .neq('id', userId)
      .order('name')
    if (data) setAllUsers(data)
  }

  useEffect(() => {
    if (messages.length === 0) return
    fetchCommunityReactions(messages.map((m) => m.id)).then(setReactionsMap)
  }, [messages.map((m) => m.id).join(',')])

  async function handleToggleReaction(messageId, emoji, hasReacted) {
    setReactionsMap((prev) => {
      const list = prev[messageId] || []
      if (hasReacted) {
        return { ...prev, [messageId]: list.filter((r) => !(r.user_id === userId && r.emoji === emoji)) }
      }
      return { ...prev, [messageId]: [...list, { message_id: messageId, user_id: userId, emoji }] }
    })
    await toggleCommunityReaction(messageId, emoji, hasReacted)
  }

  async function handleSend(e) {
    e.preventDefault()
    if (!newMessage.trim() || sending) return
    setSending(true)
    const res = await sendCommunityMessage({
      text: newMessage.trim(),
      replyTo: replyingTo?.id || null,
      mentions: mentionedUsers
    })
    if (res.success) {
      setNewMessage('')
      setReplyingTo(null)
      setMentionedUsers([])
      setMentionPickerOpen(false)
      setMentionSearch('')
      setMentionResults([])
    } else {
      alert(res.error)
    }
    setSending(false)
  }

  function replyToMessage(message) {
    setReplyingTo({
      id: message.id,
      text: message.text,
      authorName: message.author?.name || 'Someone'
    })
    setNewMessage('')
    setMentionedUsers([])
  }

  function cancelReply() {
    setReplyingTo(null)
  }

  function addMention(user) {
    if (mentionedUsers.some((m) => m.id === user.id)) return
    setMentionedUsers([...mentionedUsers, user])
    setMentionPickerOpen(false)
    setMentionSearch('')
    setMentionResults([])
  }

  function removeMention(id) {
    setMentionedUsers(mentionedUsers.filter((m) => m.id !== id))
  }

  function handleMentionSearch(e) {
    const val = e.target.value.toLowerCase()
    setMentionSearch(val)
    setMentionResults(
      allUsers.filter((u) => u.name.toLowerCase().includes(val)).slice(0, 8)
    )
  }

  function openDmWith(userIdTarget, name) {
    setDmWith(userIdTarget)
    setDmOtherUser({ id: userIdTarget, name })
    loadDmMessages()
  }

  async function loadDmMessages() {
    if (!dmWith) return
    const data = await fetchDirectMessages(dmWith)
    setDmMessages(data)
    await markDirectMessagesRead(dmWith)
  }

  async function handleDmSend(e) {
    e.preventDefault()
    if (!newDmMessage.trim() || dmSending || !dmWith) return
    setDmSending(true)
    const res = await sendDirectMessage(dmWith, newDmMessage.trim())
    if (res.success) {
      setNewDmMessage('')
      setDmMessages((prev) => [...prev, res.message])
    } else {
      alert(res.error)
    }
    setDmSending(false)
  }

  const mentionHighlightRegex = /@([\w]+)/g

  function renderMessageText(text) {
    // Bold @mentions visually
    return (
      <span>
        {text.split(mentionHighlightRegex).map((part, i) => {
          if (i % 2 === 0) return part
          const user = allUsers.find((u) => u.name === part)
          return (
            <span
              key={i}
              style={{
                color: '#F2A93B',
                fontWeight: 700,
                textDecoration: 'underline',
                cursor: 'pointer'
              }}
              onClick={() => navigate(`/profile/${user?.id}`)}
            >
              @{part}
            </span>
          )
        })}
      </span>
    )
  }

  // ---------- VIEW: Community Chat ----------
  if (!dmWith) {
    return (
      <div className="app-screen no-pad-bottom" style={{ height: 'calc(100dvh - 56px - 86px)', display: 'flex', flexDirection: 'column', padding: 0 }}>
        <div style={{ padding: '20px 20px 12px', borderBottom: '1px solid var(--line)', display: 'flex', alignItems: 'center', gap: 12, background: 'var(--bg)' }}>
          <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: 4 }}>
            <ChevronLeft size={24} />
          </button>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <h2 style={{ fontSize: 18, margin: 0 }}>Community Chat</h2>
              <div style={{ background: 'var(--amber)', width: 6, height: 6, borderRadius: '50%' }} />
            </div>
            <div style={{ fontSize: 11, opacity: 0.5 }}>Broadcast to everyone</div>
          </div>
          <button
            className="btn btn-outline"
            style={{ marginLeft: 'auto', padding: '6px 14px', fontSize: 12 }}
            onClick={() => fetchDirectConversations().then((convs) => {
              // Open first DM or show picker — for simplicity, navigate if only one
              if (convs.length === 1) {
                setDmWith(convs[0].partner.id)
                setDmOtherUser(convs[0].partner)
                loadDmMessages()
              } else {
                setDmWith('__picker__')
              }
            })}
          >
            Direct Messages
          </button>
        </div>

        {dmWith === '__picker__' && (
          <div style={{ flex: 1, padding: 20, overflowY: 'auto' }}>
            <h3 style={{ fontSize: 16, marginBottom: 12, fontWeight: 900 }}>Direct Messages</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {allUsers.map((u) => (
                <div
                  key={u.id}
                  onClick={() => {
                    setDmWith(u.id)
                    setDmOtherUser(u)
                    setDmWith(u.id)
                    loadDmMessages()
                  }}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: 14,
                    borderRadius: 14,
                    background: 'var(--bg-elevated)',
                    border: '1px solid var(--line)',
                    cursor: 'pointer'
                  }}
                >
                  <AvatarCircle url={u.avatarUrl} name={u.name} swatch={u.swatch} size={40} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: 14 }}>{u.name}</div>
                    <div style={{ fontSize: 11, opacity: 0.6 }}>Start a private conversation</div>
                  </div>
                  <MessageCircle size={16} color="var(--amber)" />
                </div>
              ))}
              {allUsers.length === 0 && <p className="field-hint">No users to message yet.</p>}
            </div>
          </div>
        )}

        <div
          ref={scrollRef}
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '20px',
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            scrollbarWidth: 'none'
          }}
        >
          {loading ? (
            <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}>
              <div className="spinner" style={{ width: 30, height: 30 }} />
            </div>
          ) : messages.length === 0 ? (
            <div className="empty-state" style={{ padding: 40 }}>
               <User size={40} style={{ opacity: 0.1, marginBottom: 12 }} />
               <p style={{ fontSize: 13, opacity: 0.5 }}>Start the conversation!</p>
            </div>
          ) : (
            messages.map((m) => {
              const isMe = m.sender_id === userId
              const isAdmin = m.author?.role === 'admin'
              const isMentioned = (m.mentions || []).includes(userId)

              return (
                <div
                  key={m.id}
                  style={{
                    alignSelf: isMe ? 'flex-end' : 'flex-start',
                    maxWidth: '85%',
                    display: 'flex',
                    gap: 8,
                    flexDirection: isMe ? 'row-reverse' : 'row'
                  }}
                >
                  {!isMe && (
                    <div onClick={() => navigate(`/profile/${m.sender_id}`)} style={{ cursor: 'pointer' }}>
                      <AvatarCircle url={m.author?.avatarUrl} name={m.author?.name} swatch={m.author?.swatch} size={32} />
                    </div>
                  )}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: isMe ? 'flex-end' : 'flex-start' }}>
                    {!isMe && (
                      <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 4, display: 'flex', alignItems: 'center', gap: 4 }}>
                        {m.author?.name}
                        {isAdmin && <span style={{ color: 'var(--amber)' }}><UserPlus size={10} /></span>}
                        {isMentioned && <span style={{ color: '#F2A93B', fontWeight: 800 }}><AtSign size={10} /></span>}
                      </div>
                    )}
                    {m.replyTo && (
                      <div style={{
                        fontSize: 11,
                        opacity: 0.6,
                        marginBottom: 6,
                        padding: '6px 10px',
                        borderRadius: 8,
                        background: 'rgba(255,255,255,0.05)',
                        maxWidth: '80%'
                      }}>
                        <span style={{ color: '#F2A93B', fontWeight: 700, marginRight: 6 }}>Replying to {m.replyTo.authorName}</span>
                        {m.replyTo.text}
                      </div>
                    )}
                    <div style={{
                      padding: '10px 14px',
                      borderRadius: 18,
                      borderBottomLeftRadius: !isMe ? 2 : 18,
                      borderBottomRightRadius: isMe ? 2 : 18,
                      background: isMe ? 'var(--amber)' : 'var(--bg-elevated)',
                      color: isMe ? '#000' : 'var(--paper)',
                      fontSize: 14,
                      lineHeight: 1.4,
                      boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                      border: isMe ? 'none' : '1px solid var(--line)',
                      position: 'relative'
                    }}>
                      {renderMessageText(m.text)}
                      {isMentioned && (
                        <span style={{
                          position: 'absolute',
                          top: -16,
                          right: isMe ? 8 : 'auto',
                          left: !isMe ? 8 : 'auto',
                          fontSize: 9,
                          fontWeight: 800,
                          color: '#F2A93B',
                          background: 'rgba(242,169,59,0.15)',
                          padding: '2px 6px',
                          borderRadius: 6
                        }}>You were mentioned</span>
                      )}
                    </div>
                    <MessageReactions
                      reactions={reactionsMap[m.id] || []}
                      userId={userId}
                      dark={!isMe}
                      onToggle={(emoji, hasReacted) => handleToggleReaction(m.id, emoji, hasReacted)}
                    />
                    <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
                      <span style={{ fontSize: 9, opacity: 0.3 }}>
                        {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                      {!isMe && (
                        <button
                          className="btn btn-ghost"
                          style={{ padding: 4, borderRadius: 6, fontSize: 10 }}
                          onClick={() => replyToMessage(m)}
                          title="Reply"
                        >
                          <Reply size={14} />
                        </button>
                      )}
                      {!isMe && (
                        <button
                          className="btn btn-ghost"
                          style={{ padding: 4, borderRadius: 6, fontSize: 10 }}
                          onClick={() => openDmWith(m.sender_id, m.author?.name)}
                          title="Message"
                        >
                          <User size={14} />
                        </button>
                      )}
                      {isMe && (
                        <button
                          className="btn btn-ghost"
                          style={{ padding: 4, borderRadius: 6, fontSize: 10, color: 'var(--venue-red)' }}
                          onClick={() => {
                            if (window.confirm('Delete this message?')) {
                              supabase.from('community_messages').delete().eq('id', m.id)
                              setMessages(messages.filter((x) => x.id !== m.id))
                            }
                          }}
                          title="Delete"
                        >
                          <X size={12} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Composer */}
        <form
          onSubmit={handleSend}
          style={{
            padding: '16px 20px',
            background: 'var(--bg-elevated)',
            borderTop: '1px solid var(--line)',
            display: 'flex',
            flexDirection: 'column',
            gap: 10
          }}
        >
          {replyingTo && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 12px',
                background: 'rgba(242,169,59,0.1)',
                borderRadius: 12,
                border: '1px solid rgba(242,169,59,0.25)'
              }}
            >
              <Reply size={14} style={{ color: '#F2A93B' }} />
              <div style={{ flex: 1, minWidth: 0, fontSize: 12 }}>
                <div style={{ fontWeight: 800, color: '#F2A93B', marginBottom: 2 }}>Replying to {replyingTo.authorName}</div>
                <div style={{ opacity: 0.8, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{replyingTo.text}</div>
              </div>
              <button type="button" className="btn btn-ghost" onClick={cancelReply} style={{ padding: 4, color: 'var(--venue-red)' }}>
                <X size={14} />
              </button>
            </div>
          )}
          {mentionedUsers.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 11, color: '#F2A93B', fontWeight: 800 }}>Mentioning:</span>
              {mentionedUsers.map((u) => (
                <span
                  key={u.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 4,
                    background: 'rgba(242,169,59,0.15)',
                    padding: '2px 8px',
                    borderRadius: 20,
                    fontSize: 12,
                    color: '#F2A93B',
                    fontWeight: 700
                  }}
                >
                  @{u.name}
                  <button onClick={(e) => { e.stopPropagation(); removeMention(u.id) }} style={{ padding: 1, borderRadius: '50%', background: 'rgba(0,0,0,0.2)' }}>
                    <X size={10} />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input
              className="field input"
              placeholder="Message everyone…"
              value={newMessage}
              onChange={e => setNewMessage(e.target.value)}
              style={{ marginBottom: 0, borderRadius: 24, height: 44, flex: 1 }}
            />
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => setMentionPickerOpen((v) => !v)}
              style={{ width: 44, height: 44, borderRadius: '50%', padding: 0 }}
              title="Mention someone"
            >
              <AtSign size={16} />
            </button>
            <button
              className="btn btn-primary"
              disabled={!newMessage.trim() || sending}
              style={{ width: 44, height: 44, borderRadius: '50%', padding: 0, minWidth: 'auto' }}
            >
              <Send size={18} />
            </button>
          </div>

          {mentionPickerOpen && (
            <div style={{ padding: '0 20px' }}>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <input
                  className="field input"
                  placeholder="Type @name…"
                  value={mentionSearch}
                  onChange={handleMentionSearch}
                  style={{ flex: 1, borderRadius: 20, height: 40 }}
                />
              </div>
              <div style={{ maxHeight: 200, overflowY: 'auto', borderRadius: 12, border: '1px solid var(--line)', background: 'var(--bg-elevated)' }}>
                {mentionResults.length === 0 ? (
                  <p className="field-hint" style={{ padding: 12 }}>No users found</p>
                ) : (
                  mentionResults.map((u) => (
                    <div
                      key={u.id}
                      onClick={() => addMention(u)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '10px 14px',
                        cursor: 'pointer',
                        borderBottom: '1px solid var(--line)'
                      }}
                    >
                      <AvatarCircle url={u.avatarUrl} name={u.name} swatch={u.swatch} size={32} />
                      <div style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 700 }}>{u.name}</div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}
        </form>
      </div>
    )
  }

  // ---------- VIEW: Direct Message ----------
  return (
    <div className="app-screen no-pad-bottom" style={{ height: 'calc(100dvh - 56px - 86px)', display: 'flex', flexDirection: 'column', padding: 0 }}>
      <div style={{ padding: '20px 20px 12px', borderBottom: '1px solid var(--line)', display: 'flex', alignItems: 'center', gap: 12, background: 'var(--bg)' }}>
        <button className="btn btn-ghost" onClick={() => setDmWith(null)} style={{ padding: 4 }}>
          <ChevronLeft size={24} />
        </button>
        <div onClick={() => navigate(`/profile/${dmOtherUser?.id}`)} style={{ cursor: 'pointer' }}>
          <AvatarCircle url={dmOtherUser?.avatarUrl} name={dmOtherUser?.name} swatch={dmOtherUser?.swatch} size={36} />
        </div>
        <div>
          <h2 style={{ fontSize: 18, margin: 0 }}>{dmOtherUser?.name}</h2>
          <div style={{ fontSize: 11, opacity: 0.5 }}>Private conversation</div>
        </div>
      </div>

      <div
        ref={dmScrollRef}
        style={{
          flex: 1,
          overflowY: 'auto',
          padding: '20px',
          display: 'flex',
          flexDirection: 'column',
          gap: 16,
          scrollbarWidth: 'none'
        }}
      >
        {dmMessages.length === 0 && (
          <div className="empty-state" style={{ padding: 40 }}>
             <MessageCircle size={40} style={{ opacity: 0.1, marginBottom: 12 }} />
             <p style={{ fontSize: 13, opacity: 0.5 }}>Start the conversation!</p>
          </div>
        )}
        {dmMessages.map((m) => {
          const isMe = m.sender_id === userId
          return (
            <div
              key={m.id}
              style={{
                alignSelf: isMe ? 'flex-end' : 'flex-start',
                maxWidth: '85%',
                display: 'flex',
                gap: 8,
                flexDirection: isMe ? 'row-reverse' : 'row'
              }}
            >
              {!isMe && (
                <div>
                  <AvatarCircle url={m.author?.avatarUrl} name={m.author?.name} swatch={m.author?.swatch} size={32} />
                </div>
              )}
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: isMe ? 'flex-end' : 'flex-start' }}>
                {!isMe && (
                  <div style={{ fontSize: 11, fontWeight: 700, marginBottom: 4 }}>{m.author?.name}</div>
                )}
                <div style={{
                  padding: '10px 14px',
                  borderRadius: 18,
                  borderBottomLeftRadius: !isMe ? 2 : 18,
                  borderBottomRightRadius: isMe ? 2 : 18,
                  background: isMe ? 'var(--amber)' : 'var(--bg-elevated)',
                  color: isMe ? '#000' : 'var(--paper)',
                  fontSize: 14,
                  lineHeight: 1.4,
                  boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
                  border: isMe ? 'none' : '1px solid var(--line)'
                }}>
                  {m.text}
                </div>
                <div style={{ fontSize: 9, opacity: 0.3, marginTop: 4 }}>
                  {new Date(m.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  {m.read && <span style={{ marginLeft: 6, color: '#4CAF50' }}><MessageCircle size={10} /></span>}
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <form
        onSubmit={handleDmSend}
        style={{
          padding: '16px 20px',
          background: 'var(--bg-elevated)',
          borderTop: '1px solid var(--line)',
          display: 'flex',
          gap: 12,
          alignItems: 'center'
        }}
      >
        <input
          className="field input"
          placeholder={`Message ${dmOtherUser?.name}…`}
          value={newDmMessage}
          onChange={e => setNewDmMessage(e.target.value)}
          style={{ marginBottom: 0, borderRadius: 24, height: 44, flex: 1 }}
        />
        <button
          className="btn btn-primary"
          disabled={!newDmMessage.trim() || dmSending}
          style={{ width: 44, height: 44, borderRadius: '50%', padding: 0, minWidth: 'auto' }}
        >
          <Send size={18} />
        </button>
      </form>
    </div>
  )
}
