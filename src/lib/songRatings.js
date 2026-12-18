// Shared data helpers for the 1–100 Song Rating feature (iTunes PH + OPM).
import { supabase } from './supabaseClient'

export const MIN_SCORE = 1
export const MAX_SCORE = 100

export const CONTEXT_TAGS = [
  'Headphones',
  'Late Night Drive',
  'Live Gig',
  'On Loop',
  'First Listen'
]

export const SCORE_TIERS = [
  { min: 95, max: 100, label: 'Holy Grail', key: 'grail', color: '#c084fc' },
  { min: 85, max: 94, label: 'Certified Banger', key: 'banger', color: '#3ddc84' },
  { min: 70, max: 84, label: 'On Repeat', key: 'repeat', color: '#38bdf8' },
  { min: 50, max: 69, label: 'Solid Vibe', key: 'vibe', color: '#f59e0b' },
  { min: 1, max: 49, label: 'Skip', key: 'skip', color: '#ff6b6b' }
]

/** Rounds and clamps any input into the 1–100 range. */
export function clampScore(value) {
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return MIN_SCORE
  return Math.max(MIN_SCORE, Math.min(MAX_SCORE, n))
}

/** Dynamic tier badge for a 1–100 score. */
export function getScoreTier(score) {
  const n = Number(score)
  if (!Number.isFinite(n) || n <= 0) {
    return { label: 'Slide to Rate', key: 'empty', color: '#8d7d80' }
  }
  const clamped = clampScore(n)
  return (
    SCORE_TIERS.find((tier) => clamped >= tier.min && clamped <= tier.max) ||
    SCORE_TIERS[SCORE_TIERS.length - 1]
  )
}

/** Community alignment badge shown after Blind Rating reveal. */
export function getCommunityMatchLabel(myScore, avgScore, ratingCount) {
  const count = Number(ratingCount) || 0
  if (count <= 1) {
    return { label: 'First Voter', tone: 'match', detail: 'You set the opening benchmark!' }
  }
  const diff = Number(myScore) - Number(avgScore)
  const abs = Math.abs(diff)
  if (abs <= 5) {
    return {
      label: 'Dead-On Match',
      tone: 'match',
      detail: `Within ${abs.toFixed(1)} pts of the community`
    }
  }
  if (diff >= 12 || (Number(myScore) >= 90 && diff >= 8)) {
    return {
      label: 'Superfan',
      tone: 'superfan',
      detail: `+${diff.toFixed(1)} pts higher than the crowd`
    }
  }
  if (abs >= 15) {
    return {
      label: 'Hot Take',
      tone: 'hottake',
      detail: `${diff > 0 ? '+' : ''}${diff.toFixed(1)} pts vs. community`
    }
  }
  return {
    label: diff > 0 ? 'Superfan' : 'Hot Take',
    tone: diff > 0 ? 'superfan' : 'hottake',
    detail: `${diff > 0 ? '+' : ''}${diff.toFixed(1)} pts vs. community`
  }
}

/** Upgrades iTunes 100x100bb artwork URLs to sharp 600x600bb. */
export function upgradeArtworkUrl(url) {
  if (!url) return null
  return String(url).replace(/\/\d+x\d+bb\./, '/600x600bb.')
}

/** Detects OPM / Pinoy / Tagalog genres from iTunes primaryGenreName. */
export function isOpmGenre(genre) {
  const g = String(genre || '').toLowerCase()
  return (
    g.includes('opm') ||
    g.includes('pinoy') ||
    g.includes('tagalog') ||
    g.includes('original pilipino music')
  )
}

export const SONG_STATS_FIELDS =
  'track_id, artist_id, collection_id, avg_score, rating_count, is_opm, track_name, artist_name, collection_name, primary_genre_name, artwork_url, track_view_url, last_rated_at'

