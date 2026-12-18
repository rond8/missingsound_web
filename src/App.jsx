import React, { useEffect, useRef, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import { useApp } from './context/AppContext.jsx'
import NavBar from './components/NavBar.jsx'
import AppPoster from './components/AppPoster.jsx'
import GlobalHeader from './components/GlobalHeader.jsx'
import { showBanner, hideBanner } from './lib/adMob'
import Landing from './pages/Landing.jsx'
import { X, ExternalLink, CalendarDays } from 'lucide-react'
import Login from './pages/Login.jsx'
import ResetPassword from './pages/ResetPassword.jsx'
import SignUp from './pages/SignUp.jsx'
import SignUpAccount from './pages/SignUpAccount.jsx'
import ChooseAccountType from './pages/ChooseAccountType.jsx'
import Onboarding from './pages/Onboarding.jsx'
import Discover from './pages/Discover.jsx'
import Matches from './pages/Matches.jsx'
import Chat from './pages/Chat.jsx'
import Gigs from './pages/Gigs.jsx'
import GigDetail from './pages/GigDetail.jsx'
import NewGig from './pages/NewGig.jsx'
import EditGig from './pages/EditGig.jsx'
import Profile from './pages/Profile.jsx'
import CreatorRewards from './pages/CreatorRewards.jsx'
import CoverBounties from './pages/CoverBounties.jsx'
import VideoCalls from './pages/VideoCalls.jsx'
import UserProfile from './pages/UserProfile.jsx'
import Tutorial from './pages/Tutorial.jsx'
import PostManager from './pages/PostManager.jsx'
import JamLab from './pages/JamLab.jsx'
import JamMeet from './pages/JamMeet.jsx'
import AirJam from './pages/AirJam.jsx'
import Tools from './pages/Tools.jsx'
import Tuner from './pages/Tuner.jsx'
import VocalLessonsPage from './pages/VocalLessonsPage.jsx'
import Metronome from './pages/Metronome.jsx'
import Karaoke from './pages/Karaoke.jsx'
import Gear from './pages/Gear.jsx'
import GearDetail from './pages/GearDetail.jsx'
import NewGear from './pages/NewGear.jsx'
import Tutorials from './pages/Tutorials.jsx'
import TutorialViewer from './pages/TutorialViewer.jsx'
import MapPage from './pages/Map.jsx'
import SongChords from './pages/SongChords.jsx'
import SongSearch from './pages/SongSearch.jsx'
import SongRate from './pages/SongRate.jsx'
import ArtistRatingHub from './pages/ArtistRatingHub.jsx'
import ChordsLibrary from './pages/ChordsLibrary.jsx'
import DuetStudio from './pages/DuetStudio.jsx'
import Mstv from './pages/Tv.jsx'
import Feed from './pages/Feed.jsx'
import Search from './pages/Search.jsx'
import Auditions from './pages/Auditions.jsx'
import Notifications from './pages/Notifications.jsx'
import Settings from './pages/Settings.jsx'
import AdminInsights from './pages/AdminInsights.jsx'
import Invitations from './pages/Invitations.jsx'
import Leaderboard from './pages/Leaderboard.jsx'
import PhotoCards from './pages/PhotoCards.jsx'
import Home from './pages/Home.jsx'
import Community from './pages/Community.jsx'
import CommunityChat from './pages/CommunityChat.jsx'
import Bands from './pages/Bands.jsx'
import FavoriteArtists from './pages/FavoriteArtists.jsx'
import BandDetail from './pages/BandDetail.jsx'
import Events from './pages/Events.jsx'
import Confetti from './components/Confetti.jsx'
import LoadingScreen from './components/LoadingScreen.jsx'
import Sidebar from './components/Sidebar.jsx'

const EVENTS_FAB_POS_KEY = 'ms_events_fab_pos'

// Keeps the floating Events button fully on screen.
function clampFabPos(x, y, w, h) {
  const margin = 8
  const maxX = Math.max(margin, window.innerWidth - w - margin)
  const maxY = Math.max(margin, window.innerHeight - h - margin)
  return {
    x: Math.min(Math.max(x, margin), maxX),
    y: Math.min(Math.max(y, margin), maxY)
  }
}

// Draggable floating shortcut. Tap opens Events; drag moves it and the
// position is remembered for next time.
function EventsFab() {
  const ref = useRef(null)
  const dragRef = useRef(null)
  const movedRef = useRef(false)
  const [pos, setPos] = useState(null)
  const [dragging, setDragging] = useState(false)

  // Restore a saved position once the button has been measured.
  useEffect(() => {
    const el = ref.current
    if (!el) return
    let saved = null
    try {
      saved = JSON.parse(localStorage.getItem(EVENTS_FAB_POS_KEY) || 'null')
    } catch {
      saved = null
    }
    if (saved && Number.isFinite(saved.x) && Number.isFinite(saved.y)) {
      setPos(clampFabPos(saved.x, saved.y, el.offsetWidth, el.offsetHeight))
    }
  }, [])

  // Keep it visible when the viewport changes (rotation, keyboard, resize).
  useEffect(() => {
    function onResize() {
      const el = ref.current
      if (!el) return
      setPos((p) => (p ? clampFabPos(p.x, p.y, el.offsetWidth, el.offsetHeight) : p))
    }
    window.addEventListener('resize', onResize)
    window.addEventListener('orientationchange', onResize)
    return () => {
      window.removeEventListener('resize', onResize)
      window.removeEventListener('orientationchange', onResize)
    }
  }, [])

  function handlePointerDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return
    const el = ref.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    dragRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height
    }
    movedRef.current = false
    try {
      el.setPointerCapture(e.pointerId)
    } catch {
      /* ignore */
    }
  }

  function handlePointerMove(e) {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    const dx = e.clientX - d.startX
    const dy = e.clientY - d.startY
    if (!movedRef.current && Math.hypot(dx, dy) < 6) return
    if (!movedRef.current) {
      movedRef.current = true
      setDragging(true)
    }
    setPos(clampFabPos(d.left + dx, d.top + dy, d.width, d.height))
  }

  function handlePointerUp(e) {
    const d = dragRef.current
    if (!d || d.pointerId !== e.pointerId) return
    dragRef.current = null
    setDragging(false)
    if (!movedRef.current) return
    const el = ref.current
    if (el) {
      const rect = el.getBoundingClientRect()
      try {
        localStorage.setItem(EVENTS_FAB_POS_KEY, JSON.stringify({ x: rect.left, y: rect.top }))
      } catch {
        /* ignore */
      }
    }
  }

  function handleClick(e) {
    // A drag should never open the Events page.
    if (movedRef.current) {
      e.preventDefault()
      movedRef.current = false
    }
  }

  return (
    <Link
      ref={ref}
      to="/events"
      className={`fab fab-events${dragging ? ' is-dragging' : ''}`}
      aria-label="Events and nomination awards"
      title="Events & awards — drag to move"
      draggable={false}
      onDragStart={(e) => e.preventDefault()}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onClick={handleClick}
      style={pos ? { left: pos.x, top: pos.y, right: 'auto', bottom: 'auto' } : undefined}
    >
      <CalendarDays size={18} />
      <span>Events</span>
    </Link>
  )
}

