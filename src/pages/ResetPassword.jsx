import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient.js'

export default function ResetPassword() {
  const { session } = useApp()
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [loading, setLoading] = useState(false)

  if (saved) return <Navigate to="/login" replace />

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    if (password.length < 6) {
      setError('Password must be at least 6 characters.')
      return
    }
    if (password !== confirmation) {
      setError('Passwords do not match.')
      return
    }
    setLoading(true)
    const { error: updateError } = await supabase.auth.updateUser({ password })
    setLoading(false)
    if (updateError) {
      setError(updateError.message)
      return
    }
    setSaved(true)
  }

  return (
    <div className="app-screen no-pad-bottom">
      <Link to="/" className="hero-mark" style={{ display: 'inline-block', marginBottom: 22, textDecoration: 'none' }}>
        MISSING SOUND
      </Link>
      <span className="eyebrow">Account recovery</span>
      <h2 style={{ fontSize: 30, margin: '8px 0 20px' }}>Choose a new password</h2>

      {!session && (
        <p className="field-hint" style={{ color: 'var(--venue-red)', marginBottom: 16 }}>
          This reset link is invalid or has expired. Request a new one from the login page.
        </p>
      )}

      <form onSubmit={handleSubmit}>
        <div className="field">
          <label htmlFor="new-password">New password</label>
          <input
            id="new-password"
            type="password"
            minLength="6"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            placeholder="At least 6 characters"
          />
        </div>
        <div className="field">
          <label htmlFor="confirm-password">Confirm password</label>
          <input
            id="confirm-password"
            type="password"
            minLength="6"
            required
            value={confirmation}
            onChange={(event) => setConfirmation(event.target.value)}
            placeholder="Enter it again"
          />
        </div>

        {error && <p className="field-hint" style={{ color: 'var(--venue-red)', marginBottom: 14 }}>{error}</p>}

        <button type="submit" className="btn btn-primary btn-block" disabled={loading || !session}>
          {loading ? 'Saving…' : 'Save new password'}
        </button>
      </form>
    </div>
  )
}