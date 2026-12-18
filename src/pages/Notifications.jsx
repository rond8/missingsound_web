import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { ArrowLeft, Bell, BellOff, BellRing, Heart, MessageCircle, Briefcase, Megaphone, Zap, UserPlus, Shield, Check, Coins, X } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import EmptyState from '../components/EmptyState.jsx'
import { timeAgo } from '../lib/time.js'

function iconMeta(type) {
  if (type === 'match') return { icon: <Heart size={18} color="var(--venue-red)" />, bg: 'rgba(193, 68, 60, 0.16)' }
  if (type === 'message')
    return { icon: <MessageCircle size={18} color="var(--teal)" />, bg: 'rgba(63, 107, 99, 0.18)' }
  if (type === 'application')
    return { icon: <Briefcase size={18} color="var(--amber)" />, bg: 'rgba(242, 169, 59, 0.16)' }
  if (type === 'megaphone')
    return { icon: <Megaphone size={18} color="var(--amber)" />, bg: 'rgba(255, 77, 77, 0.2)' }
  if (type === 'points')
    return { icon: <Zap size={18} color="#FFD700" />, bg: 'rgba(255, 215, 0, 0.16)' }
  if (type === 'like')
    return { icon: <Heart size={18} color="#ff4d4d" />, bg: 'rgba(255, 77, 77, 0.16)' }
  if (type === 'follow')
    return { icon: <UserPlus size={18} color="var(--amber)" />, bg: 'rgba(242, 169, 59, 0.16)' }
  if (type === 'admin_invite')
    return { icon: <Shield size={18} color="var(--amber)" />, bg: 'rgba(242, 169, 59, 0.16)' }
  if (type === 'invite_response')
    return { icon: <Check size={18} color="var(--amber)" />, bg: 'rgba(242, 169, 59, 0.16)' }
  if (type === 'like_swipe')
    return { icon: <Heart size={18} color="var(--amber)" />, bg: 'rgba(242, 169, 59, 0.16)' }
  return { icon: <Bell size={18} color="var(--amber)" />, bg: 'rgba(242, 169, 59, 0.16)' }
}