/** Normalise a row from `song_rating_stats` or an iTunes search result. */
export function toTrack(record) {
  if (!record) return null
  const trackId = Number(record.track_id ?? record.trackId ?? record.id) || null
  const artistId = Number(record.artist_id ?? record.artistId) || null
  const collectionId = Number(record.collection_id ?? record.collectionId) || null
  const primaryGenreName = record.primary_genre_name ?? record.primaryGenreName ?? ''
  const artwork = upgradeArtworkUrl(
    record.artwork_url ?? record.artworkUrl100 ?? record.image ?? null
  )
  const trackViewUrl = record.track_view_url ?? record.trackViewUrl ?? record.url ?? null

  return {
    id: trackId ? String(trackId) : String(record.id || ''),
    trackId,
    artistId,
    collectionId,
    name: record.track_name ?? record.trackName ?? record.name ?? '',
    artists: record.artist_name ?? record.artistName ?? record.artists ?? '',
    album: record.collection_name ?? record.collectionName ?? record.album ?? '',
    primaryGenreName,
    image: artwork,
    url: trackViewUrl,
    trackViewUrl,
    preview: record.preview ?? record.previewUrl ?? null,
    isOpm: Boolean(record.is_opm ?? record.isOpm ?? isOpmGenre(primaryGenreName)),
    searchedCountry: record.country || 'PH'
  }
}

export function toStats(record) {
  if (!record) return null
  return {
    average: Number(record.avg_score ?? record.average_rating ?? 0),
    count: Number(record.rating_count ?? record.total_ratings ?? 0),
    isOpm: Boolean(record.is_opm),
    lastRatedAt: record.last_rated_at || null
  }
}

/** Check if any artist names in the result set are verified artists on Missing Sound. */
async function fetchVerifiedArtistNames(artistNames) {
  const unique = Array.from(
    new Set((artistNames || []).map((a) => String(a || '').trim()).filter(Boolean))
  )
  if (unique.length === 0) return new Set()
  try {
    const { data, error } = await supabase
      .from('profiles')
      .select('name')
      .eq('is_verified', true)
      .in('name', unique)
    if (error || !Array.isArray(data)) return new Set()
    return new Set(data.map((row) => String(row.name || '').trim().toLowerCase()))
  } catch {
    return new Set()
  }
}

/** Direct iTunes Search API (country=PH) fallback if Edge Function is unavailable. */
async function directItunesSearchPH(query) {
  const endpoint = new URL('https://itunes.apple.com/search')
  endpoint.searchParams.set('term', query)
  endpoint.searchParams.set('media', 'music')
  endpoint.searchParams.set('entity', 'song')
  endpoint.searchParams.set('country', 'PH')
  endpoint.searchParams.set('limit', '20')

  const res = await fetch(endpoint.toString(), {
    headers: { Accept: 'application/json' }
  })
  if (!res.ok) throw new Error(`iTunes search failed (${res.status})`)
  const payload = await res.json()
  const raw = Array.isArray(payload?.results) ? payload.results : []
  const seen = new Set()
  const tracks = []

  for (const item of raw) {
    const trackId = Number(item?.trackId)
    if (!trackId || !item?.trackName || seen.has(trackId)) continue
    if (item.kind && item.kind !== 'song') continue
    seen.add(trackId)
    tracks.push({
      id: String(trackId),
      trackId,
      collectionId: Number(item.collectionId) || null,
      artistId: Number(item.artistId) || null,
      name: String(item.trackName),
      artists: String(item.artistName ?? ''),
      album: String(item.collectionName ?? ''),
      primaryGenreName: String(item.primaryGenreName ?? ''),
      image: upgradeArtworkUrl(item.artworkUrl100),
      url: item.trackViewUrl || null,
      trackViewUrl: item.trackViewUrl || null,
      preview: item.previewUrl || null,
      isOpm: isOpmGenre(item.primaryGenreName),
      country: 'PH'
    })
  }
  return tracks
}

/**
 * Searches iTunes PH catalogue via Edge Function (with direct iTunes PH fallback),
 * and enriches OPM flags with verified Missing Sound Filipino artists.
 */
export async function searchTracks(query) {
  const q = query.trim()
  if (!q) return { tracks: [] }

  let rawTracks = []
  try {
    const { data, error } = await supabase.functions.invoke('music-search', {
      body: { q }
    })
    if (error || data?.error) {
      rawTracks = await directItunesSearchPH(q)
    } else {
      rawTracks = Array.isArray(data?.tracks) ? data.tracks : []
    }
  } catch {
    rawTracks = await directItunesSearchPH(q)
  }

  const normalized = rawTracks.map(toTrack).filter((t) => t && t.trackId)
  const verifiedSet = await fetchVerifiedArtistNames(normalized.map((t) => t.artists))

  const enriched = normalized.map((t) => ({
    ...t,
    isOpm: t.isOpm || verifiedSet.has(String(t.artists || '').trim().toLowerCase())
  }))

  return { tracks: enriched }
}

