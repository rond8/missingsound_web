import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { Bell, Search, Menu, Megaphone, Tv, Heart } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'

export default function GlobalHeader({ onMenuClick }) {
  const { unreadCount, useMegaphone, profile, matches } = useApp()
  const location = useLocation()
  const [seenMatches, setSeenMatches] = useState(false)
  useEffect(() => { if (location.pathname === '/matches') setSeenMatches(true) }, [location.pathname])
  const showMatchBadge = matches.length > 0 && !seenMatches
  const [ring, setRing] = useState(false)
  const [tvLive, setTvLive] = useState(false)
  const prevCount = useRef(unreadCount)

  async function handleMegaphone() {
    if (!profile) return
    if (profile.coins < 10) {
      alert('You need 10 coins to use the Megaphone!')
      return
    }

    const message = prompt('Broadcast a message to everyone? (Costs 10 coins)', '')
    if (!message || !message.trim()) return

    const res = await useMegaphone(message)
    if (res.success) {
      alert('Message broadcasted to everyone! 📢')
    } else {
      alert(res.error)
    }
  }

  useEffect(() => {
    let cancelled = false
    async function checkLive() {
      const { count } = await supabase
        .from('tv_slots')
        .select('*', { count: 'exact', head: true })
        .eq('is_live', true)
      if (!cancelled) setTvLive((count || 0) > 0)
    }
    checkLive()
    const channel = supabase
      .channel('tv_live_dot')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'tv_slots' }, () => checkLive())
      .subscribe()
    return () => {
      cancelled = true
      supabase.removeChannel(channel)
    }
  }, [])

  useEffect(() => {
    if (unreadCount > prevCount.current) {
      setRing(true)
      const t = setTimeout(() => setRing(false), 620)
      prevCount.current = unreadCount
      return () => clearTimeout(t)
    }
    prevCount.current = unreadCount
  }, [unreadCount])

  return (
    <header className="global-header">
      <div className="gh-side">
        <button className="btn-ghost gh-menu" onClick={onMenuClick} aria-label="Open menu">
          <Menu size={22} />
        </button>
        <span className="brand gh-brand">MISSING SOUND</span>
      </div>
      <div className="gh-actions">
        <Link to="/tv" className="bell-btn gh-tv" aria-label="Missing Sound TV" title="Missing Sound TV">
          <Tv size={19} color={tvLive ? 'var(--venue-red)' : undefined} />
          {tvLive && <span className="gh-live" aria-hidden="true" />}
        </Link>
        <Link to="/matches" className="bell-btn" aria-label="Matches" title="Matches">
          <Heart size={19} color={location.pathname === '/matches' ? 'var(--accent)' : undefined} fill={location.pathname === '/matches' ? 'var(--accent)' : 'none'} />
          {showMatchBadge && <span className="bell-badge">{matches.length > 9 ? '9+' : matches.length}</span>}
        </Link>
        <button className="bell-btn gh-megaphone" onClick={handleMegaphone} aria-label="Megaphone" title="Megaphone (10 coins)">
          <Megaphone size={19} color="var(--amber)" />
        </button>
        <Link to="/notifications" className={`bell-btn${ring ? ' ring' : ''}`} aria-label="Notifications">
          <Bell size={19} />
          {unreadCount > 0 && <span className="bell-badge">{unreadCount > 9 ? '9+' : unreadCount}</span>}
        </Link>
        <Link to="/search" className="bell-btn" aria-label="Search" title="Search">
          <Search size={19} />
        </Link>
      </div>
    </header>
  )
}