export default function Notifications() {
  const navigate = useNavigate()
  const {
    profile,
    collectDailyReward,
    notifications,
    unreadCount,
    markNotificationRead,
    markAllNotificationsRead,
    notifPermission,
    requestNotificationPermission,
    respondToRequest,
    isFollowingUser,
    toggleFollowUser
  } = useApp()

  const [claimingReward, setClaimingReward] = useState(false)
  const [busyId, setBusyId] = useState(null)

  const lastReward = profile?.lastRewardAt ? new Date(profile.lastRewardAt) : null
  const isRewardAvailable = profile && (!lastReward || (new Date() - lastReward) > 24 * 60 * 60 * 1000)

  async function handleCollectReward() {
    setClaimingReward(true)
    const res = await collectDailyReward()
    if (res && res.error) {
      alert(res.error)
    }
    setClaimingReward(false)
  }

  async function handleAccept(n) {
    if (busyId) return
    setBusyId(n.id)
    try {
      const res = await respondToRequest(n, true)
      if (res.error) {
        alert(res.error)
        return
      }
      // Accepting actually does something now: follow the sender so their
      // posts show up in your feed, then open their profile.
      if (res.senderId) {
        try {
          const following = await isFollowingUser(res.senderId)
          if (!following) await toggleFollowUser(res.senderId, false)
        } catch (e) {
          console.error('Auto-follow failed', e)
        }
        navigate(`/profile/${res.senderId}`)
      } else {
        alert('Request accepted! 🎉')
      }
    } finally {
      setBusyId(null)
    }
  }

  async function handleDecline(n) {
    if (busyId) return
    setBusyId(n.id)
    try {
      await respondToRequest(n, false)
      alert('Request declined.')
    } finally {
      setBusyId(null)
    }
  }

  function handleClick(n) {
    markNotificationRead(n.id)
    if (n.link) navigate(n.link)
  }

  return (
    <div className="app-screen">
      <div className="top-bar">
        <Link to="/home" className="back-link">
          <ArrowLeft size={16} />
          Back
        </Link>
        {unreadCount > 0 && (
          <button className="btn btn-outline" style={{ padding: '8px 12px', fontSize: 13 }} onClick={markAllNotificationsRead}>
            Mark all read
          </button>
        )}
      </div>

      <span className="eyebrow">Backstage</span>
      <h2 style={{ fontSize: 26, margin: '8px 0 16px' }}>Notifications</h2>

      {isRewardAvailable && (
        <div
          style={{
            width: '100%',
            border: '2px solid var(--amber)',
            background: 'rgba(242, 169, 59, 0.12)',
            marginBottom: 20,
            padding: 16,
            borderRadius: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 12
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div style={{
              width: 44,
              height: 44,
              borderRadius: '50%',
              background: 'rgba(242, 169, 59, 0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0
            }}>
              <Coins size={22} color="var(--amber)" />
            </div>
            <div>
              <div style={{ fontSize: 16, fontWeight: 700 }}>Daily Coins Available!</div>
              <div style={{ fontSize: 13, opacity: 0.85 }}>
                Claim 5 coins for Mega Likes & boosts
              </div>
            </div>
          </div>
          <button
            className="btn btn-primary"
            onClick={handleCollectReward}
            disabled={claimingReward}
            style={{ padding: '8px 16px', fontSize: 13, fontWeight: 700, flexShrink: 0 }}
          >
            {claimingReward ? 'Claiming...' : 'Claim 5 Coins'}
          </button>
        </div>
      )}

      {notifPermission !== 'unsupported' && notifPermission !== 'granted' && (
        <button
          className="btn btn-outline btn-block"
          style={{ marginBottom: 18 }}
          onClick={requestNotificationPermission}
        >
          <BellRing size={16} />
          Enable notifications on this device
        </button>
      )}

      {notifPermission === 'denied' && (
        <p className="field-hint" style={{ marginBottom: 18 }}>
          Notifications are blocked in your browser settings — enable them there if you'd like alerts
          when a tab is in the background.
        </p>
      )}

      {notifications.length === 0 && (
        <EmptyState
          icon={<BellOff size={32} color="var(--amber)" />}
          title="Nothing yet"
          subtitle="New matches and messages will show up here."
        />
      )}

      {notifications.map((n) => {
        const isRequest = n.title?.includes('Collab') || n.title?.includes('Collaboration') || n.title?.includes('Hire') || n.title?.includes('Invitation')
        return (
          <div
            key={n.id}
            onClick={() => handleClick(n)}
            className="match-row"
            style={{
              width: '100%',
              textAlign: 'left',
              border: n.read ? '1px solid var(--line)' : '1px solid var(--amber)',
              background: n.read ? 'var(--bg-soft)' : 'rgba(242, 169, 59, 0.08)',
              cursor: 'pointer',
              flexDirection: 'column',
              alignItems: 'stretch'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div className="avatar" style={{ background: iconMeta(n.type).bg }}>
                {iconMeta(n.type).icon}
              </div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="match-row-name">{n.title}</div>
                <div className="match-row-preview" style={{ maxWidth: '60vw' }}>
                  {n.body}
                </div>
              </div>
              <span className="field-hint" style={{ flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6 }}>
                {!n.read && <span className="unread-dot" />}
                {timeAgo(new Date(n.created_at).getTime())}
              </span>
            </div>

            {isRequest && !n.read && (
              <div style={{ display: 'flex', gap: 8, marginTop: 10, paddingTop: 8, borderTop: '1px dashed var(--line)' }} onClick={(e) => e.stopPropagation()}>
                <button
                  className="btn btn-primary"
                  style={{ padding: '6px 14px', fontSize: 12, fontWeight: 700, borderRadius: 8, background: 'var(--amber)', color: '#000', height: 32 }}
                  disabled={busyId === n.id}
                  onClick={async (e) => {
                    e.stopPropagation()
                    await handleAccept(n)
                  }}
                >
                  <Check size={14} /> {busyId === n.id ? '…' : 'Accept'}
                </button>
                <button
                  className="btn btn-outline"
                  style={{ padding: '6px 14px', fontSize: 12, fontWeight: 700, borderRadius: 8, borderColor: 'rgba(255,255,255,0.3)', height: 32 }}
                  disabled={busyId === n.id}
                  onClick={async (e) => {
                    e.stopPropagation()
                    await handleDecline(n)
                  }}
                >
                  <X size={14} /> Decline
                </button>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
