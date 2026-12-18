import { useState } from 'react'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'
import { clearPendingRedirect, peekPendingRedirect } from '../lib/appLinks.js'

function redirectTarget(location) {
  const from = location.state && location.state.from
  if (from && from.pathname) {
    return `${from.pathname}${from.search || ''}${from.hash || ''}`
  }
  return peekPendingRedirect() || '/home'
}

export default function Login() {
  const { session, signIn, sendPasswordReset, configured } = useApp()
  const navigate = useNavigate()
  const location = useLocation()
  const redirectTo = redirectTarget(location)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [resetSent, setResetSent] = useState(false)
  const [resetMode, setResetMode] = useState(false)
  const [loading, setLoading] = useState(false)

  if (session) return <Navigate to={redirectTo} replace />

  async function handleSubmit(e) {
    e.preventDefault()
    setError('')
    setLoading(true)
    const { error: err } = await signIn(email.trim(), password)
    setLoading(false)
    if (err) {
      setError(err.message)
      return
    }
    clearPendingRedirect()
    navigate(redirectTo, { replace: true })
  }

  async function handleReset(e) {
    e.preventDefault()
    setError('')
    setResetSent(false)
    setLoading(true)
    const { error: err } = await sendPasswordReset(email.trim())
    setLoading(false)
    if (err) {
      setError(err.message)
      return
    }
    setResetSent(true)
  }

  return (
    <div className="app-screen no-pad-bottom">
      <Link to="/" className="hero-mark" style={{ display: 'inline-block', marginBottom: 22, textDecoration: 'none' }}>
        MISSING SOUND
      </Link>
      <span className="eyebrow">{resetMode ? 'Account recovery' : 'Welcome back'}</span>
      <h2 style={{ fontSize: 30, margin: '8px 0 20px' }}>{resetMode ? 'Reset password' : 'Log in'}</h2>

      {!configured && (
        <p className="field-hint" style={{ marginBottom: 16, color: 'var(--venue-red)' }}>
          Supabase isn't configured yet — add your project URL and anon key to .env (see
          SUPABASE_SETUP.md) before signing in.
        </p>
      )}

      <form onSubmit={resetMode ? handleReset : handleSubmit}>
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

        {!resetMode && <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password"
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>}

        {resetSent && (
          <p className="field-hint" style={{ color: 'var(--amber)', marginBottom: 14 }}>
            Check your email for a password reset link.
          </p>
        )}

        {error && (
          <p className="field-hint" style={{ color: 'var(--venue-red)', marginBottom: 14 }}>
            {error}
          </p>
        )}

        <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
          {loading ? 'Sending…' : resetMode ? 'Send reset link' : 'Log in'}
        </button>
      </form>

      <button
        type="button"
        className="btn btn-outline btn-block"
        style={{ marginTop: 12 }}
        onClick={() => {
          setResetMode((value) => !value)
          setError('')
          setResetSent(false)
        }}
      >
        {resetMode ? 'Back to log in' : 'Forgot password?'}
      </button>

      <p className="field-hint" style={{ textAlign: 'center', marginTop: 18 }}>
        New here? <Link to="/signup" style={{ color: 'var(--amber)' }}>Create an account</Link>
      </p>
    </div>
  )
}
