import { NavLink } from 'react-router-dom'
import { useMemo, useState } from 'react'
import {
  X, Music, Tv, Heart, Mic2, Settings, LogOut, User, TrendingUp, Trophy, Users, MessageSquare,
  Plus, Layers, ChevronDown, Radio, Map as MapIcon, CalendarDays, Award, Sparkles, Video, Search, Coffee, Star
} from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'

/*
  The bottom bar already covers Home, Swipe, Tools, Matches and Gigs, and the
  Tools page covers AirJam, Gear, Tutorials, etc. — so the drawer only holds
  what is NOT reachable in one tap elsewhere: 4 quick tiles, a short list of
  grouped links, and a search box that filters everything at once.
*/
const QUICK = [
  { to: '/map', icon: MapIcon, label: 'Map' },
  { to: '/live-sessions', icon: Video, label: '1-on-1 Live' },
  { to: '/jammeet', icon: Radio, label: 'JamMeet' },
  { to: '/events', icon: CalendarDays, label: 'Events' }
]

const GROUPS = [
  {
    id: 'community',
    title: 'Community',
    links: [
      { to: '/community', icon: Users, label: 'Community' },
      { to: '/community/chat', icon: MessageSquare, label: 'Community Chat' },
      { to: '/bands', icon: Users, label: 'Bands & Lineups' },
      { to: '/auditions', icon: Mic2, label: 'Auditions' },
      { to: '/leaderboard', icon: Trophy, label: 'Leaderboard' },
      { to: '/awards', icon: Award, label: 'Nomination Awards' }
    ]
  },
  {
    id: 'watch',
    title: 'Create & Watch',
    links: [
      { to: '/cards', icon: Layers, label: 'Artist Cards' },
      { to: '/samples', icon: Plus, label: 'Post to Feed' },
      { to: '/cover-bounties', icon: Sparkles, label: 'This Cover' },
      { to: '/tv', icon: Tv, label: 'Missing Sound TV' },
      { to: '/matches', icon: Heart, label: 'My Matches' },
      { to: '/songs', icon: Star, label: 'Song Ratings' },
      { to: '/feed', icon: Music, label: 'Audio Feed' }
    ]
  }
]

export default function Sidebar({ isOpen, onClose }) {
  const { profile, signOut } = useApp()
  const [openSection, setOpenSection] = useState('community')
  const [query, setQuery] = useState('')

  const allLinks = useMemo(() => [...QUICK, ...GROUPS.flatMap((g) => g.links)], [])
  const q = query.trim().toLowerCase()
  const results = q ? allLinks.filter((l) => l.label.toLowerCase().includes(q)) : null

  function close() {
    setQuery('')
    onClose()
  }

  return (
    <>
      {isOpen && <div className="sidebar-backdrop" onClick={close} />}

      <aside className={`sidebar-drawer ${isOpen ? 'open' : ''}`} aria-hidden={!isOpen} aria-label="Menu">
        <header className="sd-head">
          <div className="sd-head__top">
            <span className="brand">MISSING SOUND</span>
            <button className="btn-ghost sd-close" onClick={close} aria-label="Close menu">
              <X size={22} />
            </button>
          </div>
          {profile && (
            <NavLink to="/profile" onClick={close} className="sd-profile">
              <div className="sd-avatar" style={{ background: profile.swatch || 'var(--accent)' }}>
                {profile.name?.[0] || '?'}
              </div>
              <div className="sd-profile__text">
                <strong>{profile.name}</strong>
                <span>{profile.location || 'View profile'}</span>
              </div>
            </NavLink>
          )}
          <label className="sd-search">
            <Search size={16} />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search menu…"
              aria-label="Search menu"
            />
          </label>
        </header>

        <nav className="sd-body">
          {results ? (
            results.length ? (
              <div className="sd-list">
                {results.map((l) => (
                  <SidebarLink key={l.to} {...l} onClick={close} />
                ))}
              </div>
            ) : (
              <p className="sd-none">Nothing matches “{query}”.</p>
            )
          ) : (
            <>
              <div className="sd-quick">
                {QUICK.map(({ to, icon: Icon, label }) => (
                  <NavLink key={to} to={to} onClick={close} className={({ isActive }) => `sd-tile${isActive ? ' active' : ''}`}>
                    <Icon size={22} />
                    <span>{label}</span>
                  </NavLink>
                ))}
              </div>

              {GROUPS.map((g) => (
                <SidebarSection
                  key={g.id}
                  title={g.title}
                  count={g.links.length}
                  open={openSection === g.id}
                  onToggle={() => setOpenSection((cur) => (cur === g.id ? null : g.id))}
                >
                  {g.links.map((l) => (
                    <SidebarLink key={l.to} {...l} onClick={close} />
                  ))}
                </SidebarSection>
              ))}

              {profile?.role === 'admin' && (
                <div className="sd-list" style={{ marginTop: 8 }}>
                  <SidebarLink to="/admin" icon={TrendingUp} label="Admin Insights" onClick={close} />
                </div>
              )}
            </>
          )}
        </nav>

        <footer className="sd-foot">
          <NavLink to="/settings" onClick={close} className="sd-foot__btn">
            <Settings size={17} /> Settings
          </NavLink>
          <a className="sd-foot__btn" href="https://buymeacoffee.com/rondosio81" target="_blank" rel="noopener noreferrer">
            <Coffee size={17} /> Support
          </a>
          <button
            className="sd-foot__btn sd-foot__btn--out"
            onClick={() => {
              signOut()
              close()
            }}
          >
            <LogOut size={17} /> Sign out
          </button>
        </footer>
      </aside>
    </>
  )
}

function SidebarSection({ title, count, open, onToggle, children }) {
  return (
    <div className={`sd-section${open ? ' open' : ''}`}>
      <button className="sd-section__head" onClick={onToggle} aria-expanded={open}>
        <span>{title}</span>
        <span className="sd-section__meta">
          <em>{count}</em>
          <ChevronDown size={15} />
        </span>
      </button>
      {open && <div className="sd-list">{children}</div>}
    </div>
  )
}

function SidebarLink({ to, icon: Icon, label, onClick }) {
  return (
    <NavLink to={to} onClick={onClick} className={({ isActive }) => `sidebar-link${isActive ? ' active' : ''}`}>
      <Icon size={18} />
      {label}
    </NavLink>
  )
}
