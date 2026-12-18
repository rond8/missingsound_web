import { useState, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Users, Search, Filter, Music, MapPin, Star, ShieldCheck } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { ACCOUNT_TYPES } from '../data/options.js'
import AvatarCircle from '../components/AvatarCircle.jsx'

export default function Community() {
  const navigate = useNavigate()
  const { musicians, musiciansLoading } = useApp()
  const [search, setSearch] = useState('')
  const [selectedInstrument, setSelectedInstrument] = useState('All')
  const [selectedAccountType, setSelectedAccountType] = useState('All')

  const instruments = useMemo(() => {
    const set = new Set(['All'])
    musicians.forEach(m => {
      m.instruments?.forEach(i => set.add(i))
    })
    return Array.from(set)
  }, [musicians])

  const filtered = useMemo(() => {
    return musicians.filter(m => {
      const matchesSearch = m.name.toLowerCase().includes(search.toLowerCase()) ||
                           m.location.toLowerCase().includes(search.toLowerCase())
      const matchesInstrument = selectedInstrument === 'All' ||
                               m.instruments?.includes(selectedInstrument)
      const matchesAccountType = selectedAccountType === 'All' ||
                               (m.accountType || 'Band Member') === selectedAccountType
      return matchesSearch && matchesInstrument && matchesAccountType
    })
  }, [musicians, search, selectedInstrument, selectedAccountType])

  return (
    <div className="app-screen">
      <div className="section-title">
        <div>
          <span className="eyebrow">The Collective</span>
          <h2>Community</h2>
        </div>
        <div style={{ background: 'rgba(255,255,255,0.05)', padding: '8px 12px', borderRadius: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Users size={18} color="var(--amber)" />
          <span style={{ fontSize: 13, fontWeight: 700 }}>{musicians.length}</span>
        </div>
      </div>

      <div style={{ marginBottom: 24, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ position: 'relative' }}>
          <Search size={18} style={{ position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)', opacity: 0.4 }} />
          <input
            className="field input"
            placeholder="Search musicians by name or location..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            style={{ paddingLeft: 46, marginBottom: 0 }}
          />
        </div>

        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4, scrollbarWidth: 'none' }}>
          {instruments.map(inst => (
            <button
              key={inst}
              className={`chip${selectedInstrument === inst ? ' selected' : ''}`}
              onClick={() => setSelectedInstrument(inst)}
              style={{ whiteSpace: 'nowrap' }}
            >
              {inst}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4, scrollbarWidth: 'none' }}>
          {['All', ...ACCOUNT_TYPES].map(t => (
            <button
              key={t}
              className={`chip${selectedAccountType === t ? ' selected' : ''}`}
              onClick={() => setSelectedAccountType(t)}
              style={{ whiteSpace: 'nowrap' }}
            >
              {t === 'All' ? 'All types' : t}
            </button>
          ))}
        </div>
      </div>

      {musiciansLoading ? (
        <div className="empty-state">
          <div className="spinner" style={{ width: 40, height: 40 }} />
        </div>
      ) : filtered.length === 0 ? (
        <div className="empty-state">
          <Search size={48} style={{ opacity: 0.2, marginBottom: 16 }} />
          <h3>No musicians found</h3>
          <p>Try adjusting your filters or search terms.</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {filtered.map(m => (
            <div
              key={m.id}
              onClick={() => navigate(`/profile/${m.id}`)}
              style={{
                background: 'var(--bg-soft)',
                borderRadius: 20,
                padding: 16,
                border: '1px solid var(--line)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                cursor: 'pointer'
              }}
            >
              <AvatarCircle url={m.avatarUrl} name={m.name} swatch={m.swatch} size={64} />

              <div style={{ marginTop: 12, fontWeight: 700, fontSize: 15, width: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
                {m.name}
                {m.isVerified && <ShieldCheck size={15} color="#FFD700" />}
              </div>

              <div style={{
                marginTop: 6,
                fontSize: 9,
                fontWeight: 800,
                letterSpacing: 0.5,
                textTransform: 'uppercase',
                padding: '3px 10px',
                borderRadius: 999,
                background: m.accountType === 'Producer' ? 'rgba(179, 18, 42, 0.25)'
                  : m.accountType === 'Audio Engineer' ? 'rgba(0, 125, 255, 0.2)'
                  : m.accountType === 'Solo Artist' ? 'rgba(242, 169, 59, 0.2)'
                  : m.accountType === 'Songwriter' ? 'rgba(92, 165, 149, 0.2)'
                  : m.accountType === 'Audience / Listener' ? 'rgba(255,255,255,0.08)'
                  : 'rgba(193, 68, 60, 0.2)',
                color: 'var(--amber)',
                border: '1px solid rgba(242, 169, 59, 0.3)'
              }}>
                {m.accountType || 'Band Member'}
              </div>
              {m.openForClients && (
                <div style={{ marginTop: 4, fontSize: 9, fontWeight: 800, color: '#4CAF50' }}>
                  ✓ Open for clients
                </div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 4, opacity: 0.6, fontSize: 11 }}>
                <MapPin size={10} />
                {m.location}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, justifyContent: 'center', marginTop: 12 }}>
                {m.instruments?.slice(0, 2).map(i => (
                  <span key={i} style={{ fontSize: 9, background: 'rgba(255,255,255,0.05)', padding: '2px 6px', borderRadius: 4, border: '1px solid rgba(255,255,255,0.1)' }}>
                    {i}
                  </span>
                ))}
              </div>

              <div style={{ marginTop: 'auto', paddingTop: 12, width: '100%', display: 'flex', justifyContent: 'center', gap: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <Star size={12} color="var(--amber)" fill="var(--amber)" />
                  <span style={{ fontSize: 12, fontWeight: 700 }}>{m.points || 0}</span>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div style={{ height: 100 }} />
    </div>
  )
}