function RequireProfile({ children }) {
  const { session, sessionLoading, profile, profileLoading } = useApp()
  const location = useLocation()
  if (sessionLoading || profileLoading) return <LoadingScreen />
  if (!session) return <Navigate to="/login" replace state={{ from: location }} />
  if (!profile) return <Navigate to="/onboarding" replace />
  if (!profile.hasSeenTutorial && location.pathname !== '/tutorial') {
    return <Navigate to="/tutorial" replace />
  }
  return children
}

function ScrollToTop() {
  const { pathname } = useLocation()
  useEffect(() => { window.scrollTo(0, 0) }, [pathname])
  return null
}

export default function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const { session, sessionLoading, profile, matchToast, billboard } = useApp()
  const [sidebarOpen, setSidebarOpen] = React.useState(false)
  const [showBillboard, setShowBillboard] = useState(false)
  const [hasSeenBillboard, setHasSeenBillboard] = useState(false)
  const [posterState, setPosterState] = useState('pending') // pending | showing | done

  const showChrome = session && profile && location.pathname !== '/onboarding'
  // Jam Lab is a full-screen studio: no top bar, sidebar, or bottom nav —
  // it renders its own bottom transport bar instead.
  const isJamLab = location.pathname === '/jam' || location.pathname === '/jam-lab'
  // AirJam AR is a full-bleed camera experience with its own top bar.
  const isAirJam = location.pathname === '/airjam'
  const showHeader = showChrome && !isJamLab && !isAirJam
  const isMainPage = location.pathname === '/home' || location.pathname === '/discover' || location.pathname === '/feed'
  // Floating shortcut to Events & Awards. Hidden on the events pages themselves,
  // full-screen chats, and pages that already have their own floating action button.
  const showEventsFab =
    showHeader &&
    location.pathname !== '/community/chat' &&
    !location.pathname.startsWith('/chat/') &&
    !location.pathname.startsWith('/dm/') &&
    !location.pathname.startsWith('/vocal-lessons') &&
    !['/gigs', '/gear', '/events', '/awards', '/feed'].includes(location.pathname)

  useEffect(() => {
    // Show billboard only when on Discover or Feed (Home) page for the first time
    if (showChrome && billboard && !hasSeenBillboard && isMainPage && posterState === 'done') {
      setShowBillboard(true)
      setHasSeenBillboard(true)
    }
  }, [showChrome, billboard, hasSeenBillboard, isMainPage, posterState])

  useEffect(() => {
    // App-open poster: once per launch, on the first main page.
    if (showChrome && isMainPage && posterState === 'pending') setPosterState('showing')
  }, [showChrome, isMainPage, posterState])

  useEffect(() => {
    // List of pages where you DO NOT want a banner
    const excludedPages = ['/', '/login', '/signup', '/signup-account', '/account-type', '/onboarding', '/feed', '/airjam']
    const shouldShowAd = session && profile && !excludedPages.includes(location.pathname)

    if (shouldShowAd) {
      showBanner().catch(err => {
        console.error('Banner show failed:', err)
        // Clean up UI if ad fails to show
        document.documentElement.style.setProperty('--ad-height', '0px')
      })
    } else {
      hideBanner().catch(err => console.error('Banner hide failed:', err))
    }
  }, [location.pathname, session, profile])

  if (sessionLoading) {
    return <LoadingScreen />
  }

  return (
    <div className="app-shell">
      {showHeader && <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />}
      {showHeader && <GlobalHeader onMenuClick={() => setSidebarOpen(true)} />}
      <div className={`app-screen-outer${showHeader ? ' with-header' : ''}`}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/login" element={<Login />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/signup" element={<SignUp />} />
          <Route path="/signup-account" element={<SignUpAccount />} />
          <Route path="/account-type" element={<ChooseAccountType />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/tutorial" element={<Tutorial />} />
          <Route
            path="/discover"
            element={
              <RequireProfile>
                <Discover />
              </RequireProfile>
            }
          />
          <Route
            path="/feed"
            element={
              <RequireProfile>
                <Feed />
              </RequireProfile>
            }
          />
          <Route
            path="/search"
            element={
              <RequireProfile>
                <Search />
              </RequireProfile>
            }
          />
          <Route
            path="/auditions"
            element={
              <RequireProfile>
                <Auditions />
              </RequireProfile>
            }
          />
          <Route
            path="/matches"
            element={
              <RequireProfile>
                <Matches />
              </RequireProfile>
            }
          />
          <Route
            path="/chat/:id"
            element={
              <RequireProfile>
                <Chat />
              </RequireProfile>
            }
          />
          <Route
            path="/gigs"
            element={
              <RequireProfile>
                <Gigs />
              </RequireProfile>
            }
          />
          <Route
            path="/gigs/new"
            element={
              <RequireProfile>
                <NewGig />
              </RequireProfile>
            }
          />
          <Route
            path="/gigs/:id/edit"
            element={
              <RequireProfile>
                <EditGig />
              </RequireProfile>
            }
          />
          <Route
            path="/gigs/:id"
            element={
              <RequireProfile>
                <GigDetail />
              </RequireProfile>
            }
          />
          <Route
            path="/profile"
            element={
              <RequireProfile>
                <Profile />
              </RequireProfile>
            }
          />
          <Route
            path="/profile/:id"
            element={
              <RequireProfile>
                <UserProfile />
              </RequireProfile>
            }
          />
          <Route
            path="/creator-rewards"
            element={
              <RequireProfile>
                <CreatorRewards />
              </RequireProfile>
            }
          />
          <Route
            path="/cover-bounties"
            element={
              <RequireProfile>
                <CoverBounties />
              </RequireProfile>
            }
          />
          <Route
            path="/live-sessions"
            element={
              <RequireProfile>
                <VideoCalls />
              </RequireProfile>
            }
          />
          <Route
            path="/samples"
            element={
              <RequireProfile>
                <PostManager />
              </RequireProfile>
            }
          />
          <Route
            path="/jam"
            element={
              <RequireProfile>
                <JamLab />
              </RequireProfile>
            }
          />
          <Route
            path="/jammeet"
            element={
              <RequireProfile>
                <JamMeet />
              </RequireProfile>
            }
          />
          <Route path="/airjam" element={<AirJam />} />
          <Route
            path="/tools"
            element={
              <RequireProfile>
                <Tools />
              </RequireProfile>
            }
          />
          <Route
            path="/favorite-artists"
            element={<RequireProfile><FavoriteArtists /></RequireProfile>}
          />
          <Route
            path="/tuner"
            element={
              <RequireProfile>
                <Tuner />
              </RequireProfile>
            }
          />
          <Route
            path="/vocal-lessons"
            element={
              <RequireProfile>
                <VocalLessonsPage />
              </RequireProfile>
            }
          />
          <Route
            path="/metronome"
            element={
              <RequireProfile>
                <Metronome />
              </RequireProfile>
            }
          />
          <Route
            path="/karaoke"
            element={
              <RequireProfile>
                <Karaoke />
              </RequireProfile>
            }
          />
          <Route
            path="/gear"
            element={
              <RequireProfile>
                <Gear />
              </RequireProfile>
            }
          />
          <Route
            path="/gear/new"
            element={
              <RequireProfile>
                <NewGear />
              </RequireProfile>
            }
          />
          <Route
            path="/gear/:id"
            element={
              <RequireProfile>
                <GearDetail />
              </RequireProfile>
            }
          />
          <Route
            path="/tutorials"
            element={
              <RequireProfile>
                <Tutorials />
              </RequireProfile>
            }
          />
          <Route
            path="/tutorials/:id"
            element={
              <RequireProfile>
                <TutorialViewer />
              </RequireProfile>
            }
          />
          <Route
            path="/map"
            element={
              <RequireProfile>
                <MapPage />
              </RequireProfile>
            }
          />
          <Route
            path="/song-chords"
            element={
              <RequireProfile>
                <SongChords />
              </RequireProfile>
            }
          />
          <Route path="/guitar" element={<Navigate to="/song-chords" replace />} />
          <Route
            path="/songs"
            element={
              <RequireProfile>
                <SongSearch />
              </RequireProfile>
            }
          />
          <Route
            path="/songs/rate/:trackId"
            element={
              <RequireProfile>
                <SongRate />
              </RequireProfile>
            }
          />
          <Route
            path="/songs/artist/:artistId"
            element={
              <RequireProfile>
                <ArtistRatingHub />
              </RequireProfile>
            }
          />
          <Route
            path="/chords-library"
            element={
              <RequireProfile>
                <ChordsLibrary />
              </RequireProfile>
            }
          />
          <Route
            path="/duet"
            element={
              <RequireProfile>
                <DuetStudio />
              </RequireProfile>
            }
          />
          <Route
            path="/tv"
            element={
              <RequireProfile>
                <Mstv />
              </RequireProfile>
            }
          />
          <Route
            path="/notifications"
            element={
              <RequireProfile>
                <Notifications />
              </RequireProfile>
            }
          />
          <Route
            path="/settings"
            element={
              <RequireProfile>
                <Settings />
              </RequireProfile>
            }
          />
          <Route
            path="/admin"
            element={
              <RequireProfile>
                <AdminInsights />
              </RequireProfile>
            }
          />
          <Route
            path="/invitations"
            element={
              <RequireProfile>
                <Invitations />
              </RequireProfile>
            }
          />
          <Route
            path="/home"
            element={
              <RequireProfile>
                <Home />
              </RequireProfile>
            }
          />
          <Route
            path="/cards"
            element={
              <RequireProfile>
                <PhotoCards />
              </RequireProfile>
            }
          />
          <Route
            path="/leaderboard"
            element={
              <RequireProfile>
                <Leaderboard />
              </RequireProfile>
            }
          />
          <Route
            path="/community"
            element={
              <RequireProfile>
                <Community />
              </RequireProfile>
            }
          />
          <Route
            path="/bands"
            element={
              <RequireProfile>
                <Bands />
              </RequireProfile>
            }
          />
          <Route
            path="/bands/:id"
            element={
              <RequireProfile>
                <BandDetail />
              </RequireProfile>
            }
          />
          <Route
            path="/events"
            element={
              <RequireProfile>
                <Events />
              </RequireProfile>
            }
          />
          <Route
            path="/awards"
            element={
              <RequireProfile>
                <Events />
              </RequireProfile>
            }
          />
          <Route
            path="/community/chat"
            element={
              <RequireProfile>
                <CommunityChat />
              </RequireProfile>
            }
          />
          <Route
            path="/dm/:userId"
            element={
              <RequireProfile>
                <CommunityChat />
              </RequireProfile>
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </div>
      <ScrollToTop />
      {showHeader && location.pathname !== '/community/chat' && <NavBar />}

      {showEventsFab && <EventsFab />}

      {posterState === 'showing' && (
        <AppPoster
          onDone={() => setPosterState('done')}
          onOpenProfile={(id) => navigate(`/profile/${id}`)}
          onNavigate={(path) => navigate(path)}
        />
      )}

      {/* Billboard Pop-up */}
      {showBillboard && billboard && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,0.9)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            backdropFilter: 'blur(10px)'
          }}
        >
          <div style={{ position: 'relative', width: '100%', maxWidth: 400, borderRadius: 24, overflow: 'hidden', border: '1px solid var(--line-strong)', background: 'var(--bg-elevated)' }}>
            <button
              onClick={() => setShowBillboard(false)}
              style={{ position: 'absolute', top: 16, right: 16, zIndex: 10, background: 'rgba(0,0,0,0.5)', border: 'none', borderRadius: '50%', width: 32, height: 32, color: '#fff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <X size={20} />
            </button>
            <img src={billboard.image_url} style={{ width: '100%', height: 300, objectFit: 'cover' }} alt="Featured" />
            <div style={{ padding: 24 }}>
              <div style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: 2, color: 'var(--amber)', fontWeight: 900, marginBottom: 4 }}>Featured Artist</div>
              <h2 style={{ fontSize: 28, marginBottom: 12 }}>{billboard.author?.name}</h2>
              {billboard.link && (
                <a
                  href={billboard.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-primary btn-block"
                  style={{ borderRadius: 12 }}
                >
                  <ExternalLink size={18} /> Visit Profile
                </a>
              )}
              <button
                className="btn btn-ghost btn-block"
                style={{ marginTop: 12, fontSize: 13, opacity: 0.6 }}
                onClick={() => setShowBillboard(false)}
              >
                Continue to App
              </button>
            </div>
          </div>
        </div>
      )}

      {matchToast && (
        <div
          key={matchToast}
          style={{
            position: 'fixed',
            left: '50%',
            bottom: showChrome ? 'calc(86px + env(safe-area-inset-bottom))' : 'calc(24px + env(safe-area-inset-bottom))',
            background: 'var(--amber)',
            color: '#fff',
            padding: '10px 16px',
            borderRadius: 999,
            fontWeight: 700,
            fontSize: 13,
            boxShadow: 'var(--shadow)',
            zIndex: 40,
            maxWidth: '90%',
            textAlign: 'center',
            transform: 'translateX(-50%)',
            animation: 'popIn 0.4s cubic-bezier(0.22, 0.8, 0.36, 1) both'
          }}
        >
          <Confetti />
          {matchToast} 🎸
        </div>
      )}
    </div>
  )
}