/** Stats for a batch of numeric trackIds, keyed by String(trackId). */
export async function fetchStatsForTracks(ids) {
  const numeric = Array.from(
    new Set((ids || []).map((id) => Number(id)).filter((n) => Number.isFinite(n) && n > 0))
  )
  if (numeric.length === 0) return {}

  let rows = null
  const rpc = await supabase.rpc('song_rating_stats_for_track_ids', {
    p_track_ids: numeric
  })
  if (!rpc.error && Array.isArray(rpc.data)) {
    rows = rpc.data
  } else {
    const direct = await supabase
      .from('song_rating_stats')
      .select(SONG_STATS_FIELDS)
      .in('track_id', numeric)
    if (direct.error) throw direct.error
    rows = direct.data
  }

  const map = {}
  for (const row of rows || []) {
    map[String(row.track_id)] = toStats(row)
  }
  return map
}

/** The signed-in member's own ratings (score, context_tag, review_note, is_opm) for a batch of tracks. */
export async function fetchMyRatings(userId, ids) {
  if (!userId) return {}
  const numeric = Array.from(
    new Set((ids || []).map((id) => Number(id)).filter((n) => Number.isFinite(n) && n > 0))
  )
  if (numeric.length === 0) return {}

  const { data, error } = await supabase
    .from('song_ratings')
    .select('track_id, score, context_tag, review_note, is_opm')
    .eq('user_id', userId)
    .in('track_id', numeric)

  if (error) throw error
  const map = {}
  for (const row of data || []) {
    map[String(row.track_id)] = {
      score: Number(row.score),
      contextTag: row.context_tag || '',
      reviewNote: row.review_note || '',
      isOpm: Boolean(row.is_opm)
    }
  }
  return map
}

/** Top Rated Charts with filter ('all' | 'opm' | 'gems'), sort ('desc' | 'asc'), and minVotes. */
export async function fetchTopRatedCharts({
  filter = 'all',
  sort = 'desc',
  minVotes = 1,
  limit = 40
} = {}) {
  let query = supabase.from('song_rating_stats').select(SONG_STATS_FIELDS)

  if (filter === 'opm') {
    query = query.eq('is_opm', true)
  } else if (filter === 'gems') {
    query = query.gte('avg_score', 80).lte('rating_count', 5)
  }

  if (minVotes > 1) {
    query = query.gte('rating_count', minVotes)
  }

  const { data, error } = await query
    .order('avg_score', { ascending: sort === 'asc' })
    .order('rating_count', { ascending: false })
    .limit(limit)

  if (error) throw error
  return data || []
}

