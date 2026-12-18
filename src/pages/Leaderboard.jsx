import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { Trophy, Award, Star, ChevronRight, ChevronLeft, Users, Globe2, MapPin, Building2, Search } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'
import { parseLocation, groupByArea } from '../lib/location'
import AvatarCircle from '../components/AvatarCircle.jsx'
import SeasonProgress from '../components/SeasonProgress.jsx'

const TABS = [
  { id: 'musicians', label: 'Musicians', icon: Users },
  { id: 'regions', label: 'Regions', icon: Globe2 },
  { id: 'cities', label: 'Cities', icon: Building2 }
]

export default function Leaderboard() {
  const navigate = useNavigate()
  const { profile } = useApp()
  const [users, setUsers] = useState([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('musicians')
  const [scope, setScope] = useState('all') // musicians tab: all | region | city
  const [area, setArea] = useState(null) // { kind: 'region'|'city', key, label }
  const [cityFilter, setCityFilter] = useState(null)
  const [areaQuery, setAreaQuery] = useState('')

  useEffect(() => {
    async function fetchLeaderboard() {
      try {
        setLoading(true)
        const { data, error } = await supabase
          .from('profiles')
          .select('id, name, avatar_url, swatch, recommend_points, instruments, location')
          .order('recommend_points', { ascending: false })
          .limit(1000)
        if (error) throw error
        setUsers(data || [])
      } catch (err) {
        console.error('Leaderboard error:', err)
      } finally {
        setLoading(false)
      }
    }
    fetchLeaderboard()
  }, [])

  const mine = useMemo(() => parseLocation(profile?.location), [profile?.location])
  const regions = useMemo(() => groupByArea(users, 'region'), [users])
  const cities = useMemo(() => groupByArea(users, 'city'), [users])

  const musicians = useMemo(() => {
    if (scope === 'region' && mine.region) return users.filter((u) => parseLocation(u.location).region?.key === mine.region.key)
    if (scope === 'city' && mine.city) return users.filter((u) => parseLocation(u.location).city?.key === mine.city.key)
    return users
  }, [users, scope, mine])

  const groups = (tab === 'regions' ? regions : cities).filter((g) => !areaQuery.trim() || g.label.toLowerCase().includes(areaQuery.trim().toLowerCase()))
  const areaMembers = useMemo(() => {
    if (!area) return []
    const src = area.kind === 'region' ? regions : cities
    const g = src.find((x) => x.key === area.key)
    let list = g ? g.members : []
    if (area.kind === 'region' && cityFilter) list = list.filter((u) => parseLocation(u.location).city?.key === cityFilter)
    return list
  }, [area, regions, cities, cityFilter])
  const areaCities = useMemo(() => {
    if (!area || area.kind !== 'region') return []
    const g = regions.find((x) => x.key === area.key)
    return g ? groupByArea(g.members, 'city').slice(0, 12) : []
  }, [area, regions])
  const myKey = tab === 'regions' ? mine.region?.key : mine.city?.key
  const myGroupIdx = (tab === 'regions' ? regions : cities).findIndex((g) => g.key === myKey)
  const maxTotal = groups[0]?.total || 1

  return (
    <div className="app-screen">
      <div className="section-title">
        <div>
          <span className="eyebrow">The Best of</span>
          <h2>Leaderboard</h2>
        </div>
        <div style={{ background: 'var(--accent-soft)', padding: '8px 12px', borderRadius: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
          <Trophy size={18} color="var(--amber)" />
          <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--amber)' }}>
            {tab === 'musicians' ? 'Top 20' : `${groups.length} ${tab}`}
          </span>
        </div>
      </div>

      <p className="field-hint" style={{ marginBottom: 16 }}>
        Ranked by Recommend Points. Send Mega Likes in the feed to boost your favorite musicians — and your region!
      </p>

      <div className="lb-tabs" role="tablist">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button key={id} role="tab" aria-selected={tab === id} className={`lb-tab${tab === id ? ' active' : ''}`} onClick={() => { setTab(id); setArea(null); setCityFilter(null); setAreaQuery('') }}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {tab === 'musicians' && <SeasonProgress />}

      {loading ? (
        <div className="empty-state"><div className="spinner" style={{ width: 40, height: 40 }} /></div>
      ) : tab === 'musicians' ? (
        <>
          <div className="lb-scope">
            <button className={`chip${scope === 'all' ? ' selected' : ''}`} onClick={() => setScope('all')}>Everyone</button>
            <button className={`chip${scope === 'region' ? ' selected' : ''}`} disabled={!mine.region} onClick={() => setScope('region')}>
              {mine.region ? `My region · ${mine.region.label}` : 'My region'}
            </button>
            <button className={`chip${scope === 'city' ? ' selected' : ''}`} disabled={!mine.city} onClick={() => setScope('city')}>
              {mine.city ? `My city · ${mine.city.label}` : 'My city'}
            </button>
          </div>
          {musicians.length === 0 ? (
            <div className="empty-state"><h3>No musicians here yet</h3><p>Be the first to put your area on the board.</p></div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {musicians.slice(0, 20).map((user, index) => (
                <button key={user.id} className={`lb-row${user.id === profile?.id ? ' mine' : ''}`} onClick={() => navigate(`/profile/${user.id}`)}>
                  <div className={`lb-rank${index < 3 ? ' top' : ''}`}>{index + 1}</div>
                  <AvatarCircle url={user.avatar_url} name={user.name} swatch={user.swatch} size={46} />
                  <div className="lb-main">
                    <div className="lb-name">{user.name}{index === 0 && <Award size={14} color="#ffd166" />}</div>
                    <div className="lb-sub">{user.instruments?.slice(0, 2).join(', ')} · {user.location}</div>
                  </div>
                  <div className="lb-pts"><b>{user.recommend_points || 0}<Star size={13} fill="currentColor" /></b><small>Points</small></div>
                  <ChevronRight size={18} style={{ opacity: 0.25, flex: 'none' }} />
                </button>
              ))}
            </div>
          )}
        </>
      ) : area ? (
        <>
          <button className="btn btn-ghost" style={{ padding: '4px 0', marginBottom: 8, gap: 4 }} onClick={() => { setArea(null); setCityFilter(null) }}>
            <ChevronLeft size={18} /> All {tab}
          </button>
          <div className="lb-area-head">
            <span className="eyebrow">Top artists from</span>
            <h3>{area.label}</h3>
            <span className="lb-sub">{areaMembers.length} artist{areaMembers.length === 1 ? '' : 's'} · {areaMembers.reduce((n, u) => n + (u.recommend_points || 0), 0)} points</span>
          </div>
          {areaCities.length > 1 && (
            <div className="lb-scope">
              <button className={`chip${!cityFilter ? ' selected' : ''}`} onClick={() => setCityFilter(null)}>All cities</button>
              {areaCities.map((c) => (
                <button key={c.key} className={`chip${cityFilter === c.key ? ' selected' : ''}`} onClick={() => setCityFilter(c.key)}>
                  {c.label} · {c.members.length}
                </button>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {areaMembers.slice(0, 50).map((user, index) => (
              <button key={user.id} className={`lb-row${user.id === profile?.id ? ' mine' : ''}`} onClick={() => navigate(`/profile/${user.id}`)}>
                <div className={`lb-rank${index < 3 ? ' top' : ''}`}>{index + 1}</div>
                <AvatarCircle url={user.avatar_url} name={user.name} swatch={user.swatch} size={46} />
                <div className="lb-main">
                  <div className="lb-name">{user.name}{index === 0 && <Award size={14} color="#ffd166" />}</div>
                  <div className="lb-sub">{user.instruments?.slice(0, 2).join(', ')} · {user.location}</div>
                </div>
                <div className="lb-pts"><b>{user.recommend_points || 0}<Star size={13} fill="currentColor" /></b><small>Points</small></div>
                <ChevronRight size={18} style={{ opacity: 0.25, flex: 'none' }} />
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <label className="sd-search" style={{ marginBottom: 14 }}>
            <Search size={16} />
            <input type="search" value={areaQuery} onChange={(e) => setAreaQuery(e.target.value)} placeholder={tab === 'regions' ? 'Find a region, e.g. Batangas' : 'Find a city, e.g. Lipa'} aria-label="Search areas" />
          </label>
          {myKey && !areaQuery && (
            <button className="lb-you" style={{ width: '100%', textAlign: 'left', color: 'inherit', font: 'inherit', cursor: 'pointer' }}
              onClick={() => myGroupIdx >= 0 && setArea({ kind: tab === 'regions' ? 'region' : 'city', ...(tab === 'regions' ? mine.region : mine.city) })}>
              <div className="lb-you__rank">{myGroupIdx >= 0 ? `#${myGroupIdx + 1}` : '—'}</div>
              <div style={{ flex: 1 }}>
                <strong>Your {tab === 'regions' ? 'region' : 'city'}: {(tab === 'regions' ? mine.region : mine.city).label}</strong>
                <span>Tap to see its top artists</span>
              </div>
              <ChevronRight size={18} style={{ opacity: 0.5 }} />
            </button>
          )}
          {!myKey && !areaQuery && (
            <p className="field-hint" style={{ marginBottom: 14 }}>
              Add a city to your profile (e.g. “Lipa City, Batangas”) to see where your area ranks.
            </p>
          )}
          {groups.length === 0 ? (
            <div className="empty-state"><h3>No {tab} found</h3><p>Musicians with a location in their profile will show up here.</p></div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {groups.slice(0, 50).map((g, i) => (
                <button key={g.key} className={`lb-row${g.key === myKey ? ' mine' : ''}`} onClick={() => setArea({ kind: tab === 'regions' ? 'region' : 'city', key: g.key, label: g.label })}>
                  <div className={`lb-rank${i < 3 ? ' top' : ''}`}>{i + 1}</div>
                  <div className="lb-main">
                    <div className="lb-name">
                      <MapPin size={14} color="var(--accent)" style={{ flex: 'none' }} />
                      {g.label}{i === 0 && !areaQuery && <Award size={14} color="#ffd166" />}
                    </div>
                    <div className="lb-sub">{g.members.length} artist{g.members.length === 1 ? '' : 's'} · top: {g.members[0].name}</div>
                    <div className="lb-bar"><i style={{ width: `${Math.max(4, (g.total / maxTotal) * 100)}%` }} /></div>
                  </div>
                  <div className="lb-pts"><b>{g.total}<Star size={13} fill="currentColor" /></b><small>Total</small></div>
                  <ChevronRight size={18} style={{ opacity: 0.25, flex: 'none' }} />
                </button>
              ))}
            </div>
          )}
        </>
      )}

      <div style={{ height: 100 }} />
    </div>
  )
}
