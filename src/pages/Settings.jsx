import { useState } from 'react'
import { Bell, BellOff, KeyRound, LogOut, Mail, UserRound, Users, Trash2, ShieldAlert, FileText, Gift, Copy, Share2 } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'
import { ACCOUNT_TYPES } from '../data/options.js'
import { referralUrl } from '../lib/appLinks.js'

export default function Settings() {
  const {
    session,
    profile,
    signOut,
    deleteAccount,
    sendPasswordReset,
    updateAccountType,
    notifPermission,
    requestNotificationPermission,
    getMyReferralCode,
    redeemReferral
  } = useApp()
  const navigate = useNavigate()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [savingType, setSavingType] = useState(false)
  const [inviteCode, setInviteCode] = useState('')
  const [redeemInput, setRedeemInput] = useState('')
  const [redeeming, setRedeeming] = useState(false)

  async function handlePasswordReset() {
    setLoading(true)
    setMessage('')
    setError('')
    const { error: resetError } = await sendPasswordReset(session.user.email)
    setLoading(false)
    if (resetError) {
      setError(resetError.message)
      return
    }
    setMessage('Password reset instructions sent to your email.')
  }

  async function handleNotifications() {
    setMessage('')
    setError('')
    const result = await requestNotificationPermission()
    if (result === 'granted') setMessage('Notifications enabled.')
    else if (result === 'denied') setError('Notifications are blocked in your browser settings.')
  }

  async function handleAccountTypeChange(newType) {
    if (!profile || newType === profile.accountType || savingType) return
    if (!window.confirm(`Switch your account type to "${newType}"?`)) return
    setSavingType(true)
    setMessage('')
    setError('')
    const res = await updateAccountType(newType)
    setSavingType(false)
    if (res.error) {
      setError(res.error)
    } else {
      setMessage(`Account type changed to ${newType}.`)
    }
  }
  async function handleShowInviteCode() {
    setMessage('')
    setError('')
    const res = await getMyReferralCode()
    if (res.error) setError(res.error)
    else {
      setInviteCode(res.code)
      setMessage('Share your code — you both earn 10 coins when a friend joins with it.')
    }
  }

  async function handleCopyCode() {
    const code = inviteCode || profile?.referralCode
    if (!code) return
    try {
      await navigator.clipboard.writeText(code)
      setMessage('Code copied. Send it to a friend!')
    } catch (e) {
      setError('Copy failed — long-press the code to copy it manually.')
    }
  }

  async function handleShareCode() {
    const code = inviteCode || profile?.referralCode
    if (!code) return
    const url = referralUrl(code)
    const text = `Join me on Missing Sound — find your lineup! Use my invite code ${code} and we both get 10 coins.`
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Missing Sound', text, url })
      } catch (e) { /* user cancelled */ }
    } else {
      handleCopyCode()
    }
  }

  async function handleRedeem() {
    if (!redeemInput.trim() || redeeming) return
    setRedeeming(true)
    setMessage('')
    setError('')
    const res = await redeemReferral(redeemInput)
    setRedeeming(false)
    if (res.error) setError(res.error)
    else {
      setMessage(`Invite accepted! +${res.reward} coins for you and your inviter. 🪙`)
      setRedeemInput('')
    }
  }
  async function handleSignOut() {
    if (!window.confirm('Sign out of Missing Sound?')) return
    await signOut()
    navigate('/')
  }

  async function handleDeleteAccount() {
    const confirmed = window.confirm('Are you absolutely sure? This will permanently delete your profile, audio samples, and all associated data. This action cannot be undone.')
    if (!confirmed) return

    const secondConfirm = window.prompt('To confirm deletion, please type "DELETE" below:')
    if (secondConfirm !== 'DELETE') return

    setLoading(true)
    const res = await deleteAccount()
    setLoading(false)

    if (res.error) {
      setError(res.error)
    } else {
      navigate('/')
    }
  }

  return (
    <div className="app-screen settings-red">
      <div className="section-title">
        <div>
          <span className="eyebrow">Your account</span>
          <h2>Settings</h2>
        </div>
      </div>

      <section className="ticket-card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <UserRound size={20} color="var(--amber)" />
          <div>
            <div style={{ fontWeight: 700 }}>Account email</div>
            <div className="field-hint">{session?.user?.email}</div>
          </div>
        </div>
      </section>

      <section className="ticket-card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 12 }}>
          <Users size={20} color="var(--amber)" />
          <div>
            <div style={{ fontWeight: 700 }}>Account type</div>
            <div className="field-hint">Currently: {profile?.accountType || 'Band Member'}</div>
          </div>
        </div>
        <div className="chip-select">
          {ACCOUNT_TYPES.map((type) => (
            <button
              type="button"
              key={type}
              disabled={savingType}
              className={`chip${profile?.accountType === type ? ' selected' : ''}`}
              onClick={() => handleAccountTypeChange(type)}
            >
              {type}
            </button>
          ))}
        </div>
        {savingType && <p className="field-hint" style={{ marginTop: 8 }}>Saving…</p>}
      </section>

      <section className="ticket-card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
          <Gift size={20} color="var(--amber)" />
          <div>
            <div style={{ fontWeight: 700 }}>Invite & earn</div>
            <div className="field-hint">You both get 10 coins when a friend joins with your code.</div>
          </div>
        </div>
        {(inviteCode || profile?.referralCode) ? (
          <div>
            <div
              style={{
                fontFamily: 'var(--font-mono)',
                fontSize: 22,
                fontWeight: 700,
                letterSpacing: 2,
                textAlign: 'center',
                background: 'var(--bg-soft)',
                border: '1px dashed var(--line-strong)',
                borderRadius: 10,
                padding: '12px 8px',
                margin: '12px 0',
                color: 'var(--amber)',
                overflowWrap: 'anywhere'
              }}
            >
              {inviteCode || profile?.referralCode}
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              <button className="btn btn-outline" style={{ flex: 1 }} onClick={handleCopyCode}>
                <Copy size={16} /> Copy
              </button>
              <button className="btn btn-outline" style={{ flex: 1 }} onClick={handleShareCode}>
                <Share2 size={16} /> Share
              </button>
            </div>
          </div>
        ) : (
          <button className="btn btn-outline btn-block" style={{ marginTop: 12 }} onClick={handleShowInviteCode}>
            <Gift size={16} /> Get my invite code
          </button>
        )}
        {!profile?.referredBy ? (
          <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
            <input
              value={redeemInput}
              onChange={(e) => setRedeemInput(e.target.value.toUpperCase())}
              placeholder="Got a code?"
              maxLength={12}
              style={{ flex: 1, minWidth: 0, background: 'var(--bg-soft)', border: '1px solid var(--line-strong)', color: 'var(--paper)', borderRadius: 8, padding: '12px 14px', fontSize: 14, fontFamily: 'var(--font-mono)', letterSpacing: 1 }}
            />
            <button className="btn btn-primary" style={{ flexShrink: 0 }} disabled={redeeming || !redeemInput.trim()} onClick={handleRedeem}>
              {redeeming ? '…' : 'Redeem'}
            </button>
          </div>
        ) : (
          <p className="field-hint" style={{ marginTop: 12 }}>✓ You joined with an invite code.</p>
        )}
      </section>

      <div className="settings-list">
        <button className="btn btn-outline btn-block" onClick={handlePasswordReset} disabled={loading}>
          <KeyRound size={16} />
          {loading ? 'Sending…' : 'Change password'}
        </button>

        <button className="btn btn-outline btn-block" style={{ marginTop: 10 }} onClick={handleNotifications}>
          {notifPermission === 'granted' ? <Bell size={16} /> : <BellOff size={16} />}
          {notifPermission === 'granted' ? 'Notifications enabled' : 'Enable notifications'}
        </button>

        <a className="btn btn-outline btn-block" style={{ marginTop: 10, textDecoration: 'none' }} href={`mailto:${session?.user?.email}`}>
          <Mail size={16} />
          Contact support
        </a>

        <a
          className="btn btn-outline btn-block"
          style={{ marginTop: 10, textDecoration: 'none' }}
          href="/privacy.html"
          target="_blank"
        >
          <FileText size={16} />
          Privacy Policy
        </a>
      </div>

      {(message || error) && (
        <p className="field-hint" style={{ color: error ? 'var(--venue-red)' : 'var(--amber)', marginTop: 16 }}>
          {error || message}
        </p>
      )}

      <div style={{ marginTop: 40, borderTop: '1px dashed var(--line-strong)', paddingTop: 24 }}>
        <h3 style={{ fontSize: 16, color: 'var(--venue-red)', marginBottom: 12 }}>Danger Zone</h3>

        <button className="btn btn-outline btn-block" style={{ marginBottom: 12 }} onClick={handleSignOut}>
          <LogOut size={16} />
          Sign out
        </button>

        <button
          className="btn btn-danger-outline btn-block"
          onClick={handleDeleteAccount}
          disabled={loading}
        >
          <Trash2 size={16} />
          Delete Account & Data
        </button>
        <p className="field-hint" style={{ marginTop: 8, fontSize: 11 }}>
          Deleting your account will remove all your data from our servers in accordance with our Privacy Policy.
        </p>
      </div>
    </div>
  )
}
