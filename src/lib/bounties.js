import { supabase } from './supabaseClient'

export const PLATFORM_FEE_RATE = 0.1
export const MIN_BOUNTY_PAYOUT = 20
export const MIN_COVER_WITHDRAWAL = 50
export const AUTO_APPROVE_HOURS = 48

// Creator withdrawals are Maya-only for now. The DB still accepts both
// methods on the request table so this can be widened later without a
// schema change.
export const PAYOUT_METHODS = ['Maya']
export const DEFAULT_PAYOUT_METHOD = 'Maya'

// TODO: replace the GCash placeholder if GCash escrow is enabled later.
// Maya is the live payment rail; it can also be overridden with
// VITE_MS_MAYA_NAME / VITE_MS_MAYA_NUMBER in .env without touching source.
export const PAYMENT_ACCOUNTS = {
  GCash: {
    name: import.meta.env.VITE_MS_GCASH_NAME || 'Missing Sound',
    number: import.meta.env.VITE_MS_GCASH_NUMBER || '0917 000 0000',
    hint: 'Send the exact escrow total, then paste the GCash reference number below.'
  },
  Maya: {
    name: import.meta.env.VITE_MS_MAYA_NAME || 'Missing Sound',
    number: import.meta.env.VITE_MS_MAYA_NUMBER || '09473200690',
    hint: 'Send the exact escrow total, then paste the Maya reference number below.'
  }
}

