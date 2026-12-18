import { useState, useMemo, useEffect } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { Search as SearchIcon, Music, UserPlus, Plus } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { POST_CATEGORIES, ACCOUNT_TYPES } from '../data/options.js'
import AvatarCircle from '../components/AvatarCircle.jsx'

export default function Search() {
  const { fetchAllSamples, musicians } = useApp()
  const [samples, setSamples] = useState([])
  const [search, setSearch] = useState('')
  const [selectedCategory, setSelectedCategory] = useState('All')
  const [selectedAccountType, setSelectedAccountType] = useState('All')
  const [openClientsOnly, setOpenClientsOnly] = useState(false)
  const [searchMode, setSearchMode] = useState('Sounds') // 'Sounds' or 'Users'
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  useEffect(() => {
    let active = true
    setLoading(true)
    fetchAllSamples().then(data => {
      if (active) {
        setSamples(data || [])
        setLoading(false)
      }
    }).catch(err => {
      console.error('Search fetch error:', err)
      if (active) setLoading(false)
    })
    return () => { active = false }
  }, [fetchAllSamples])

  const filtered = useMemo(() => {
    const q = search.toLowerCase()

    if (searchMode === 'Users') {
      if (!musicians) return []
      return musicians.filter(u => {
        const uName = (u.name || '').toLowerCase()
        const uBio = (u.bio || '').toLowerCase()
        const uInstr = (u.instruments || []).join(' ').toLowerCase()
        const uType = (u.accountType || 'Band Member').toLowerCase()
        const matchesType = selectedAccountType === 'All' || (u.accountType || 'Band Member') === selectedAccountType
        if (!matchesType) return false
        if (openClientsOnly && !u.openForClients) return false
        return (uName.includes(q) || uBio.includes(q) || uInstr.includes(q) || uType.includes(q))
      })
    }

    if (!samples) return []
    return samples.filter(s => {
      const sName = (s.name || '').toLowerCase()
      const sCaption = (s.caption || '').toLowerCase()
      const sContent = (s.content || '').toLowerCase()
      const sAuthor = (s.author?.name || '').toLowerCase()

      const matchesSearch = sName.includes(q) || sCaption.includes(q) || sContent.includes(q) || sAuthor.includes(q)
      const matchesCategory = selectedCategory === 'All' || s.category === selectedCategory
      return matchesSearch && matchesCategory
    })
  }, [samples, musicians, search, selectedCategory, selectedAccountType, openClientsOnly, searchMode])

  const suggestions = useMemo(() => {
    if (!search.trim()) return []
    const results = []
    samples.forEach(s => {
      const sName = (s.name || '').toLowerCase()
      const sAuthor = (s.author?.name || '').toLowerCase()
      const q = search.toLowerCase()
      if (sAuthor.includes(q)) results.push({ type: 'musician', text: s.author.name })
      if (sName.includes(q)) results.push({ type: 'sound', text: s.name })
    })
    const unique = Array.from(new Set(results.map(JSON.stringify))).map(JSON.parse)
    return unique.slice(0, 5)
  }, [search, samples])

  return (
    <div className="app-screen" onClick={() => setShowSuggestions(false)}>
      <div className="section-title">
        <div>
          <span className="eyebrow">Discover Music</span>
          <h2>Search</h2>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, marginBottom: 20 }} onClick={e => e.stopPropagation()}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: 1 }}>
            <SearchIcon
              size={18}
              style={{ position: 'absolute', left: 16, top: '50%', transform: 'translateY(-50%)', opacity: 0.7, color: 'var(--amber)' }}
            />
            <input
              className="field input"
              placeholder={searchMode === 'Users' ? "Search musicians by name or instrument..." : "Search titles or musicians..."}
              value={search}
              onFocus={() => setShowSuggestions(true)}
              onChange={(e) => setSearch(e.target.value)}
              style={{ paddingLeft: 46, width: '100%', marginBottom: 0 }}
            />
            {showSuggestions && suggestions.length > 0 && searchMode === 'Sounds' && (
              <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: 'var(--bg-elevated)', borderRadius: 12, marginTop: 4, padding: 8, boxShadow: 'var(--shadow)', zIndex: 30 }}>
                {suggestions.map((s, i) => (
                  <button
                    key={i}
                    className="btn-ghost"
                    style={{ width: '100%', justifyContent: 'flex-start', padding: '10px 12px', fontSize: 13, gap: 10 }}
                    onClick={() => { setSearch(s.text); setShowSuggestions(false); }}
                  >
                    {s.type === 'musician' ? <UserPlus size={14} /> : <Music size={14} />}
                    {s.text}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', gap: 8 }}>
          {['Sounds', 'Users'].map(m => (
            <button
              key={m}
              className={`chip${searchMode === m ? ' selected' : ''}`}
              onClick={() => setSearchMode(m)}
              style={{ padding: '6px 12px', fontSize: 11, background: searchMode === m ? 'var(--amber)' : 'var(--bg-elevated)' }}
            >
              {m}
            </button>
          ))}
        </div>

        {searchMode === 'Users' && (
          <div className="filter-row" style={{ padding: '0 4px', margin: 0 }}>
            {['All', ...ACCOUNT_TYPES].map(t => (
              <button
                key={t}
                className={`chip${selectedAccountType === t ? ' selected' : ''}`}
                onClick={() => setSelectedAccountType(t)}
                style={{ padding: '6px 12px', fontSize: 11 }}
              >
                {t}
              </button>
            ))}
            <button
              className={`chip${openClientsOnly ? ' selected' : ''}`}
              onClick={() => setOpenClientsOnly((v) => !v)}
              style={{ padding: '6px 12px', fontSize: 11 }}
            >
              Open for clients
            </button>
          </div>
        )}

        {searchMode === 'Sounds' && (
          <div className="filter-row" style={{ padding: '0 4px', margin: 0 }}>
            {['All', ...POST_CATEGORIES].map(c => (
              <button
                key={c}
                className={`chip${selectedCategory === c ? ' selected' : ''}`}
                onClick={() => setSelectedCategory(c)}
                style={{ padding: '6px 12px', fontSize: 11 }}
              >
                {c}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="search-results">
        {loading ? (
          <div className="empty-state">
            <div className="spinner" style={{ width: 40, height: 40 }} />
          </div>
        ) : filtered.length === 0 ? (
          <div className="empty-state">
            <Music size={48} style={{ opacity: 0.2, marginBottom: 16 }} />
            <h3>No results found</h3>
            <p>Try searching for something else.</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {searchMode === 'Users' ? (
              filtered.map(u => (
                <div
                  key={u.id}
                  onClick={() => navigate(`/profile/${u.id}`)}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '12px',
                    background: 'var(--bg-soft)',
                    borderRadius: 12,
                    border: '1px solid var(--line)',
                    cursor: 'pointer'
                  }}
                >
                  <AvatarCircle url={u.avatarUrl} name={u.name} swatch={u.swatch} size={40} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 15, display: 'flex', alignItems: 'center', gap: 4 }}>
                      {u.name}
                      {u.isVerified && <div style={{ width: 14, height: 14, background: 'var(--amber)', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 8, color: '#000' }}>✓</div>}
                    </div>
                    <div style={{ fontSize: 12, opacity: 0.6 }}>{u.accountType || 'Band Member'} &middot; {u.instruments?.slice(0, 2).join(', ')} &middot; {u.location}</div>
                  </div>
                  <UserPlus size={18} style={{ opacity: 0.5 }} />
                </div>
              ))
            ) : (
              filtered.map(s => (
                <div
                  key={s.id}
                  onClick={() => navigate('/feed', { state: { initialSampleId: s.id } })}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '12px',
                    background: 'var(--bg-soft)',
                    borderRadius: 12,
                    border: '1px solid var(--line)',
                    cursor: 'pointer'
                  }}
                >
                  <AvatarCircle
                    url={s.author?.avatarUrl}
                    name={s.author?.name}
                    swatch={s.author?.swatch}
                    size={40}
                  />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{s.name}</div>
                    <div style={{ fontSize: 12, opacity: 0.6 }}>@{s.author?.name} &middot; {s.category}</div>
                  </div>
                  <Music size={18} color="var(--amber)" style={{ flexShrink: 0 }} />
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  )
}
