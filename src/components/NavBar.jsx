import { NavLink, useLocation } from 'react-router-dom'
import { Music, Speaker, CircleUser, Home, Wrench } from 'lucide-react'

export default function NavBar() {
  const location = useLocation()

  const tap = (to) => () => {
    try { navigator.vibrate && navigator.vibrate(8) } catch {}
    if (location.pathname === to) window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <nav className="nav-bar" aria-label="Main navigation">
      <NavLink to="/home" onClick={tap('/home')} className={({ isActive }) => `nav-tab${isActive ? ' active' : ''}`}>
        <Home size={20} />
        Home
      </NavLink>
      <NavLink to="/discover" onClick={tap('/discover')} className={({ isActive }) => `nav-tab${isActive ? ' active' : ''}`}>
        <CircleUser size={20} />
        Swipe
      </NavLink>
      <NavLink to="/tools" onClick={tap('/tools')} className={({ isActive }) => `nav-tab${isActive ? ' active' : ''}`}>
        <Wrench size={20} />
        Tools
      </NavLink>
      <NavLink to="/feed" onClick={tap('/feed')} className={({ isActive }) => `nav-tab${isActive ? ' active' : ''}`}>
        <Music size={20} />
        Audio Feed
      </NavLink>
      <NavLink to="/gigs" onClick={tap('/gigs')} className={({ isActive }) => `nav-tab${isActive ? ' active' : ''}`}>
        <Speaker size={20} />
        Gigs
      </NavLink>
    </nav>
  )
}