export function peso(value) {
  const n = Number(value) || 0
  return `₱${n.toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

export function computeBountyCost(payoutPerCover, slots) {
  const payout = Math.max(0, Number(payoutPerCover) || 0)
  const maxSlots = Math.max(0, Math.floor(Number(slots) || 0))
  const creatorPool = Math.round(payout * maxSlots * 100) / 100
  // The sponsor pays the exact creator pool. The platform fee comes out
  // of each creator's approved payout, not on top of the escrow.
  const platformFee = Math.round(creatorPool * PLATFORM_FEE_RATE * 100) / 100
  const netPerCover = netPayout(payout).net
  return {
    payout,
    maxSlots,
    creatorPool,
    platformFee,
    netPool: Math.round((creatorPool - platformFee) * 100) / 100,
    total: creatorPool,
    netPerCover
  }
}

// Splits a gross bounty payout into the creator's take-home and the
// 10% Missing Sound fee, rounded the same way the SQL RPCs do.
export function netPayout(grossValue) {
  const gross = Math.round((Number(grossValue) || 0) * 100) / 100
  const fee = Math.round(gross * PLATFORM_FEE_RATE * 100) / 100
  return {
    gross,
    fee,
    net: Math.max(0, Math.round((gross - fee) * 100) / 100)
  }
}

export function bountyFromRow(row) {
  if (!row) return null
  return {
    id: row.id,
    sponsorId: row.sponsor_id,
    songTitle: row.song_title || 'Untitled cover',
    artistName: row.artist_name || 'Unknown artist',
    coverArtUrl: row.cover_art_url || '',
    referenceAudioUrl: row.reference_audio_url || '',
    originalSongLink: row.original_song_link || '',
    chordChart: row.chord_chart || '',
    requirements: row.requirements || '',
    payoutPerCover: Number(row.payout_per_cover_php) || 0,
    netPerCover: netPayout(row.payout_per_cover_php).net,
    maxSlots: Number(row.max_slots) || 0,
    filledSlots: Number(row.filled_slots) || 0,
    platformFee: Number(row.platform_fee_php) || 0,
    totalEscrow: Number(row.total_escrow_php) || 0,
    escrowStatus: row.escrow_status || 'unpaid',
    paymentMethod: row.payment_method || '',
    paymentReference: row.payment_reference || '',
    createdAt: row.created_at || null,
    updatedAt: row.updated_at || null,
    raw: row
  }
}

export function submissionFromRow(row) {
  if (!row) return null
  const split = netPayout(
    row.gross_payout_php ?? row.payout_amount_php ?? 0
  )
  return {
    id: row.id,
    bountyId: row.bounty_id,
    creatorId: row.creator_id,
    coverMediaUrl: row.cover_media_url || '',
    socialPostUrl: row.social_post_url || '',
    notes: row.notes || '',
    status: row.status || 'pending',
    grossPayout: Number(row.gross_payout_php ?? row.payout_amount_php) || split.gross,
    platformFee: Number(row.platform_fee_php ?? split.fee) || split.fee,
    netPayout: Number(row.net_creator_payout_php ?? split.net) || split.net,
    // payoutAmount is the credited amount (net take-home).
    payoutAmount: Number(row.net_creator_payout_php ?? split.net) || split.net,
    autoApproveAt: row.auto_approve_at || null,
    reviewedAt: row.reviewed_at || null,
    createdAt: row.created_at || null,
    raw: row
  }
}

export function earningFromRow(row) {
  if (!row) return null
  return {
    id: row.id,
    bountyId: row.bounty_id,
    submissionId: row.submission_id,
    amount: Number(row.amount_php) || 0,
    createdAt: row.created_at || null
  }
}

export function payoutRequestFromRow(row) {
  if (!row) return null
  return {
    id: row.id,
    amount: Number(row.amount_php) || 0,
    method: row.payout_method || '',
    accountName: row.account_name || '',
    accountNumber: row.account_number || '',
    status: row.status || 'pending',
    referenceNo: row.reference_no || '',
    note: row.note || '',
    createdAt: row.created_at || null,
    processedAt: row.processed_at || null
  }
}

export const ESCROW_LABELS = {
  unpaid: 'Unpaid',
  verifying: 'Verifying payment',
  funded: 'Funded · accepting covers',
  completed: 'Completed'
}

export function escrowTone(status) {
  if (status === 'funded') return 'good'
  if (status === 'completed') return 'done'
  if (status === 'verifying') return 'warn'
  return 'muted'
}

export function formatDate(value) {
  if (!value) return ''
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return ''
  return d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })
}

export function timeUntil(value) {
  if (!value) return ''
  const ms = new Date(value).getTime() - Date.now()
  if (Number.isNaN(ms)) return ''
  if (ms <= 0) return 'Auto-approval due'
  const hours = Math.floor(ms / 3600000)
  const minutes = Math.floor((ms % 3600000) / 60000)
  if (hours >= 1) return `${hours}h ${minutes}m`
  return `${Math.max(1, minutes)}m`
}

export function isAudioUrl(url) {
  return /\.(mp3|m4a|aac|wav|ogg|oga|opus|webm)(\?|#|$)/i.test(url || '')
}

export function isVideoUrl(url) {
  return /\.(mp4|mov|webm|m4v|ogv)(\?|#|$)/i.test(url || '')
}

function safeFileName(name) {
  return String(name || 'upload')
    .replace(/[^a-zA-Z0-9._-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(-80) || 'upload'
}

// Uploads into the public bounty-media bucket under the user's folder,
// matching the storage RLS policy: bounty-media/{auth.uid()}/...
export async function uploadBountyFile(file, userId, kind = 'cover') {
  if (!file) return { error: 'Choose a file to upload.' }
  if (!userId) return { error: 'Sign in to upload files.' }
  if (file.size > 50 * 1024 * 1024) {
    return { error: 'Files must be 50 MB or smaller.' }
  }
  const path = `${userId}/${kind}/${Date.now()}-${safeFileName(file.name)}`
  const { error } = await supabase.storage
    .from('bounty-media')
    .upload(path, file, { upsert: false, contentType: file.type || undefined })
  if (error) {
    const missingBucket = /bucket not found/i.test(error.message)
    return {
      error: missingBucket
        ? 'The bounty-media storage bucket is missing. Run supabase/migrations/cover_bounties.sql in Supabase.'
        : `Upload failed: ${error.message}`
    }
  }
  const { data } = supabase.storage.from('bounty-media').getPublicUrl(path)
  return { url: data?.publicUrl || '' }
}