export async function fetchRecentlyRated(limit = 30) {
  const { data, error } = await supabase
    .from('song_rating_stats')
    .select(SONG_STATS_FIELDS)
    .order('last_rated_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return data || []
}

/** Top rated song of the current month (falls back to all-time #1 if none this month). */
export async function fetchTopSongOfMonth() {
  const now = new Date()
  const monthStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString()

  const { data: monthly, error: monthlyErr } = await supabase
    .from('song_rating_stats')
    .select(SONG_STATS_FIELDS)
    .gte('last_rated_at', monthStart)
    .order('avg_score', { ascending: false })
    .order('rating_count', { ascending: false })
    .limit(1)

  if (!monthlyErr && Array.isArray(monthly) && monthly.length > 0) {
    return { track: toTrack(monthly[0]), stats: toStats(monthly[0]), isMonthly: true }
  }

  const { data: allTime, error: allTimeErr } = await supabase
    .from('song_rating_stats')
    .select(SONG_STATS_FIELDS)
    .order('avg_score', { ascending: false })
    .order('rating_count', { ascending: false })
    .limit(1)

  if (allTimeErr || !Array.isArray(allTime) || allTime.length === 0) return null
  return { track: toTrack(allTime[0]), stats: toStats(allTime[0]), isMonthly: false }
}

export async function fetchTrackStats(trackId) {
  const numeric = Number(trackId)
  if (!Number.isFinite(numeric) || numeric <= 0) return null
  const { data, error } = await supabase
    .from('song_rating_stats')
    .select(SONG_STATS_FIELDS)
    .eq('track_id', numeric)
    .maybeSingle()
  if (error) throw error
  return toStats(data)
}

/**
 * Score distribution for the share card: count, average, highest and lowest
 * with how many members gave each extreme.
 *
 * Reads only `score` rows for this track. If the query fails or the track has
 * no rows yet, it falls back to the supplied community stats and the member's
 * own score so sharing still works while offline / mid-save.
 */
export async function fetchTrackRatingBreakdown(
  trackId,
  { stats = null, score = null } = {}
) {
  const numeric = Number(trackId)
  const ownScore = Number(score)
  const hasOwnScore = Number.isFinite(ownScore) && ownScore > 0

  const fallbackCount = Math.max(0, Number(stats?.count) || 0)
  const fallbackAverageRaw = Number(stats?.average)
  const fallbackAverage =
    Number.isFinite(fallbackAverageRaw) && fallbackAverageRaw > 0
      ? fallbackAverageRaw
      : hasOwnScore
        ? ownScore
        : 0

  const fallback = {
    count: fallbackCount || (hasOwnScore ? 1 : 0),
    average: Number(fallbackAverage.toFixed(1)),
    highest: hasOwnScore ? Math.round(ownScore) : null,
    highestCount: hasOwnScore ? 1 : 0,
    lowest: hasOwnScore ? Math.round(ownScore) : null,
    lowestCount: hasOwnScore ? 1 : 0,
    fallback: true
  }

  if (!Number.isFinite(numeric) || numeric <= 0) return fallback

  try {
    const { data, error } = await supabase
      .from('song_ratings')
      .select('score')
      .eq('track_id', numeric)
      .not('score', 'is', null)

    if (error) throw error

    const scores = (data || [])
      .map((row) => Number(row.score))
      .filter((value) => Number.isFinite(value) && value > 0)

    if (scores.length === 0) return fallback

    const count = scores.length
    const average = Math.round((scores.reduce((sum, value) => sum + value, 0) / count) * 10) / 10
    const highest = Math.max(...scores)
    const lowest = Math.min(...scores)
    const highestCount = scores.filter((value) => value === highest).length
    const lowestCount = scores.filter((value) => value === lowest).length

    return {
      count,
      average,
      highest,
      highestCount,
      lowest,
      lowestCount,
      fallback: false
    }
  } catch {
    return fallback
  }
}

/** Lookup a single track by iTunes trackId (for direct /songs/rate/:trackId navigation). */
export async function fetchTrackById(trackId) {
  const numeric = Number(trackId)
  if (!Number.isFinite(numeric) || numeric <= 0) return null

  try {
    const res = await fetch(
      `https://itunes.apple.com/lookup?id=${numeric}&country=PH`,
      { headers: { Accept: 'application/json' } }
    )
    if (res.ok) {
      const payload = await res.json()
      const item = Array.isArray(payload?.results) ? payload.results[0] : null
      if (item?.trackId) {
        const track = toTrack(item)
        const verifiedSet = await fetchVerifiedArtistNames([track.artists])
        return {
          ...track,
          isOpm:
            track.isOpm ||
            verifiedSet.has(String(track.artists || '').trim().toLowerCase())
        }
      }
    }
  } catch {
    // Fallback to song_rating_stats if offline or iTunes lookup fails
  }

  const { data, error } = await supabase
    .from('song_rating_stats')
    .select(SONG_STATS_FIELDS)
    .eq('track_id', numeric)
    .maybeSingle()
  if (error) throw error
  return data ? toTrack(data) : null
}

export function artistHubPath(artistId, artistName) {
  const idPart = Number(artistId) > 0 ? String(Number(artistId)) : 'lookup'
  const nameQuery = artistName ? `?name=${encodeURIComponent(artistName)}` : ''
  return `/songs/artist/${idPart}${nameQuery}`
}

/** Highest-rated songs that a specific user voted on. */
export async function fetchUserTopRatedSongs(userId, limit = 5) {
  if (!userId) return []
  const { data, error } = await supabase
    .from('song_ratings')
    .select(
      'id, track_id, artist_id, collection_id, track_name, artist_name, collection_name, primary_genre_name, artwork_url, track_view_url, is_opm, score, context_tag, review_note, created_at'
    )
    .eq('user_id', userId)
    .not('score', 'is', null)
    .order('score', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit)

  if (error) return []
  return (data || []).map((row) => ({
    id: row.id,
    track: toTrack(row),
    score: Number(row.score),
    contextTag: row.context_tag || '',
    reviewNote: row.review_note || ''
  }))
}

/** Recent community liner notes for a track (revealed after the user rates). */
export async function fetchRecentTrackNotes(trackId, limit = 6) {
  const numeric = Number(trackId)
  if (!Number.isFinite(numeric) || numeric <= 0) return []
  const { data, error } = await supabase
    .from('song_ratings')
    .select('id, score, context_tag, review_note, created_at')
    .eq('track_id', numeric)
    .not('review_note', 'is', null)
    .neq('review_note', '')
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) return []
  return data || []
}

