import { PAYMENT_ACCOUNTS, peso } from './bounties'

export const CALL_PLATFORM_FEE_RATE = 0.1
export const MIN_CALL_PRICE = 50
export const MIN_CALL_WITHDRAWAL = 50
export const CALL_HOLD_MINUTES = 15
export const CALL_DURATIONS = [5, 10, 15]
export const CALL_JOIN_EARLY_MS = 5 * 60 * 1000
export const CALL_JOIN_GRACE_MS = 10 * 60 * 1000
export const MANILA_TZ = 'Asia/Manila'

export const MAYA_ACCOUNT = PAYMENT_ACCOUNTS.Maya
export const MAYA_QR_URL = import.meta.env.VITE_MS_MAYA_QR_URL || ''

export { peso }

export function round2(value) {
  return Math.round((Number(value) || 0) * 100) / 100
}

// Same split the SQL RPC stores: the fan pays gross, Missing Sound keeps
// 10%, and the artist withdraws the net.
export function computeCallPrice(grossValue) {
  const gross = Math.max(0, round2(grossValue))
  const fee = round2(gross * CALL_PLATFORM_FEE_RATE)
  const net = Math.max(0, round2(gross - fee))
  return { gross, fee, net }
}

export function slotFromRow(row) {
  if (!row) return null
  const split = computeCallPrice(row.gross_price_php)
  return {
    id: row.id,
    artistId: row.artist_id,
    fanId: row.fan_id || null,
    sessionTitle: row.session_title || '1-on-1 music session',
    startsAt: row.starts_at,
    durationMinutes: Number(row.duration_minutes) || 5,
    grossPrice: Number(row.gross_price_php) || split.gross,
    platformFee: Number(row.platform_fee_php) || split.fee,
    artistNet: Number(row.artist_net_php) || split.net,
    status: row.status || 'open',
    holdExpiresAt: row.hold_expires_at || null,
    mayaReferenceNumber: row.maya_reference_number || '',
    fanMayaSenderName: row.fan_maya_sender_name || '',
    roomName: row.room_name || '',
    artistJoinedAt: row.artist_joined_at || null,
    fanJoinedAt: row.fan_joined_at || null,
    createdAt: row.created_at || null,
    completedAt: row.completed_at || null,
    cancelledReason: row.cancelled_reason || '',
    roomLockedAt: row.room_locked_at || null,
    raw: row
  }
}

export function payoutProfileFromRow(row) {
  if (!row) return null
  return {
    userId: row.user_id,
    payoutMethod: row.payout_method || 'Maya',
    mayaNumber: row.maya_number || '',
    mayaAccountName: row.maya_account_name || '',
    updatedAt: row.updated_at || null
  }
}

export function earningFromRow(row) {
  if (!row) return null
  return {
    id: row.id,
    artistId: row.artist_id,
    slotId: row.slot_id,
    amount: Number(row.amount_php) || 0,
    createdAt: row.created_at || null
  }
}

export function payoutRequestFromRow(row) {
  if (!row || row.id == null) return null
  return {
    id: row.id,
    artistId: row.artist_id,
    amount: Number(row.amount_php) || 0,
    method: row.payout_method || 'Maya',
    mayaNumber: row.maya_number || '',
    mayaAccountName: row.maya_account_name || '',
    status: row.status || 'pending',
    referenceNo: row.reference_no || '',
    note: row.note || '',
    createdAt: row.created_at || null,
    processedAt: row.processed_at || null
  }
}

export function slotStartMs(slot) {
  return slot?.startsAt ? new Date(slot.startsAt).getTime() : NaN
}

export function slotEndMs(slot) {
  const start = slotStartMs(slot)
  if (!Number.isFinite(start)) return NaN
  return start + (Number(slot?.durationMinutes) || 0) * 60 * 1000
}

const dateFmt = new Intl.DateTimeFormat('en-PH', {
  timeZone: MANILA_TZ,
  weekday: 'short',
  month: 'short',
  day: 'numeric'
})
const longDateFmt = new Intl.DateTimeFormat('en-PH', {
  timeZone: MANILA_TZ,
  month: 'short',
  day: 'numeric',
  year: 'numeric'
})
const timeFmt = new Intl.DateTimeFormat('en-PH', {
  timeZone: MANILA_TZ,
  hour: 'numeric',
  minute: '2-digit',
  hour12: true
})

export function formatManilaDate(value) {
  if (!value) return ''
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return dateFmt.format(date)
}

export function formatManilaLongDate(value) {
  if (!value) return ''
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return longDateFmt.format(date)
}

export function formatManilaTime(value) {
  if (!value) return ''
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  return timeFmt.format(date)
}

export function formatSlotWindow(slot) {
  if (!slot) return ''
  const start = slotStartMs(slot)
  if (!Number.isFinite(start)) return ''
  const end = slotEndMs(slot)
  return `${formatManilaDate(start)} · ${formatManilaTime(start)}–${formatManilaTime(end)}`
}

export function formatSlotDay(slot) {
  return slot ? formatManilaDate(slot.startsAt) : ''
}

