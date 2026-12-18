import { useState, useEffect } from 'react'
import { Navigate } from 'react-router-dom'
import { Users, Music, Heart, TrendingUp, ShieldCheck, Mic2, Drum, Guitar, Radio } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'
import AdminPosterManager from '../components/AdminPosterManager.jsx'

export default function AdminInsights() {
  const { profile } = useApp()
  const [stats, setStats] = useState(null)
  const [instrumentStats, setInstrumentStats] = useState([])
  const [genreStats, setGenreStats] = useState([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    if (profile?.role !== 'admin') return

    async function fetchInsights() {
      try {
        const [usersRes, samplesRes, matchesRes, likesRes, profilesRes] = await Promise.all([
          supabase.from('profiles').select('*', { count: 'exact', head: true }),
          supabase.from('samples').select('*', { count: 'exact', head: true }),
          supabase.from('matches').select('*', { count: 'exact', head: true }),
          supabase.from('sample_likes').select('*', { count: 'exact', head: true }),
          supabase.from('profiles').select('instruments, genres')
        ])

        setStats({
          totalUsers: usersRes.count || 0,
          totalSamples: samplesRes.count || 0,
          totalMatches: matchesRes.count || 0,
          totalLikes: likesRes.count || 0
        })

        // Calculate instrument distribution
        const iCounts = {}
        const gCounts = {}

        profilesRes.data?.forEach(p => {
          p.instruments?.forEach(inst => {
            iCounts[inst] = (iCounts[inst] || 0) + 1
          })
          p.genres?.forEach(genre => {
            gCounts[genre] = (gCounts[genre] || 0) + 1
          })
        })

        setInstrumentStats(Object.entries(iCounts)
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count))

        setGenreStats(Object.entries(gCounts)
          .map(([name, count]) => ({ name, count }))
          .sort((a, b) => b.count - a.count))

      } catch (err) {
        console.error('Insights error:', err)
      } finally {
        setLoading(false)
      }
    }

    fetchInsights()
  }, [profile])

  if (profile?.role !== 'admin') {
    return <Navigate to="/feed" replace />
  }

  return (
    <div className="app-screen">
      <div className="section-title">
        <div>
          <span className="eyebrow">Internal</span>
          <h2>Admin Insights</h2>
        </div>
      </div>

      {loading ? (
        <div className="empty-state">
          <div className="spinner" style={{ width: 40, height: 40 }} />
        </div>
      ) : (
        <>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
            <StatCard icon={<Users color="var(--amber)" />} label="Musicians" value={stats.totalUsers} />
            <StatCard icon={<Music color="var(--amber)" />} label="Audio Posts" value={stats.totalSamples} />
            <StatCard icon={<Heart color="#ff4d4d" />} label="Mutual Likes" value={stats.totalMatches} />
            <StatCard icon={<TrendingUp color="var(--amber)" />} label="Total Likes" value={stats.totalLikes} />
          </div>

          <div style={{ marginTop: 32 }}>
            <h3 style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Music size={20} color="var(--amber)" />
              Talent Distribution
            </h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
              {instrumentStats.map(inst => (
                <div key={inst.name} style={{ background: 'var(--bg-soft)', padding: '12px 16px', borderRadius: 16, border: '1px solid var(--line)', display: 'flex', alignItems: 'center', gap: 10 }}>
                   <div style={{ fontSize: 18 }}>{getInstrumentIcon(inst.name)}</div>
                   <div>
                     <div style={{ fontSize: 11, opacity: 0.6, textTransform: 'uppercase' }}>{inst.name}</div>
                     <div style={{ fontSize: 16, fontWeight: 700 }}>{inst.count}</div>
                   </div>
                </div>
              ))}
            </div>
          </div>

          <div style={{ marginTop: 32 }}>
            <h3 style={{ marginBottom: 16, display: 'flex', alignItems: 'center', gap: 8 }}>
              <Radio size={20} color="var(--amber)" />
              Genre Popularity
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
              {genreStats.map(g => (
                <div key={g.name} style={{ background: 'rgba(255,255,255,0.03)', padding: '12px 16px', borderRadius: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <span style={{ fontSize: 14, fontWeight: 500 }}>{g.name}</span>
                  <span style={{ fontSize: 13, color: 'var(--amber)', fontWeight: 700 }}>{g.count}</span>
                </div>
              ))}
            </div>
          </div>
        </>
      )}

      <div style={{ marginTop: 32, padding: 20, background: 'var(--bg-elevated)', borderRadius: 20, border: '1px solid var(--line-strong)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
          <ShieldCheck size={20} color="var(--amber)" />
          <h3 style={{ margin: 0 }}>System Status</h3>
        </div>
        <p style={{ fontSize: 13, opacity: 0.7 }}>All systems operational. Supabase Realtime is active.</p>
      </div>

      <AdminPosterManager />

      <AdminUserManagement />

      <div style={{ height: 100 }} />
    </div>
  )
}

function getInstrumentIcon(name) {
  const n = name.toLowerCase()
  if (n.includes('vocal') || n.includes('singer')) return '🎤'
  if (n.includes('drum')) return '🥁'
  if (n.includes('guitar')) return '🎸'
  if (n.includes('bass')) return '🎸'
  if (n.includes('piano') || n.includes('keyboard')) return '🎹'
  if (n.includes('violin')) return '🎻'
  if (n.includes('trumpet')) return '🎺'
  if (n.includes('sax')) return '🎷'
  return '🎵'
}

function StatCard({ icon, label, value }) {
  return (
    <div style={{ padding: 20, background: 'var(--bg-soft)', borderRadius: 20, border: '1px solid var(--line)' }}>
      <div style={{ marginBottom: 12 }}>{icon}</div>
      <div style={{ fontSize: 24, fontWeight: 900 }}>{value}</div>
      <div style={{ fontSize: 12, opacity: 0.6, textTransform: 'uppercase', letterSpacing: 1 }}>{label}</div>
    </div>
  )
}

function AdminUserManagement() {
  const { musicians, sendAdminInvite } = useApp()
  const [search, setSearch] = useState('')
  const [selectedUser, setSelectedUser] = useState(null)
  const [inviteMessage, setInviteMessage] = useState('')
  const [sending, setSending] = useState(false)

  const filtered = musicians.filter(m =>
    m.name.toLowerCase().includes(search.toLowerCase())
  ).slice(0, 5)

  async function handleSendInvite() {
    if (!selectedUser || !inviteMessage.trim()) return
    setSending(true)
    const res = await sendAdminInvite(selectedUser.id, inviteMessage)
    if (res.success) {
      alert('Invitation sent!')
      setSelectedUser(null)
      setInviteMessage('')
    } else {
      alert(res.error)
    }
    setSending(false)
  }

  return (
    <div style={{ marginTop: 32 }}>
      <h3 style={{ marginBottom: 16 }}>User Management</h3>
      <input
        className="field input"
        placeholder="Search for a user to invite..."
        value={search}
        onChange={e => setSearch(e.target.value)}
      />

      {search.length > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 12 }}>
          {filtered.map(m => (
            <div key={m.id} className="match-row" style={{ padding: 12, background: 'var(--bg-soft)', borderRadius: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontWeight: 600 }}>{m.name}</div>
              <button className="btn btn-primary" style={{ padding: '4px 12px', fontSize: 11 }} onClick={() => setSelectedUser(m)}>Invite</button>
            </div>
          ))}
        </div>
      )}

      {selectedUser && (
        <div style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.8)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
          <div style={{ background: 'var(--bg-elevated)', padding: 24, borderRadius: 24, width: '100%', maxWidth: 400, border: '1px solid var(--line-strong)' }}>
            <h3 style={{ marginTop: 0 }}>Invite @{selectedUser.name}</h3>
            <textarea
              className="field textarea"
              placeholder="Type your message or invitation details..."
              value={inviteMessage}
              onChange={e => setInviteMessage(e.target.value)}
              rows={4}
              style={{ width: '100%', borderRadius: 12 }}
            />
            <div style={{ display: 'flex', gap: 12, marginTop: 20 }}>
              <button className="btn btn-block" onClick={() => setSelectedUser(null)}>Cancel</button>
              <button className="btn btn-primary btn-block" disabled={sending} onClick={handleSendInvite}>
                {sending ? 'Sending...' : 'Send Invite'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