const ARTIST_HUB_ROW_FIELDS =
  'id, track_id, artist_id, collection_id, track_name, collection_name, artist_name, primary_genre_name, artwork_url, track_view_url, is_opm, score, context_tag, review_note, created_at, updated_at'

const ARTIST_HUB_PAGE_SIZE = 1000

async function fetchAllArtistRatingRows(applyFilter) {
  const collected = []
  for (let from = 0; ; from += ARTIST_HUB_PAGE_SIZE) {
    const { data, error } = await applyFilter(
      supabase
        .from('song_ratings')
        .select(ARTIST_HUB_ROW_FIELDS)
        .not('score', 'is', null)
    )
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + ARTIST_HUB_PAGE_SIZE - 1)
    if (error) throw error
    if (!Array.isArray(data) || data.length === 0) break
    collected.push(...data)
    if (data.length < ARTIST_HUB_PAGE_SIZE) break
  }
  return collected
}

function artistHubRowTimestamp(row) {
  const value = row?.updated_at || row?.created_at
  const time = value ? Date.parse(value) : NaN
  return Number.isFinite(time) ? time : 0
}

function roundHubScore(value) {
  const n = Number(value)
  return Number.isFinite(n) ? Number(n.toFixed(1)) : 0
}

/**
 * Fetch Artist Rating Hub data: complete artist stats, every rated song,
 * every rated album, and every individual rating row.
 *
 * Ratings are aggregated from `song_ratings` rather than the stats views so
 * that legacy rows with a null `artist_id` and duplicate artist IDs all count
 * toward the same artist (matched by artist ID and artist name).
 */
