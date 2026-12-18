import { useState } from 'react'
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'
import { ACCOUNT_TYPES } from '../data/options.js'

// General sign up for Solo Artist, Songwriter, Producer, Audio Engineer, Audience / Listener.
// Band Members use /signup (SignUp.jsx).
const GENERAL_TYPES = ACCOUNT_TYPES.filter((t) => t !== 'Band Member')

export default function SignUpAccount() {
  const { session, signUp, configured } = useApp()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const initialType = searchParams.get('type') || 'Solo Artist'
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [birthday, setBirthday] = useState('')
  const [accountType, setAccountType] = useState(() =>
    GENERAL_TYPES.includes(initialType) ? initialType : 'Solo Artist'
  )
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [checkEmail, setCheckEmail] = useState(false)

  if (session) return <Navigate to="/home" replace />

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }
    if (!birthday) {
      setError('Please select your birthday.')
      return
    }

    const birthDate = new Date(birthday)
    const age = new Date().getFullYear() - birthDate.getFullYear()
    if (age < 13) {
      setError('You must be at least 13 years old to join.')
      return
    }

    setLoading(true)
    const { error: err } = await signUp(email.trim(), password)
    setLoading(false)
    if (err) {
      setError(err.message)
      return
    }

    localStorage.setItem('temp_birthday', birthday)
    localStorage.setItem('temp_account_type', accountType)
    // Carry an invite code (?ref=) through to Onboarding for auto-redeem
    const ref = (searchParams.get('ref') || '').trim().toUpperCase()
    if (ref) localStorage.setItem('pending_referral', ref)

    setCheckEmail(true)
    setTimeout(() => navigate('/onboarding'), 300)
  }

  return (
    <div className="app-screen no-pad-bottom">
      <Link to="/account-type" style={{ display: 'inline-block', marginBottom: 8, textDecoration: 'none', fontSize: 13, color: 'var(--amber)' }}>
        ← Change account type
      </Link>
      <Link to="/" className="hero-mark" style={{ display: 'inline-block', marginBottom: 22, textDecoration: 'none' }}>
        MISSING SOUND
      </Link>
      <span className="eyebrow">Join the noticeboard</span>
      <h2 style={{ fontSize: 30, margin: '8px 0 20px' }}>Create an account</h2>

      {!configured && (
        <p className="field-hint" style={{ marginBottom: 16, color: 'var(--venue-red)' }}>
          Supabase isn't configured yet — add your project URL and anon key to .env (see
          SUPABASE_SETUP.md) before signing up.
        </p>
      )}

      {checkEmail ? (
        <p className="field-hint">
          Check your inbox to confirm your email (if confirmation is enabled on your project),
          then come back and log in. Redirecting you to set up your profile…
        </p>
      ) : (
        <form onSubmit={handleSubmit}>
          <div className="field">
            <label>Joining As (Account Type)</label>
            <div className="chip-select">
              {GENERAL_TYPES.map((type) => (
                <button
                  type="button"
                  key={type}
                  className={`chip${accountType === type ? ' selected' : ''}`}
                  onClick={() => setAccountType(type)}
                >
                  {type}
                </button>
              ))}
            </div>
          </div>

          <div className="field">
            <label htmlFor="email">Email</label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
            />
          </div>

          <div className="field">
            <label htmlFor="password">Password</label>
            <input
              id="password"
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
            />
          </div>

          <div className="field">
            <label htmlFor="birthday">Birthday</label>
            <input
              id="birthday"
              type="date"
              required
              value={birthday}
              onChange={(e) => setBirthday(e.target.value)}
              style={{ width: '100%' }}
            />
          </div>

          {error && (
            <p className="field-hint" style={{ color: 'var(--venue-red)', marginBottom: 14 }}>
              {error}
            </p>
          )}

          <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
            {loading ? 'Creating account…' : `Create ${accountType} account`}
          </button>
        </form>
      )}

      <p className="field-hint" style={{ textAlign: 'center', marginTop: 18 }}>
        Joining as a band member? <Link to="/signup" style={{ color: 'var(--amber)' }}>Band member sign up</Link>
      </p>
      <p className="field-hint" style={{ textAlign: 'center', marginTop: 8 }}>
        Already have an account? <Link to="/login" style={{ color: 'var(--amber)' }}>Log in</Link>
      </p>
    </div>
  )
}
