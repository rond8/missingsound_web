import { useState, useEffect, useRef, useMemo } from 'react'
import { useNavigate, Link, useLocation } from 'react-router-dom'
import { Music, Play, Pause, Heart, MessageSquare, Send, X, Search, Plus, UserPlus, UserCheck, Tag, Users, Star, Trash2, ShieldCheck, SlidersHorizontal, CirclePlus, Coins, Sparkles, Video, Radio } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'
import AvatarCircle from '../components/AvatarCircle.jsx'
import Mascot from '../components/Mascot.jsx'
import AudioEnhancerPanel from '../components/AudioEnhancerPanel.jsx'
import { attachEnhancer } from '../lib/audioEnhancer.js'

function SampleItem({ sample, playingId, onTogglePlay, isCurrent, audioRef }) {
  const { toggleLikeSample, megaLike, addCommentToSample, fetchCommentsForSample, toggleFollowUser, userId, profile, toggleLikeComment, deleteComment, tipUser } = useApp()
  const navigate = useNavigate()
  const playing = playingId === sample.id

  const [liked, setLiked] = useState(sample.likedByMe)
  const [likeCount, setLikeCount] = useState(sample.likeCount)
  const [isFollowing, setIsFollowing] = useState(sample.isFollowingAuthor)
  const [isLiking, setIsLiking] = useState(false)
  const [isMegaLiking, setIsMegaLiking] = useState(false)
  const [isFollowingLoading, setIsFollowingLoading] = useState(false)
  const [followerCount, setFollowerCount] = useState(0)

  const [isCaptionExpanded, setIsCaptionExpanded] = useState(false)
  const [showComments, setShowComments] = useState(false)
  const [comments, setComments] = useState([])
  const [commentsLoaded, setCommentsLoaded] = useState(false)
  const [newComment, setNewComment] = useState('')
  const [replyTo, setReplyTo] = useState(null)
  const [loadingComments, setLoadingComments] = useState(false)

  const isMyPost = userId === sample.user_id

  useEffect(() => {
    if (sample.user_id) {
      supabase
        .from('follows')
        .select('*', { count: 'exact', head: true })
        .eq('following_id', sample.user_id)
        .then(({ count }) => setFollowerCount(count || 0))
    }
  }, [sample.user_id, isFollowing])

  useEffect(() => {
    if (isCurrent && sample.post_format === 'audio') {
      onTogglePlay(sample, true)
    }
  }, [isCurrent])

  const waveHeights = useMemo(() => {
    return Array.from({ length: 24 }).map(() => 14 + Math.random() * 26)
  }, [])

  async function handleLike() {
    if (isLiking) return
    setIsLiking(true)
    const newLiked = !liked
    setLiked(newLiked)
    setLikeCount(prev => newLiked ? prev + 1 : prev - 1)
    await toggleLikeSample(sample.id, liked, sample.user_id)
    setIsLiking(false)
  }

  async function handleMegaLike() {
    if (isMegaLiking || isMyPost) return
    if (profile?.coins < 10) {
      alert('Not enough coins! You need 10 coins for a Mega Like.')
      return
    }
    if (window.confirm('Use 10 coins to Mega Like? (Gives author 10 Recommend Points)')) {
      setIsMegaLiking(true)
      const res = await megaLike(sample.id, sample.user_id)
      if (res.success) {
        setLiked(true)
        if (!liked) setLikeCount(prev => prev + 1)
        alert('Mega Like sent! 🚀')
      } else {
        alert(res.error)
      }
      setIsMegaLiking(false)
    }
  }

  async function handleFollow() {
    if (isFollowingLoading || isMyPost) return
    setIsFollowingLoading(true)
    const nextState = !isFollowing
    setIsFollowing(nextState)
    await toggleFollowUser(sample.user_id, isFollowing)
    setIsFollowingLoading(false)
  }

  async function handleToggleComments() {
    setShowComments(!showComments)
    if (!showComments && comments.length === 0) {
      setLoadingComments(true)
      const data = await fetchCommentsForSample(sample.id)
      setComments(data)
      setCommentsLoaded(true)
      setLoadingComments(false)
    } else if (!showComments) {
      setCommentsLoaded(true)
    }
  }

  async function handleTip() {
    if (isMyPost) return
    const balance = profile?.coins || 0
    const raw = window.prompt(`Tip ${sample.author?.name || 'this musician'} how many coins? (You have ${balance})`, '5')
    if (raw === null) return
    const amt = Math.floor(Number(raw))
    if (!(amt >= 1)) {
      alert('Enter at least 1 coin.')
      return
    }
    const res = await tipUser(sample.user_id, amt, sample.id)
    alert(res.error || `Sent ${amt} coin${amt === 1 ? '' : 's'}! 🪙`)
  }

  async function handlePostComment(e) {
    e.preventDefault()
    if (!newComment.trim()) return
    const comment = await addCommentToSample(sample.id, newComment, replyTo?.id || null)
    if (comment) {
      setComments(prev => [...prev, comment])
      setCommentsLoaded(true)
      setNewComment('')
      setReplyTo(null)
    }
  }

  async function handleToggleCommentLike(comment) {
    if (!userId) return
    const newLiked = !comment.likedByMe
    const newCount = newLiked ? comment.likeCount + 1 : comment.likeCount - 1

    setComments(prev => prev.map(c => {
      if (c.id === comment.id) {
        return { ...c, likedByMe: newLiked, likeCount: newCount }
      }
      return c
    }))

    try {
      await toggleLikeComment(comment.id, comment.likedByMe)
    } catch (err) {
      console.error('Failed to toggle comment like', err)
      // Rollback
      setComments(prev => prev.map(c => {
        if (c.id === comment.id) {
          return { ...c, likedByMe: comment.likedByMe, likeCount: comment.likeCount }
        }
        return c
      }))
    }
  }

  async function handleDeleteComment(commentId) {
    if (!window.confirm('Delete this comment?')) return
    const res = await deleteComment(commentId)
    if (res.success) {
      setComments(prev => prev.filter(c => c.id !== commentId && c.parent_id !== commentId))
    } else {
      alert(res.error)
    }
  }

  const groupedComments = useMemo(() => {
    const main = comments.filter(c => !c.parent_id)
    return main.map(parent => ({
      ...parent,
      replies: comments.filter(c => c.parent_id === parent.id)
    }))
  }, [comments])

  // Swipe detection for profile navigation
  const touchStartX = useRef(null)
  const touchStartY = useRef(null)

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches[0].clientX
    touchStartY.current = e.touches[0].clientY
  }

  const handleTouchEnd = (e) => {
    if (!touchStartX.current || !touchStartY.current) return
    const touchEndX = e.changedTouches[0].clientX
    const touchEndY = e.changedTouches[0].clientY

    const dx = touchStartX.current - touchEndX
    const dy = touchStartY.current - touchEndY

    // Only trigger if swipe is horizontal and significant
    if (Math.abs(dx) > Math.abs(dy) && dx > 80) {
      navigate(`/profile/${sample.user_id}`)
    }

    touchStartX.current = null
    touchStartY.current = null
  }

  return (
    <div
      className="reel-container"
      style={{ height: '100%', width: '100%', position: 'relative' }}
      onClick={() => sample.post_format === 'audio' && onTogglePlay(sample)}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
    >
      {sample.post_format === 'audio' && (
        <>
          <div className="rl-ambient" style={sample.author?.avatarUrl ? { backgroundImage: `url(${sample.author.avatarUrl})` } : { background: `radial-gradient(circle at 50% 35%, ${sample.author?.swatch || '#7a1020'}, #000 70%)` }} />
          <div className={`rl-stage${playing ? ' is-playing' : ''}`} aria-hidden="true">
            <div className="rl-vinyl">
              <div className="rl-vinyl__label">
                <AvatarCircle url={sample.author?.avatarUrl} name={sample.author?.name} swatch={sample.author?.swatch} size={96} />
              </div>
            </div>
            {!playing && <span className="rl-play"><Play size={30} fill="#fff" style={{ marginLeft: 3 }} /></span>}
          </div>
          {isCurrent && <ReelProgress audioRef={audioRef} playing={playing} />}
        </>
      )}

      {/* Side Actions (Like, Comment, Profile) */}
      <div className="feed-item__actions reel" onClick={e => e.stopPropagation()}>
        <div onClick={() => navigate(`/profile/${sample.user_id}`)} style={{ position: 'relative', marginBottom: 10, cursor: 'pointer' }}>
          <div style={{
            border: sample.author?.isVerified ? '2px solid #FFD700' : '2px solid #fff',
            borderRadius: '50%',
            padding: 2,
            background: '#000',
            boxShadow: sample.author?.isVerified ? '0 0 16px rgba(255, 215, 0, 0.7)' : 'none'
          }}>
            <AvatarCircle url={sample.author?.avatarUrl} name={sample.author?.name} swatch={sample.author?.swatch} size={48} />
          </div>
          {sample.author?.isVerified && (
            <div style={{
              position: 'absolute',
              top: -8,
              right: -8,
              background: '#FFD700',
              borderRadius: '50%',
              width: 22,
              height: 22,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '2px solid #000',
              zIndex: 3
            }}>
              <ShieldCheck size={14} color="#000" />
            </div>
          )}
          {!isMyPost && (
            <button
              onClick={(e) => { e.stopPropagation(); handleFollow(); }}
              disabled={isFollowingLoading}
              style={{ position: 'absolute', bottom: -8, left: '50%', transform: 'translateX(-50%)', background: isFollowing ? 'var(--paper)' : 'var(--amber)', color: '#000', border: 'none', borderRadius: '50%', width: 20, height: 20, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, zIndex: 2 }}
            >
              {isFollowing ? <UserCheck size={12} /> : <Plus size={14} />}
            </button>
          )}
        </div>

        <button className={`feed-action reel ${liked ? 'active' : ''}`} onClick={handleLike}>
          <div className="icon-box">
            <Heart size={28} fill={liked ? 'currentColor' : 'none'} />
          </div>
          <span style={{ fontWeight: 700, fontSize: 13 }}>{likeCount}</span>
        </button>

        {!isMyPost && (
          <button className="feed-action reel" onClick={handleMegaLike} disabled={isMegaLiking}>
            <div className="icon-box" style={{ border: '2px solid var(--amber)', background: 'rgba(255, 77, 77, 0.2)' }}>
              <Star size={28} fill="var(--amber)" />
            </div>
            <span style={{ fontWeight: 700, fontSize: 11, color: 'var(--amber)' }}>MEGA</span>
          </button>
        )}

        <button className="feed-action reel" onClick={handleToggleComments}>
          <div className="icon-box">
            <MessageSquare size={28} />
          </div>
          <span style={{ fontWeight: 700, fontSize: 13 }}>{commentsLoaded ? comments.length : (sample.commentCount || 0)}</span>
        </button>

        {!isMyPost && (
          <button className="feed-action reel" onClick={handleTip} title="Tip coins">
            <div className="icon-box" style={{ border: '2px solid #FFD700', background: 'rgba(255, 215, 0, 0.15)' }}>
              <Coins size={26} color="#FFD700" />
            </div>
            <span style={{ fontWeight: 700, fontSize: 11, color: '#FFD700' }}>TIP</span>
          </button>
        )}
      </div>

      <div className="feed-item__audio-card reel">
        <div className="feed-item__wave">
          {sample.post_format === 'banner' || sample.post_format === 'text' ? (
            <div style={{ position: 'absolute', top: '30%', left: 0, right: 0, background: 'rgba(255, 77, 77, 0.9)', padding: '12px 0', boxShadow: '0 0 30px rgba(255, 77, 77, 0.4)', transform: 'rotate(-2deg) scale(1.1)', zIndex: 2, overflow: 'hidden', whiteSpace: 'nowrap' }} onClick={e => e.stopPropagation()}>
              <div className="marquee-content" style={{ display: 'inline-block', paddingLeft: '100%', animation: 'marquee 20s linear infinite' }}>
                <span style={{ fontSize: 24, fontWeight: 900, color: '#000', textTransform: 'uppercase', letterSpacing: 2 }}>
                   &nbsp; {sample.content} &nbsp; • &nbsp; {sample.name} &nbsp; • &nbsp; {sample.category} &nbsp; • &nbsp; {sample.content} &nbsp;
                </span>
              </div>
            </div>
          ) : (
            <>
              <div className="wave-bars" style={{ marginBottom: 12 }}>
                {waveHeights.map((h, i) => (
                  <div key={i} className={`wave-bar ${playing ? 'animating' : ''}`} style={{ height: h * 0.8, animationDelay: `${i * 0.05}s` }} />
                ))}
              </div>

              <div
                onClick={(e) => { e.stopPropagation(); navigate(`/profile/${sample.user_id}`); }}
                style={{ marginBottom: 8, cursor: 'pointer' }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <span style={{ fontWeight: 800, fontSize: 18, textShadow: '0 1px 3px rgba(0,0,0,0.8)' }}>
                    @{sample.author?.name.toLowerCase().replace(/\s/g, '')}
                  </span>
                  {sample.author?.isVerified && (
                    <span style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 10,
                      fontWeight: 900,
                      letterSpacing: 1,
                      textTransform: 'uppercase',
                      background: 'linear-gradient(135deg, #FFD700, #FFA500)',
                      color: '#000',
                      padding: '3px 10px',
                      borderRadius: 999,
                      boxShadow: '0 0 12px rgba(255, 215, 0, 0.6)'
                    }}>
                      <ShieldCheck size={12} /> Verified
                    </span>
                  )}
                </div>
                {sample.author?.isVerified && (
                  <div style={{ fontSize: 11, color: '#FFD700', fontWeight: 700, marginTop: 2, textShadow: '0 1px 2px rgba(0,0,0,0.8)' }}>
                    Verified Artist · {sample.author?.accountType || 'Artist'}
                  </div>
                )}
              </div>

              {sample.caption && (
                <div style={{
                  marginBottom: 12,
                  background: 'rgba(0,0,0,0.4)',
                  padding: '8px 12px',
                  borderRadius: 12,
                  backdropFilter: 'blur(4px)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  maxWidth: '90%'
                }}>
                  <p
                    style={{
                      fontSize: 14,
                      color: 'rgba(255,255,255,0.95)',
                      lineHeight: 1.5,
                      textShadow: '0 1px 2px rgba(0,0,0,0.8)',
                      display: '-webkit-box',
                      WebkitLineClamp: isCaptionExpanded ? 'unset' : 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                      margin: 0
                    }}
                  >
                    {sample.caption}
                  </p>
                  {sample.caption.length > 60 && (
                    <button
                      onClick={(e) => { e.stopPropagation(); setIsCaptionExpanded(!isCaptionExpanded); }}
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#fff',
                        fontWeight: 700,
                        fontSize: 13,
                        padding: '4px 0',
                        opacity: 0.8,
                        cursor: 'pointer'
                      }}
                    >
                      {isCaptionExpanded ? 'Read less' : '... read more'}
                    </button>
                  )}
                </div>
              )}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 4 }}>
                <Music size={14} color="var(--amber)" />
                <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--paper)', textShadow: '0 1px 2px rgba(0,0,0,0.8)' }}>{sample.name} &middot; {sample.category}</div>
              </div>
            </>
          )}
        </div>
      </div>

      {showComments && (
        <div className="feed-comments reel" onClick={e => e.stopPropagation()}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
            <h3 style={{ fontSize: 18 }}>Comments</h3>
            <button className="btn-ghost" onClick={() => setShowComments(false)}><X size={20} /></button>
          </div>
          <div className="feed-comments__list" style={{ overflowY: 'auto', flex: 1 }}>
            {loadingComments ? (
              <p className="field-hint">Loading comments...</p>
            ) : groupedComments.length === 0 ? (
              <p className="field-hint">No comments yet. Be the first!</p>
            ) : (
              groupedComments.map(c => (
                <div key={c.id} style={{ marginBottom: 16 }}>
                  <div className="feed-comment">
                    <AvatarCircle url={c.author?.avatarUrl} name={c.author?.name} swatch={c.author?.swatch} size={28} />
                    <div className="feed-comment__content">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <span className="feed-comment__author">{c.author?.name}</span>
                        <div style={{ display: 'flex', gap: 8 }}>
                          <button className="btn-ghost" style={{ fontSize: 11, color: 'var(--amber)', fontWeight: 600 }} onClick={() => setReplyTo({ id: c.id, name: c.author?.name })}>Reply</button>
                          {c.user_id === userId && (
                            <button className="btn-ghost" style={{ color: 'var(--venue-red)' }} onClick={() => handleDeleteComment(c.id)}><Trash2 size={12} /></button>
                          )}
                        </div>
                      </div>
                      <span className="feed-comment__text">{c.text}</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 4 }}>
                        <button
                          className="btn-ghost"
                          style={{ display: 'flex', alignItems: 'center', gap: 4, color: c.likedByMe ? 'var(--amber)' : 'rgba(255,255,255,0.4)', padding: 0 }}
                          onClick={() => handleToggleCommentLike(c)}
                        >
                          <Heart size={12} fill={c.likedByMe ? 'currentColor' : 'none'} />
                          <span style={{ fontSize: 11 }}>{c.likeCount}</span>
                        </button>
                        <span style={{ fontSize: 10, opacity: 0.4 }}>{new Date(c.created_at).toLocaleDateString()}</span>
                      </div>
                    </div>
                  </div>
                  {c.replies.length > 0 && (
                    <div style={{ marginLeft: 38, marginTop: 8, borderLeft: '1px solid var(--line)', paddingLeft: 12 }}>
                      {c.replies.map(r => (
                        <div key={r.id} className="feed-comment" style={{ marginBottom: 8 }}>
                          <AvatarCircle url={r.author?.avatarUrl} name={r.author?.name} swatch={r.author?.swatch} size={20} />
                          <div className="feed-comment__content" style={{ padding: '4px 8px' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                              <span className="feed-comment__author" style={{ fontSize: 12 }}>{r.author?.name}</span>
                              {r.user_id === userId && (
                                <button className="btn-ghost" style={{ color: 'var(--venue-red)' }} onClick={() => handleDeleteComment(r.id)}><Trash2 size={10} /></button>
                              )}
                            </div>
                            <span className="feed-comment__text" style={{ fontSize: 12 }}>{r.text}</span>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 2 }}>
                              <button
                                className="btn-ghost"
                                style={{ display: 'flex', alignItems: 'center', gap: 4, color: r.likedByMe ? 'var(--amber)' : 'rgba(255,255,255,0.4)', padding: 0 }}
                                onClick={() => handleToggleCommentLike(r)}
                              >
                                <Heart size={10} fill={r.likedByMe ? 'currentColor' : 'none'} />
                                <span style={{ fontSize: 10 }}>{r.likeCount}</span>
                              </button>
                              <span style={{ fontSize: 9, opacity: 0.4 }}>{new Date(r.created_at).toLocaleDateString()}</span>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
          <form className="feed-comment-input" onSubmit={handlePostComment} style={{ marginTop: 'auto', paddingTop: 16 }}>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
              {replyTo && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4, padding: '0 4px' }}>
                  <span style={{ fontSize: 11, color: 'var(--amber)' }}>Replying to @{replyTo.name}</span>
                  <button type="button" className="btn-ghost" onClick={() => setReplyTo(null)}><X size={12} /></button>
                </div>
              )}
              <input placeholder={replyTo ? "Add a reply..." : "Add a comment..."} value={newComment} onChange={(e) => setNewComment(e.target.value)} />
            </div>
            <button type="submit" className="btn-ghost" disabled={!newComment.trim()}><Send size={18} /></button>
          </form>
        </div>
      )}
    </div>
  )
}

function ReelProgress({ audioRef, playing }) {
  const [pct, setPct] = useState(0)
  useEffect(() => {
    const a = audioRef?.current
    if (!a) return
    const tick = () => setPct(a.duration ? (a.currentTime / a.duration) * 100 : 0)
    a.addEventListener('timeupdate', tick)
    tick()
    return () => a.removeEventListener('timeupdate', tick)
  }, [audioRef, playing])
  const seek = (e) => {
    e.stopPropagation()
    const a = audioRef?.current
    if (!a || !a.duration) return
    const r = e.currentTarget.getBoundingClientRect()
    a.currentTime = ((e.clientX - r.left) / r.width) * a.duration
  }
  return (
    <div className="rl-progress" onClick={seek} role="slider" aria-label="Seek" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(pct)}>
      <i style={{ width: `${pct}%` }} />
    </div>
  )
}

function FeedAdItem({ adUnitId }) {
  return (
    <div className="reel-container sponsored" style={{ height: '100%', width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#000', padding: 20 }}>
      <div style={{ position: 'absolute', top: 20, left: 20, display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(255,255,255,0.1)', padding: '4px 10px', borderRadius: 4, zIndex: 10 }}>
        <Tag size={12} color="var(--amber)" />
        <span style={{ fontSize: 10, fontWeight: 900, textTransform: 'uppercase', letterSpacing: 1, color: '#fff' }}>Sponsored</span>
      </div>
      <div style={{ width: '100%', maxWidth: 320, background: 'var(--bg-elevated)', borderRadius: 20, padding: 30, textAlign: 'center', border: '1px solid var(--line-strong)', boxShadow: '0 20px 50px rgba(0,0,0,0.5)' }}>
        <div style={{ width: 60, height: 60, borderRadius: '50%', background: 'rgba(255, 77, 77, 0.1)', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 20px' }}>
          <Music size={30} color="var(--amber)" />
        </div>
        <h3 style={{ fontSize: 24, marginBottom: 12 }}>Missing Sound Pro</h3>
        <p style={{ fontSize: 14, opacity: 0.7, lineHeight: 1.5, marginBottom: 24 }}>Get unlimited Mega Likes and exclusive backstage access to top-tier gigs.</p>
        <button className="btn btn-primary btn-block" style={{ height: 50, borderRadius: 12 }}>Learn More</button>
        <div style={{ marginTop: 20, fontSize: 10, opacity: 0.4 }}>Ad Unit: {adUnitId.slice(-4)}</div>
      </div>
    </div>
  )
}

export default function Feed() {
  const { fetchAllSamples, profile } = useApp()
  const navigate = useNavigate()
  const [samples, setSamples] = useState([])
  const [loading, setLoading] = useState(true)
  const [playingId, setPlayingId] = useState(null)
  const [currentIndex, setCurrentIndex] = useState(0)
  const audioRef = useRef(new Audio())
  const listRef = useRef(null)
  const location = useLocation()
  const [showEnhancer, setShowEnhancer] = useState(false)

  const loadFeed = async () => {
    try {
      setLoading(true)
      const data = await fetchAllSamples()

      // Algorithm: Score samples so the best matches surface first.
      // Signals (highest weight first):
      //  1. Followed authors (+25) — people you already follow
      //  2. Verified authors (+30) — trusted, prominent creators
      //  3. Genre overlap (+12 each) + instrument/category match (+15)
      //  4. Engagement (likes x2, capped at 30) — proven posts
      //  5. Recency (up to +48, decaying hourly) + small jitter for variety
      //  Own posts are demoted (-15) so you discover others first.
      const scored = data.map(s => {
        let score = 0
        const sampleGenres = s.genres || []
        const userGenres = profile?.genres || []
        const commonGenres = sampleGenres.filter(g => userGenres.includes(g))
        score += commonGenres.length * 12

        const sampleInstr = s.category || ''
        const userInstr = profile?.instruments || []
        if (userInstr.includes(sampleInstr)) score += 15

        if (s.author?.isVerified) score += 30
        if (s.isFollowingAuthor) score += 25
        score += Math.min(30, (s.likeCount || 0) * 2)
        if (s.user_id && profile?.id && s.user_id === profile.id) score -= 15

        // Recency bonus
        const ageHours = (new Date() - new Date(s.created_at)) / (1000 * 60 * 60)
        score += Math.max(0, 48 - ageHours)

        // Small jitter so same-score posts rotate
        score += Math.random() * 4

        return { ...s, score }
      }).sort((a, b) => b.score - a.score)

      const itemsWithExtras = []
      const adUnitIds = ['ca-app-pub-3066204861051598/1350848870', 'ca-app-pub-3066204861051598/8611708443']

      scored.forEach((item, index) => {
        itemsWithExtras.push(item)
        if ((index + 1) % 5 === 0) {
          itemsWithExtras.push({ id: `ad-${index}`, isAd: true, adUnitId: adUnitIds[index % adUnitIds.length] })
        }
      })

      setSamples(itemsWithExtras)

      // Deep link support: /feed?post=<id> (shared links) or navigation state
      const deepId = new URLSearchParams(location.search).get('post') || location.state?.initialSampleId
      if (deepId) {
        const index = itemsWithExtras.findIndex(s => s.id === deepId)
        if (index !== -1) {
          setTimeout(() => {
            setCurrentIndex(index)
            const el = listRef.current?.querySelector(`[data-index="${index}"]`)
            el?.scrollIntoView({ behavior: 'auto' })
          }, 100)
        }
      }
    } catch (err) {
      console.error('Error loading feed:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadFeed()
    const audio = audioRef.current
    audio.loop = true
    audio.onended = () => setPlayingId(null)
    attachEnhancer(audio)

    // Stop music when app goes to background
    const handleVisibilityChange = () => {
      if (document.hidden) {
        audio.pause()
        setPlayingId(null)
      }
    }
    document.addEventListener('visibilitychange', handleVisibilityChange)

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange)
      audio.pause()
      audio.src = ''
    }
  }, [location.state?.initialSampleId, location.search])

  useEffect(() => {
    if (loading || samples.length === 0) return
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const index = parseInt(entry.target.getAttribute('data-index'))
            setCurrentIndex(index)
          }
        })
      },
      { threshold: 0.7 }
    )
    const items = listRef.current?.querySelectorAll('.feed-item.reel')
    items?.forEach((item) => observer.observe(item))
    return () => observer.disconnect()
  }, [loading, samples])

  useEffect(() => {
    if (loading || samples.length === 0) return
    const currentSample = samples[currentIndex]
    if (!currentSample || currentSample.isAd || currentSample.post_format !== 'audio') {
      audioRef.current.pause()
      setPlayingId(null)
    }
  }, [currentIndex, samples, loading])

  function handleTogglePlay(sample, forcePlay = false) {
    const audio = audioRef.current
    if (playingId === sample.id && !forcePlay) {
      audio.pause()
      setPlayingId(null)
    } else {
      if (audio.src !== sample.url) {
        audio.src = sample.url
        audio.load()
      }
      audio.play().catch(err => console.warn('Autoplay failed:', err))
      setPlayingId(sample.id)
    }
  }

  return (
    <div className="app-screen reels-mode" style={{ padding: 0 }}>
      <div className="rl-top">
        <div className="rl-chips" role="toolbar" aria-label="Reel shortcuts">
          <button className="rl-chip" onClick={() => navigate('/cover-bounties')}><Sparkles size={14} color="var(--amber)" /> This Cover</button>
          <button className="rl-chip" onClick={() => navigate('/live-sessions')}><Video size={14} color="#9ff3c4" /> 1-on-1 Live</button>
          <button className="rl-chip" onClick={() => navigate('/jammeet')}><Radio size={14} color="#ffd166" /> JamMeet</button>
        </div>
        <button className={`rl-round${showEnhancer ? ' on' : ''}`} onClick={() => setShowEnhancer((v) => !v)} title="Audio enhancer" aria-label="Audio enhancer">
          <SlidersHorizontal size={18} />
        </button>
      </div>
      {showEnhancer && (
        <div style={{ position: 'absolute', top: 64, left: 12, right: 12, zIndex: 30 }}>
          <AudioEnhancerPanel onClose={() => setShowEnhancer(false)} />
        </div>
      )}
      {/* Post to feed */}
      <button className="rl-post" onClick={() => navigate('/samples')} title="Post to feed" aria-label="Post to feed">
        <CirclePlus size={26} />
      </button>
      <div className="feed-list reels" ref={listRef} style={{ height: '100%' }}>
        {loading ? (
          <div className="feed-item reel" style={{ justifyContent: 'center', alignItems: 'center' }}>
            <div className="spinner" style={{ width: 40, height: 40 }} />
          </div>
        ) : samples.length === 0 ? (
          <div className="empty-state" style={{ height: '100%', justifyContent: 'center' }}>
            <Mascot pose="singing" size={130} />
            <h3>No sounds found</h3>
            <p style={{ marginBottom: 16 }}>Be the first to share something.</p>
            <button className="btn btn-primary" onClick={() => navigate('/samples')}>
              <Plus size={16} /> Post to feed
            </button>
          </div>
        ) : (
          samples.map((s, index) => (
            <div key={s.id} data-index={index} className="feed-item reel">
              {s.isAd ? (
                <FeedAdItem adUnitId={s.adUnitId} />
              ) : (
                <SampleItem
                  sample={s}
                  playingId={playingId}
                  onTogglePlay={handleTogglePlay}
                  isCurrent={currentIndex === index}
                  audioRef={audioRef}
                />
              )}
            </div>
          ))
        )}
      </div>
    </div>
  )
}