export async function fetchArtistHub(artistId, artistName) {
  const numericArtistId = Number(artistId)
  const hasId = Number.isFinite(numericArtistId) && numericArtistId > 0
  let resolvedName = String(artistName || '').trim()

  const rowsByIdentity = new Map()
  const addRows = (rows) => {
    for (const row of rows || []) {
      if (row?.id != null) rowsByIdentity.set(row.id, row)
    }
  }

  let idRows = []
  if (hasId) {
    idRows = await fetchAllArtistRatingRows((query) =>
      query.eq('artist_id', numericArtistId)
    )
    addRows(idRows)
  }

  if (!resolvedName && idRows.length > 0) {
    const latestWithName = [...idRows]
      .sort((a, b) => artistHubRowTimestamp(b) - artistHubRowTimestamp(a))
      .find((row) => String(row.artist_name || '').trim())
    resolvedName = String(latestWithName?.artist_name || '').trim()
  }

  if (resolvedName) {
    const nameRows = await fetchAllArtistRatingRows((query) =>
      query.ilike('artist_name', resolvedName)
    )
    addRows(nameRows)
  }

  const allRows = Array.from(rowsByIdentity.values()).sort(
    (a, b) => artistHubRowTimestamp(b) - artistHubRowTimestamp(a)
  )

  const scoredRows = allRows.filter((row) => {
    const score = Number(row.score)
    return (
      Number.isFinite(score) && score >= MIN_SCORE && score <= MAX_SCORE
    )
  })

  if (scoredRows.length === 0) {
    return {
      artistStats: null,
      songs: [],
      albums: [],
      ratings: [],
      topSong: null,
      topAlbum: null
    }
  }

  const ratedTrackIds = new Set()
  const tracksById = new Map()
  const albumsByKey = new Map()
  let scoreSum = 0
  let anyOpm = false

  for (const row of scoredRows) {
    const score = Number(row.score)
    scoreSum += score
    if (row.is_opm) anyOpm = true

    const rowTrackId =
      row.track_id == null ? null : Number(row.track_id) || null
    const rowCollectionId =
      row.collection_id == null ? null : Number(row.collection_id) || null
    const rowArtistId =
      row.artist_id == null ? null : Number(row.artist_id) || null

    if (rowTrackId) {
      ratedTrackIds.add(rowTrackId)

      let trackEntry = tracksById.get(rowTrackId)
      if (!trackEntry) {
        trackEntry = {
          track_id: rowTrackId,
          artist_id: rowArtistId,
          collection_id: rowCollectionId,
          track_name: row.track_name || '',
          collection_name: row.collection_name || '',
          artist_name: row.artist_name || resolvedName || '',
          primary_genre_name: row.primary_genre_name || '',
          artwork_url: row.artwork_url || null,
          track_view_url: row.track_view_url || null,
          is_opm: Boolean(row.is_opm),
          sum: 0,
          count: 0,
          lastRatedAt: null,
          lastRatedTs: 0
        }
        tracksById.set(rowTrackId, trackEntry)
      } else {
        if (trackEntry.artist_id == null && rowArtistId != null) {
          trackEntry.artist_id = rowArtistId
        }
        if (trackEntry.collection_id == null && rowCollectionId != null) {
          trackEntry.collection_id = rowCollectionId
        }
        if (!trackEntry.track_name && row.track_name) {
          trackEntry.track_name = row.track_name
        }
        if (!trackEntry.collection_name && row.collection_name) {
          trackEntry.collection_name = row.collection_name
        }
        if (!trackEntry.artist_name && row.artist_name) {
          trackEntry.artist_name = row.artist_name
        }
        if (!trackEntry.primary_genre_name && row.primary_genre_name) {
          trackEntry.primary_genre_name = row.primary_genre_name
        }
        if (!trackEntry.artwork_url && row.artwork_url) {
          trackEntry.artwork_url = row.artwork_url
        }
        if (!trackEntry.track_view_url && row.track_view_url) {
          trackEntry.track_view_url = row.track_view_url
        }
        trackEntry.is_opm = trackEntry.is_opm || Boolean(row.is_opm)
      }

      trackEntry.sum += score
      trackEntry.count += 1
      const rowTs = artistHubRowTimestamp(row)
      if (rowTs >= trackEntry.lastRatedTs) {
        trackEntry.lastRatedTs = rowTs
        trackEntry.lastRatedAt = row.updated_at || row.created_at || null
      }
    }

    const albumName = String(row.collection_name || '').trim()
    if (!albumName && !rowCollectionId) continue
    const albumKey = albumName
      ? `name:${albumName.toLowerCase()}`
      : `id:${rowCollectionId}`
    let albumEntry = albumsByKey.get(albumKey)
    if (!albumEntry) {
      albumEntry = {
        collection_id: rowCollectionId,
        artist_id: rowArtistId,
        collection_name: albumName || 'Untitled Album',
        artist_name: row.artist_name || resolvedName || '',
        artwork_url: row.artwork_url || null,
        sum: 0,
        total_ratings: 0,
        trackIds: new Set()
      }
      albumsByKey.set(albumKey, albumEntry)
    } else {
      if (albumEntry.collection_id == null && rowCollectionId != null) {
        albumEntry.collection_id = rowCollectionId
      }
      if (albumEntry.artist_id == null && rowArtistId != null) {
        albumEntry.artist_id = rowArtistId
      }
      if (!albumEntry.artwork_url && row.artwork_url) {
        albumEntry.artwork_url = row.artwork_url
      }
      if (
        (albumEntry.collection_name === 'Untitled Album' ||
          !albumEntry.collection_name) &&
        albumName
      ) {
        albumEntry.collection_name = albumName
      }
    }
    albumEntry.sum += score
    albumEntry.total_ratings += 1
    if (rowTrackId) albumEntry.trackIds.add(rowTrackId)
  }

  const songs = Array.from(tracksById.values())
    .map((entry) => {
      const track = toTrack(entry)
      return {
        track,
        stats: {
          average:
            entry.count > 0 ? roundHubScore(entry.sum / entry.count) : 0,
          count: entry.count,
          isOpm: entry.is_opm || Boolean(track?.isOpm),
          lastRatedAt: entry.lastRatedAt
        }
      }
    })
    .sort(
      (a, b) =>
        b.stats.average - a.stats.average || b.stats.count - a.stats.count
    )

  const albums = Array.from(albumsByKey.values())
    .map((entry) => ({
      collection_id: entry.collection_id,
      artist_id: entry.artist_id,
      collection_name: entry.collection_name,
      artist_name: entry.artist_name,
      artwork_url: entry.artwork_url,
      album_avg_score:
        entry.total_ratings > 0
          ? roundHubScore(entry.sum / entry.total_ratings)
          : 0,
      total_ratings: entry.total_ratings,
      rated_tracks_count: entry.trackIds.size
    }))
    .sort(
      (a, b) =>
        b.album_avg_score - a.album_avg_score ||
        b.total_ratings - a.total_ratings
    )

  const ratings = scoredRows.map((row) => {
    const rowTrackId =
      row.track_id == null ? null : Number(row.track_id) || null
    return {
      id: row.id,
      trackId: rowTrackId,
      track: rowTrackId ? toTrack(row) : null,
      trackName: row.track_name || 'Unknown track',
      artistName: row.artist_name || resolvedName || 'Artist',
      score: Number(row.score),
      contextTag: row.context_tag || '',
      reviewNote: row.review_note || '',
      isOpm: Boolean(row.is_opm),
      createdAt: row.created_at || null,
      updatedAt: row.updated_at || row.created_at || null
    }
  })

  const displayArtistName =
    resolvedName ||
    scoredRows.find((row) => String(row.artist_name || '').trim())
      ?.artist_name ||
    'Artist'
  const latestIdRow = scoredRows.find((row) => row.artist_id != null)

  const artistStats = {
    artist_id: hasId
      ? numericArtistId
      : Number(latestIdRow?.artist_id) || null,
    artist_name: displayArtistName,
    artist_avg_score: roundHubScore(scoreSum / scoredRows.length),
    total_ratings: scoredRows.length,
    rated_songs_count: ratedTrackIds.size,
    is_opm: anyOpm || songs.some((item) => item.track?.isOpm)
  }

  return {
    artistStats,
    songs,
    albums,
    ratings,
    topSong: songs[0] || null,
    topAlbum: albums[0] || null
  }
}

