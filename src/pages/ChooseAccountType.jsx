import { useNavigate, Link } from 'react-router-dom'
import { Users, Music, PenLine, SlidersHorizontal, Speaker, Headphones } from 'lucide-react'
import { ACCOUNT_TYPES } from '../data/options.js'

const META = {
  'Band Member': {
    icon: <Users size={32} color="var(--amber)" />,
    subtitle: 'Find musicians, vocalists, and instrumentalists to complete your lineup.',
    path: '/signup'
  },
  'Solo Artist': {
    icon: <Music size={32} color="var(--amber)" />,
    subtitle: 'Share your songs, promote your music, and hire session performers.',
    path: '/signup-account?type=Solo%20Artist'
  },
  Songwriter: {
    icon: <PenLine size={32} color="var(--amber)" />,
    subtitle: 'Showcase lyrics and songs, and connect with bands and producers.',
    path: '/signup-account?type=Songwriter'
  },
  Producer: {
    icon: <SlidersHorizontal size={32} color="var(--amber)" />,
    subtitle: 'Offer beats, mixing, and studio work to artists and bands.',
    path: '/signup-account?type=Producer'
  },
  'Audio Engineer': {
    icon: <Speaker size={32} color="var(--amber)" />,
    subtitle: 'Offer mixing, mastering, and live sound to artists and bands.',
    path: '/signup-account?type=Audio%20Engineer'
  },
  'Audience / Listener': {
    icon: <Headphones size={32} color="var(--amber)" />,
    subtitle: 'Listen to clips, discover talent, and follow artists on the feed.',
    path: '/signup-account?type=Audience%20%2F%20Listener'
  }
}

export default function ChooseAccountType() {
  const navigate = useNavigate()

  return (
    <div className="app-screen hero" style={{ justifyContent: 'center', padding: '32px 20px' }}>
      <div style={{ textAlign: 'center', marginBottom: 28 }}>
        <Link to="/" className="hero-mark" style={{ display: 'inline-block', marginBottom: 12, textDecoration: 'none' }}>
          MISSING SOUND
        </Link>
        <span className="eyebrow" style={{ letterSpacing: 2, display: 'block' }}>Step 1 — Joining as</span>
        <h2 style={{ fontSize: 26, marginTop: 6, fontWeight: 900, textTransform: 'uppercase' }}>
          Choose your account type
        </h2>
        <p className="field-hint" style={{ fontSize: 13, marginTop: 4 }}>
          Pick one to continue to sign up
        </p>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, width: '100%', maxWidth: 460, margin: '0 auto' }}>
        {ACCOUNT_TYPES.map((type) => {
          const meta = META[type] || META['Audience / Listener']
          return (
            <button
              key={type}
              onClick={() => navigate(meta.path)}
              className="match-row"
              style={{
                width: '100%',
                padding: '18px 18px',
                borderRadius: 20,
                background: 'var(--bg-elevated)',
                border: '2px solid var(--line-strong)',
                display: 'flex',
                alignItems: 'center',
                gap: 16,
                cursor: 'pointer',
                textAlign: 'left',
                transition: 'all 0.2s ease',
                boxShadow: '0 4px 20px rgba(0,0,0,0.3)'
              }}
              onMouseOver={(e) => {
                e.currentTarget.style.borderColor = 'var(--amber)'
                e.currentTarget.style.transform = 'translateY(-2px)'
              }}
              onMouseOut={(e) => {
                e.currentTarget.style.borderColor = 'var(--line-strong)'
                e.currentTarget.style.transform = 'none'
              }}
            >
              <div
                style={{
                  width: 52,
                  height: 52,
                  borderRadius: 16,
                  background: 'rgba(242, 169, 59, 0.12)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                  border: '1px solid rgba(242, 169, 59, 0.25)'
                }}
              >
                {meta.icon}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div
                  style={{
                    fontSize: 15,
                    fontWeight: 900,
                    color: 'var(--paper)',
                    letterSpacing: 0.5,
                    marginBottom: 3,
                    textTransform: 'uppercase'
                  }}
                >
                  {type}
                </div>
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.7)', lineHeight: 1.4 }}>
                  {meta.subtitle}
                </div>
              </div>
            </button>
          )
        })}
      </div>

      <p className="field-hint" style={{ textAlign: 'center', marginTop: 18 }}>
        Already have an account? <Link to="/login" style={{ color: 'var(--amber)' }}>Log in</Link>
      </p>
    </div>
  )
}
