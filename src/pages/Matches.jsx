import { Link } from 'react-router-dom'
import { Heart, User, MessageSquare } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import EmptyState from '../components/EmptyState.jsx'
import AvatarCircle from '../components/AvatarCircle.jsx'

export default function Matches() {
  const { matches, matchesLoading } = useApp()

  return (
    <div className="app-screen">
      <span className="eyebrow">Your lineup</span>
      <h2 style={{ fontSize: 26, marginBottom: 18 }}>Matches</h2>

      <Link
        to="/community/chat"
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '16px',
          background: 'var(--bg-elevated)',
          borderRadius: 16,
          border: '1px solid var(--line)',
          textDecoration: 'none',
          marginBottom: 24,
          boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
        }}
      >
        <div style={{ width: 44, height: 44, borderRadius: '50%', background: 'rgba(242, 169, 59, 0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <MessageSquare size={22} color="var(--amber)" />
        </div>
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--paper)' }}>Community Chat</div>
          <div style={{ fontSize: 12, opacity: 0.6, color: 'var(--paper)' }}>Broadcast to all musicians</div>
        </div>
        <div style={{ background: 'var(--amber)', width: 8, height: 8, borderRadius: '50%', boxShadow: '0 0 10px var(--amber)' }} />
      </Link>

      {matchesLoading &&
        [0, 1, 2].map((i) => (
          <div className="skeleton-row" key={i}>
            <div className="skeleton skeleton-avatar" />
            <div style={{ flex: 1 }}>
              <div className="skeleton skeleton-line" style={{ width: '40%', marginBottom: 6 }} />
              <div className="skeleton skeleton-line" style={{ width: '65%', height: 10 }} />
            </div>
          </div>
        ))}

      {!matchesLoading && matches.length === 0 && (
        <EmptyState
          icon={<Heart size={32} color="var(--amber)" />}
          title="No matches yet"
          subtitle="Like a few profiles in Discover — when it's mutual, they'll show up here ready to chat."
        />
      )}

      {!matchesLoading &&
        matches.map(({ id, otherProfile }, i) => (
          <div key={id} style={{ position: 'relative' }}>
            <Link
              to={`/chat/${id}`}
              className="match-row"
              style={{ animationDelay: `${i * 45}ms`, paddingRight: 50 }}
            >
              <AvatarCircle url={otherProfile.avatarUrl} name={otherProfile.name} swatch={otherProfile.swatch} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="match-row-name">{otherProfile.name}</div>
                <div className="match-row-preview">
                  {otherProfile.instruments?.[0]} &middot; {otherProfile.location}
                </div>
              </div>
            </Link>
            <Link
              to={`/profile/${otherProfile.id}`}
              style={{
                position: 'absolute',
                right: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                padding: 10,
                color: 'var(--ink-soft)',
                zIndex: 2
              }}
            >
              <User size={20} />
            </Link>
          </div>
        ))}
    </div>
  )
}