/** Create or replace the member's 1–100 rating for a track. */
export async function upsertRating({
  userId,
  track,
  score,
  contextTag = null,
  reviewNote = '',
  isOpm = false
}) {
  if (!userId) throw new Error('Sign in to rate a song.')
  const trackId = Number(track?.trackId ?? track?.id)
  if (!Number.isFinite(trackId) || trackId <= 0) {
    throw new Error('Pick a valid iTunes song first.')
  }

  const cleanScore = clampScore(score)
  const cleanNote = String(reviewNote || '').trim().slice(0, 140)

  if ((cleanScore < 30 || cleanScore > 95) && cleanNote.length === 0) {
    throw new Error('Add a short liner note (up to 140 chars) for scores below 30 or above 95.')
  }

  const payload = {
    user_id: userId,
    track_id: trackId,
    collection_id: Number(track.collectionId) || null,
    artist_id: Number(track.artistId) || null,
    track_name: track.name,
    collection_name: track.album || null,
    artist_name: track.artists,
    primary_genre_name: track.primaryGenreName || null,
    artwork_url: upgradeArtworkUrl(track.image) || null,
    track_view_url: track.trackViewUrl || track.url || null,
    is_opm: Boolean(isOpm || track.isOpm || isOpmGenre(track.primaryGenreName)),
    score: cleanScore,
    context_tag: contextTag || null,
    review_note: cleanNote || null
  }

  const { error } = await supabase
    .from('song_ratings')
    .upsert(payload, { onConflict: 'user_id,track_id' })

  if (error) throw error
}

/** Optimistic average/count update so the UI reacts immediately. */
export function optimisticStats(current, previousScore, nextScore) {
  const base = current || { average: 0, count: 0 }
  if (previousScore) {
    return {
      average:
        (base.average * base.count - previousScore + nextScore) / Math.max(1, base.count) ||
        nextScore,
      count: Math.max(1, base.count),
      lastRatedAt: new Date().toISOString()
    }
  }
  const count = base.count + 1
  return {
    average: (base.average * base.count + nextScore) / count,
    count,
    lastRatedAt: new Date().toISOString()
  }
}
