import { Link, Navigate } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'

const rotations = [-6, 4, -3, 7, -8, 5]
const PREVIEW = [
  { name: 'Rosa', role: 'Drums', swatch: '#C1443C' },
  { name: 'Kenji', role: 'Bass', swatch: '#3F6B63' },
  { name: 'Ada', role: 'Vocals', swatch: '#F2A93B' },
  { name: 'Marcus', role: 'Guitar', swatch: '#8A5A44' },
  { name: 'Priya', role: 'Synth', swatch: '#B3122A' },
  { name: 'Diego', role: 'Percussion', swatch: '#C1443C' }
]

export default function Landing() {
  const { session, sessionLoading } = useApp()

  if (!sessionLoading && session) {
    return <Navigate to="/home" replace />
  }

  return (
    <div className="app-screen no-pad-bottom hero">
      <div>
        <span className="hero-mark">No. 001 &mdash; Now Forming</span>
        <h1 className="hero-title">
          Find your <span>lineup</span>.
        </h1>
        <p className="hero-sub">
          Missing Sound connects musicians looking to jam, gig, or start something
          from scratch. Post who you are, swipe on who you need, and land the gig.
        </p>

        <div className="hero-strip">
          {PREVIEW.map((m, i) => (
            <div
              className="stub-mini"
              key={m.name}
              style={{
                '--rot': `${rotations[i % rotations.length]}deg`,
                animationDelay: `${i * 180}ms`
              }}
            >
              <div className="swatch-dot" style={{ background: m.swatch }} />
              <div>
                <div className="stub-mini-name">{m.name}</div>
                <div className="stub-mini-role">{m.role}</div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div>
        <Link to="/account-type" className="btn btn-primary btn-block">
          Create your account
        </Link>
        <Link
          to="/login"
          className="btn btn-outline btn-block"
          style={{ marginTop: 10 }}
        >
          Log in
        </Link>
        <p className="field-hint" style={{ textAlign: 'center', marginTop: 12 }}>
          Real accounts, real musicians &mdash; matches and messages are shared live.
        </p>
      </div>
    </div>
  )
}