export function formatSlotTimeRange(slot) {
  if (!slot) return ''
  return `${formatManilaTime(slot.startsAt)}–${formatManilaTime(slotEndMs(slot))}`
}

// datetime-local values are interpreted in Asia/Manila (UTC+8, no DST).
export function manilaInputToIso(value) {
  if (!value) return null
  const date = new Date(`${value}:00+08:00`)
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

export function toManilaInput(value) {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: MANILA_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  })
    .formatToParts(date)
    .reduce((acc, part) => {
      acc[part.type] = part.value
      return acc
    }, {})
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`
}

export function defaultSlotStartInput() {
  const start = new Date(Date.now() + 2 * 60 * 60 * 1000)
  start.setMinutes(Math.ceil(start.getMinutes() / 30) * 30, 0, 0)
  return toManilaInput(start)
}

export function formatCountdown(ms) {
  if (!Number.isFinite(ms) || ms <= 0) return '0:00'
  const total = Math.ceil(ms / 1000)
  const days = Math.floor(total / 86400)
  const hours = Math.floor((total % 86400) / 3600)
  const minutes = Math.floor((total % 3600) / 60)
  const seconds = total % 60
  if (days > 0) return `${days}d ${hours}h`
  if (hours > 0) return `${hours}h ${minutes}m`
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

export function callCountdown(slot, nowValue = Date.now()) {
  if (!slot) return ''
  if (slot.status === 'completed') return 'Completed'
  if (slot.status === 'cancelled') return 'Cancelled'
  if (slot.status === 'verifying') {
    const hold = slot.holdExpiresAt ? new Date(slot.holdExpiresAt).getTime() : NaN
    if (Number.isFinite(hold)) {
      return hold > nowValue
        ? `Maya hold · ${formatCountdown(hold - nowValue)} left`
        : 'Maya hold expired'
    }
    return 'Awaiting Maya verification'
  }
  const start = slotStartMs(slot)
  const end = slotEndMs(slot)
  if (!Number.isFinite(start)) return ''
  if (nowValue < start) return `Starts in ${formatCountdown(start - nowValue)}`
  if (nowValue <= end) return `Live · ${formatCountdown(end - nowValue)} left`
  return 'Ended'
}

export function joinState(slot, nowValue = Date.now()) {
  if (!slot) return { canJoin: false, label: 'Join 1-on-1 Room' }
  if (slot.status !== 'booked') {
    if (slot.status === 'verifying') return { canJoin: false, label: 'Awaiting Maya verification' }
    if (slot.status === 'completed') return { canJoin: false, label: 'Session completed' }
    if (slot.status === 'cancelled') return { canJoin: false, label: 'Session cancelled' }
    return { canJoin: false, label: 'Join 1-on-1 Room' }
  }
  if (!slot.roomName) return { canJoin: false, label: 'Room being prepared' }
  const start = slotStartMs(slot)
  const end = slotEndMs(slot)
  if (!Number.isFinite(start)) return { canJoin: false, label: 'Join 1-on-1 Room' }
  if (nowValue < start - CALL_JOIN_EARLY_MS) {
    return {
      canJoin: false,
      label: `Opens in ${formatCountdown(start - CALL_JOIN_EARLY_MS - nowValue)}`
    }
  }
  if (nowValue > end + CALL_JOIN_GRACE_MS) {
    return { canJoin: false, label: 'Session ended' }
  }
  return { canJoin: true, label: 'Join 1-on-1 Room' }
}

export function isSessionLive(slot, nowValue = Date.now()) {
  const start = slotStartMs(slot)
  const end = slotEndMs(slot)
  return (
    slot?.status === 'booked' &&
    Number.isFinite(start) &&
    nowValue >= start - CALL_JOIN_EARLY_MS &&
    nowValue <= end
  )
}

export function statusLabel(status) {
  switch (status) {
    case 'open':
      return 'Open'
    case 'verifying':
      return 'Payment verifying'
    case 'booked':
      return 'Booked'
    case 'completed':
      return 'Completed'
    case 'cancelled':
      return 'Cancelled'
    default:
      return status || 'Unknown'
  }
}

export function statusTone(status) {
  switch (status) {
    case 'open':
    case 'completed':
      return 'good'
    case 'verifying':
      return 'warn'
    case 'booked':
      return 'live'
    case 'cancelled':
      return 'bad'
    default:
      return 'muted'
  }
}

export function initials(name) {
  return String(name || '?')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join('')
    .toUpperCase()
}

export function isSetupError(message) {
  return /does not exist|schema cache|could not find the table|function .* not exist/i.test(
    message || ''
  )
}

export function profileMapFromRows(rows) {
  return Object.fromEntries(
    (rows || []).map((row) => [
      row.id,
      {
        id: row.id,
        name: row.name || 'Missing Sound artist',
        avatarUrl: row.avatar_url || '',
        swatch: row.swatch || '#c1443c',
        isVerified: !!row.is_verified,
        role: row.role || 'user'
      }
    ])
  )
}
