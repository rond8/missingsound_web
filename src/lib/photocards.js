import { supabase } from './supabaseClient'

export const RARITIES = {
  common: { id: 'common', label: 'Common', weight: 60, rank: 0, color: '#a8a29e' },
  rare: { id: 'rare', label: 'Rare · Studio Edition', short: 'Rare', weight: 25, rank: 1, color: '#38bdf8' },
  super_rare: { id: 'super_rare', label: 'Super Rare · Stage Edition', short: 'Super Rare', weight: 12, rank: 2, color: '#f97316' },
  ultra_rare: { id: 'ultra_rare', label: 'Ultra Rare · Holographic', short: 'Ultra Rare', weight: 3, rank: 3, color: '#ef4444' }
}
export const RARITY_LIST = Object.values(RARITIES)
export const BONUS_CAP_PER_DAY = 3

export function rollRarity(rand = Math.random) {
  let r = rand() * 100
  for (const t of RARITY_LIST) {
    if (r < t.weight) return t.id
    r -= t.weight
  }
  return 'common'
}

export function pickArtist(artists, selfId, rand = Math.random) {
  const pool = artists.filter((a) => a.id !== selfId)
  const list = pool.length ? pool : artists
  return list.length ? list[Math.floor(rand() * list.length)] : null
}

export const todayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

export function msUntilMidnight() {
  const n = new Date()
  const m = new Date(n.getFullYear(), n.getMonth(), n.getDate() + 1)
  return m.getTime() - n.getTime()
}

export function formatCountdown(ms) {
  const s = Math.max(0, Math.floor(ms / 1000))
  const h = String(Math.floor(s / 3600)).padStart(2, '0')
  const m = String(Math.floor((s % 3600) / 60)).padStart(2, '0')
  const sec = String(s % 60).padStart(2, '0')
  return `${h}:${m}:${sec}`
}

export const cardNumber = (n) => `#${String(n).padStart(3, '0')}`

const lsKey = (uid) => `ms_photocards_${uid}`
const blank = () => ({ lastFreeDraw: null, bonus: 0, bonusEarnedDate: null, bonusEarnedCount: 0, pending: null, collection: {} })

function readLocal(uid) {
  try { return { ...blank(), ...JSON.parse(localStorage.getItem(lsKey(uid)) || '{}') } } catch { return blank() }
}
function writeLocal(uid, state) {
  try { localStorage.setItem(lsKey(uid), JSON.stringify(state)) } catch {}
}

// Supabase is the source of truth when its tables exist; otherwise the
// localStorage copy keeps the feature fully working offline.
export async function loadState(uid) {
  const local = readLocal(uid)
  try {
    const [st, col] = await Promise.all([
      supabase.from('photocard_state').select('*').eq('user_id', uid).maybeSingle(),
      supabase.from('photocard_collection').select('*').eq('user_id', uid)
    ])
    if (st.error || col.error) return { state: local, synced: false }
    const state = { ...local }
    if (st.data) {
      state.lastFreeDraw = st.data.last_free_draw
      state.bonus = st.data.bonus_draws || 0
      state.bonusEarnedDate = st.data.bonus_earned_date
      state.bonusEarnedCount = st.data.bonus_earned_count || 0
      state.pending = st.data.pending_artist_id ? { artistId: st.data.pending_artist_id, rarity: st.data.pending_rarity || 'common' } : null
    }
    if (col.data?.length) {
      const merged = {}
      for (const r of col.data) merged[r.artist_id] = { rarity: r.best_rarity, copies: r.copies }
      state.collection = merged
    }
    writeLocal(uid, state)
    return { state, synced: true }
  } catch {
    return { state: local, synced: false }
  }
}

export async function saveState(uid, state, changedArtistId) {
  writeLocal(uid, state)
  try {
    await supabase.from('photocard_state').upsert({
      user_id: uid,
      last_free_draw: state.lastFreeDraw,
      bonus_draws: state.bonus,
      bonus_earned_date: state.bonusEarnedDate,
      bonus_earned_count: state.bonusEarnedCount,
      pending_artist_id: state.pending?.artistId || null,
      pending_rarity: state.pending?.rarity || null,
      updated_at: new Date().toISOString()
    })
    if (changedArtistId && state.collection[changedArtistId]) {
      const c = state.collection[changedArtistId]
      await supabase.from('photocard_collection').upsert({
        user_id: uid, artist_id: changedArtistId, best_rarity: c.rarity, copies: c.copies, last_at: new Date().toISOString()
      })
    }
  } catch {}
}

export const canFreeDraw = (s) => s.lastFreeDraw !== todayKey()
export const drawsAvailable = (s) => (canFreeDraw(s) ? 1 : 0) + (s.bonus || 0)
export const bonusEarnedToday = (s) => (s.bonusEarnedDate === todayKey() ? s.bonusEarnedCount : 0)

// Spend one draw and lock in the card so leaving mid-scratch can't re-roll it.
export function startDraw(state, artists, selfId) {
  if (state.pending) return state
  const artist = pickArtist(artists, selfId)
  if (!artist || drawsAvailable(state) < 1) return state
  const next = { ...state }
  if (canFreeDraw(state)) next.lastFreeDraw = todayKey()
  else next.bonus = state.bonus - 1
  next.pending = { artistId: artist.id, rarity: rollRarity() }
  return next
}

export function completeDraw(state) {
  if (!state.pending) return { state, artistId: null }
  const { artistId, rarity } = state.pending
  const prev = state.collection[artistId]
  const best = !prev || RARITIES[rarity].rank > RARITIES[prev.rarity].rank ? rarity : prev.rarity
  const collection = { ...state.collection, [artistId]: { rarity: best, copies: (prev?.copies || 0) + 1 } }
  return { state: { ...state, collection, pending: null }, artistId }
}

export function grantBonus(state) {
  if (bonusEarnedToday(state) >= BONUS_CAP_PER_DAY) return null
  return {
    ...state,
    bonus: (state.bonus || 0) + 1,
    bonusEarnedDate: todayKey(),
    bonusEarnedCount: bonusEarnedToday(state) + 1
  }
}

export async function fetchArtists() {
  const { data, error } = await supabase
    .from('profiles')
    .select('id, name, avatar_url, swatch, genres, instruments, bio, recommend_points, created_at')
    .order('created_at', { ascending: true })
    .limit(1000)
  if (error) return []
  return (data || []).map((r, i) => ({
    id: r.id,
    name: r.name,
    avatarUrl: r.avatar_url || null,
    swatch: r.swatch || '#ef4444',
    genre: r.genres?.[0] || r.instruments?.[0] || 'Artist',
    points: r.recommend_points || 0,
    bio: r.bio || '',
    number: i + 1
  }))
}
