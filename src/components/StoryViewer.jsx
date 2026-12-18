import { useEffect, useRef, useState } from 'react'
import { X, Trash2, ChevronLeft, ChevronRight } from 'lucide-react'
import AvatarCircle from './AvatarCircle.jsx'

const IMAGE_MS = 5000
const VIDEO_MS = 12000

// Fullscreen 24h-story viewer. groups: [{userId, author, items: [story]}]
export default function StoryViewer({ groups, startIndex, onClose, onDelete, userId }) {
  const [gi, setGi] = useState(startIndex || 0)
  const [ii, setIi] = useState(0)
  const [progress, setProgress] = useState(0)
  const [muted, setMuted] = useState(true)
  const timerRef = useRef(null)

  const group = groups[gi]
  const item = group?.items[ii]
  const limit = item?.type === 'video' ? VIDEO_MS : IMAGE_MS

  function goNext() {
    if (!group) return
    if (ii < group.items.length - 1) {
      setIi(ii + 1)
    } else if (gi < groups.length - 1) {
      setGi(gi + 1)
      setIi(0)
    } else {
      onClose()
    }
  }

  function goPrev() {
    if (ii > 0) setIi(ii - 1)
    else if (gi > 0) {
      setGi(gi - 1)
      setIi(groups[gi - 1].items.length - 1)
    }
  }

  useEffect(() => {
    setProgress(0)
    const t0 = Date.now()
    timerRef.current = setInterval(() => {
      const p = (Date.now() - t0) / limit
      if (p >= 1) {
        clearInterval(timerRef.current)
        goNext()
      } else {
        setProgress(p)
      }
    }, 50)
    return () => clearInterval(timerRef.current)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gi, ii, groups])

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      if (e.key === 'ArrowRight') goNext()
      if (e.key === 'ArrowLeft') goPrev()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gi, ii])

  if (!group || !item) return null
  const isMine = userId && group.userId === userId

  return (
    <div
      style={{
        position: 'fixed', inset: 0, zIndex: 200, background: '#000',
        display: 'flex', alignItems: 'center', justifyContent: 'center'
      }}
    >
      <div style={{ position: 'relative', width: '100%', maxWidth: 480, height: '100%', maxHeight: '100dvh', overflow: 'hidden' }}>
        {item.type === 'video' ? (
          <video
            key={item.id}
            src={item.url}
            autoPlay
            loop
            muted={muted}
            playsInline
            onClick={() => setMuted(m => !m)}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <img src={item.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        )}

        {/* tap zones */}
        <div style={{ position: 'absolute', inset: 0, display: 'flex' }}>
          <div style={{ flex: 1 }} onClick={goPrev} />
          <div style={{ flex: 2 }} onClick={goNext} />
        </div>

        {/* progress */}
        <div style={{ position: 'absolute', top: 10, left: 10, right: 10, display: 'flex', gap: 6 }}>
          {group.items.map((s, i) => (
            <div key={s.id} style={{ flex: 1, height: 3, borderRadius: 2, background: 'rgba(255,255,255,0.3)', overflow: 'hidden' }}>
              <div style={{ width: `${i < ii ? 100 : i === ii ? progress * 100 : 0}%`, height: '100%', background: '#fff' }} />
            </div>
          ))}
        </div>

        {/* header */}
        <div style={{ position: 'absolute', top: 22, left: 12, right: 12, display: 'flex', alignItems: 'center', gap: 10 }}>
          <AvatarCircle url={group.author?.avatarUrl} name={group.author?.name} swatch={group.author?.swatch} size={36} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: 800, fontSize: 15, color: '#fff', textShadow: '0 1px 3px rgba(0,0,0,0.9)' }}>{group.author?.name}</div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,0.7)' }}>
              {new Date(item.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              {item.type === 'video' ? (muted ? ' · Tap for sound' : ' · Sound on') : ''}
            </div>
          </div>
          {isMine && (
            <button
              className="btn-ghost"
              style={{ color: '#fff', padding: 8 }}
              onClick={async () => {
                if (!window.confirm('Delete this story?')) return
                await onDelete(item.id)
                onClose()
              }}
            >
              <Trash2 size={20} />
            </button>
          )}
          <button className="btn-ghost" style={{ color: '#fff', padding: 8 }} onClick={onClose}>
            <X size={22} />
          </button>
        </div>

        {item.caption && (
          <div style={{
            position: 'absolute', bottom: 24, left: 16, right: 16,
            color: '#fff', fontSize: 15, textShadow: '0 1px 4px rgba(0,0,0,0.9)',
            background: 'rgba(0,0,0,0.35)', padding: '10px 14px', borderRadius: 12
          }}>
            {item.caption}
          </div>
        )}

        <button className="btn-ghost" style={{ position: 'absolute', left: 4, top: '50%', color: '#fff', padding: 10 }} onClick={goPrev}>
          <ChevronLeft size={28} />
        </button>
        <button className="btn-ghost" style={{ position: 'absolute', right: 4, top: '50%', color: '#fff', padding: 10 }} onClick={goNext}>
          <ChevronRight size={28} />
        </button>
      </div>
    </div>
  )
}
