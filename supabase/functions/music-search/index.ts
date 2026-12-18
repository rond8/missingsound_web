// ============================================================
// supabase/functions/music-search/index.ts
//
// Track search for Missing Sound, backed by the public iTunes
// Search API. No API key, no account, no Premium requirement.
// Running it server-side also avoids the browser CORS limits of
// the Apple endpoint.
//
// Also exposes a one-off, idempotent album backfill for scores
// saved before album names were stored:
//   POST { "action": "backfill-albums" }
//
// Deploy:
//   supabase functions deploy music-search
// ============================================================

const CORS_HEADERS: Record<string, string> = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS',
}

const ITUNES_ENDPOINT = 'https://itunes.apple.com/search'
const ITUNES_LOOKUP = 'https://itunes.apple.com/lookup'
const STOREFRONTS = ['US', 'PH', 'GB']

type TrackResult = {
  id: string
  trackId: number
  collectionId: number | null
  artistId: number | null
  name: string
  artists: string
  album: string
  primaryGenreName: string
  image: string | null
  url: string | null
  trackViewUrl: string | null
  preview: string | null
  isOpm: boolean
  country: string
  durationMs: number
}

type RatingRow = {
  id: string
  spotify_track_id: string
  track_name: string
  artist_name: string
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, 'Content-Type': 'application/json' },
  })
}

/** Apple serves 100x100 art; ask for a sharp 600x600 copy. */
function pickArtwork(url?: string): string | null {
  if (!url) return null
  return url.replace(/\/\d+x\d+bb\./, '/600x600bb.')
}

function detectOpmGenre(genre?: string): boolean {
  const g = String(genre ?? '').toLowerCase()
  return (
    g.includes('opm') ||
    g.includes('pinoy') ||
    g.includes('tagalog') ||
    g.includes('original pilipino music')
  )
}

/* ------------------------------------------------------------------
 * Album backfill for scores saved before album_name was stored
 * ------------------------------------------------------------------ */

function serviceConfig(): { base: string; key: string } | null {
  // SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are injected into every
  // Edge Function by the platform.
  const base = Deno.env.get('SUPABASE_URL')
  const key = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
  if (!base || !key) return null
  return { base: base.replace(/\/$/, ''), key }
}

function serviceHeaders(
  key: string,
  extra: Record<string, string> = {},
): Record<string, string> {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    Accept: 'application/json',
    ...extra,
  }
}

async function rowsMissingAlbum(cfg: { base: string; key: string }): Promise<RatingRow[]> {
  const select =
    'select=id,spotify_track_id,track_name,artist_name&limit=1000'
  const endpoints = [
    `${cfg.base}/rest/v1/song_ratings?${select}&album_name=is.null`,
    `${cfg.base}/rest/v1/song_ratings?${select}&album_name=eq.`,
  ]

  const seen = new Set<string>()
  const rows: RatingRow[] = []

  for (const endpoint of endpoints) {
    const res = await fetch(endpoint, { headers: serviceHeaders(cfg.key) })
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      if (/album_name/i.test(text) && /does not exist/i.test(text)) {
        throw new Error(
          'MIGRATION_REQUIRED: run supabase/migrations/song_album_artist_stats.sql first.',
        )
      }
      throw new Error(`Could not read ratings (${res.status}): ${text.slice(0, 160)}`)
    }
    const list = await res.json()
    for (const row of Array.isArray(list) ? list : []) {
      if (!row?.id || seen.has(row.id)) continue
      seen.add(row.id)
      rows.push(row)
    }
  }

  return rows
}

/** Batched lookup by iTunes track id — one request covers up to 100 ids. */
async function lookupAlbums(
  trackIds: string[],
): Promise<Map<number, string>> {
  const albums = new Map<number, string>()
  const numeric = Array.from(
    new Set(
      trackIds
        .map((id) => /^itunes:(\d+)$/.exec(id)?.[1])
        .filter(Boolean)
        .map((value) => Number(value)),
    ),
  )

  for (const country of STOREFRONTS) {
    const missing = numeric.filter((id) => !albums.has(id))
    if (missing.length === 0) break

    for (let index = 0; index < missing.length; index += 100) {
      const chunk = missing.slice(index, index + 100)
      const url = `${ITUNES_LOOKUP}?id=${chunk.join(',')}&country=${country}`
      try {
        const res = await fetch(url, {
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(12000),
        })
        if (!res.ok) continue
        const payload = await res.json()
        for (const item of payload?.results ?? []) {
          const trackId = Number(item?.trackId)
          const album = item?.collectionName
          if (trackId && album && !albums.has(trackId)) {
            albums.set(trackId, String(album))
          }
        }
      } catch {
        /* try the next storefront */
      }
    }
  }

  return albums
}

/** Last resort for rows whose id is missing or not on iTunes anymore. */
async function searchAlbumByNames(row: RatingRow): Promise<string | null> {
  const term = `${row.artist_name ?? ''} ${row.track_name ?? ''}`.trim().slice(0, 120)
  if (!term) return null

  const url = new URL(ITUNES_ENDPOINT)
  url.searchParams.set('term', term)
  url.searchParams.set('media', 'music')
  url.searchParams.set('entity', 'song')
  url.searchParams.set('country', 'US')
  url.searchParams.set('limit', '5')

  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    })
    if (!res.ok) return null
    const payload = await res.json()
    const results: any[] = Array.isArray(payload?.results) ? payload.results : []
    const wanted = String(row.track_name ?? '').trim().toLowerCase()
    const exact = results.find(
      (item) => String(item?.trackName ?? '').trim().toLowerCase() === wanted,
    )
    const match = exact ?? results[0]
    return match?.collectionName ? String(match.collectionName) : null
  } catch {
    return null
  }
}

async function applyAlbums(
  cfg: { base: string; key: string },
  updates: Array<{ id: string; album: string }>,
): Promise<number> {
  // Group by album so one PATCH covers every score for that album.
  const byAlbum = new Map<string, string[]>()
  for (const update of updates) {
    const list = byAlbum.get(update.album) ?? []
    list.push(update.id)
    byAlbum.set(update.album, list)
  }

  let updated = 0
  for (const [album, ids] of byAlbum) {
    const endpoint = `${cfg.base}/rest/v1/song_ratings?id=in.(${ids.join(',')})`
    const res = await fetch(endpoint, {
      method: 'PATCH',
      headers: serviceHeaders(cfg.key, {
        'Content-Type': 'application/json',
        Prefer: 'return=representation',
      }),
      body: JSON.stringify({ album_name: album }),
    })
    if (!res.ok) {
      const text = await res.text().catch(() => '')
      throw new Error(`Could not update ratings (${res.status}): ${text.slice(0, 160)}`)
    }
    const rows = await res.json().catch(() => [])
    updated += Array.isArray(rows) ? rows.length : 0
  }

  return updated
}

async function handleBackfillAlbums() {
  const cfg = serviceConfig()
  if (!cfg) {
    return json({ error: 'Backfill is not configured on this project.' }, 503)
  }

  try {
    const rows = await rowsMissingAlbum(cfg)
    if (rows.length === 0) {
      return json({ action: 'backfill-albums', scanned: 0, updated: 0, unresolved: [] })
    }

    const albums = await lookupAlbums(rows.map((row) => row.spotify_track_id))
    const updates: Array<{ id: string; album: string }> = []
    const unresolved: Array<{ track_id: string; track: string; artist: string }> = []

    for (const row of rows) {
      const numeric = /^itunes:(\d+)$/.exec(row.spotify_track_id ?? '')?.[1]
      let album = numeric ? albums.get(Number(numeric)) : undefined

      if (!album) {
        // Few rows should land here; keep the pace gentle for Apple.
        album = (await searchAlbumByNames(row)) ?? undefined
        if (album) await new Promise((resolve) => setTimeout(resolve, 350))
      }

      if (album) {
        updates.push({ id: row.id, album })
      } else {
        unresolved.push({
          track_id: row.spotify_track_id,
          track: row.track_name,
          artist: row.artist_name,
        })
      }
    }

    const updated = updates.length ? await applyAlbums(cfg, updates) : 0
    return json({
      action: 'backfill-albums',
      scanned: rows.length,
      updated,
      unresolved,
    })
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown error'
    if (message.startsWith('MIGRATION_REQUIRED')) {
      return json(
        {
          error:
            'The album_name column is not there yet. Run supabase/migrations/song_album_artist_stats.sql in the SQL Editor, then call this again.',
        },
        409,
      )
    }
    return json({ error: message }, 500)
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: CORS_HEADERS })
  }

  let url: URL | null = null
  try {
    url = new URL(req.url)
  } catch {
    /* ignore */
  }

  let body: any = null
  if (req.method === 'POST') {
    body = await req.json().catch(() => null)
  }

  const action = body?.action ?? url?.searchParams.get('action')
  if (action === 'backfill-albums') {
    if (req.method !== 'POST') {
      return json({ error: 'Use POST for backfill-albums.' }, 405)
    }
    return await handleBackfillAlbums()
  }

  const query = String(url?.searchParams.get('q') ?? body?.q ?? '')
    .trim()
    .slice(0, 120)
  if (!query) {
    return json({ error: 'Missing search query', tracks: [] }, 400)
  }

  try {
    const country = 'PH'
    const endpoint = new URL(ITUNES_ENDPOINT)
    endpoint.searchParams.set('term', query)
    endpoint.searchParams.set('media', 'music')
    endpoint.searchParams.set('entity', 'song')
    endpoint.searchParams.set('country', country)
    endpoint.searchParams.set('limit', '20')

    const res = await fetch(endpoint, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(8000),
    })

    if (res.status === 403 || res.status === 429) {
      return json(
        {
          error: 'Apple is rate-limiting searches right now. Wait a few seconds and try again.',
          tracks: [],
        },
        429,
      )
    }
    if (!res.ok) {
      return json(
        { error: `Music search failed (${res.status})`, tracks: [] },
        502,
      )
    }

    const payload = await res.json()
    const raw: any[] = Array.isArray(payload?.results) ? payload.results : []

    const seen = new Set<number>()
    const tracks: TrackResult[] = []

    for (const item of raw) {
      const trackId = Number(item?.trackId)
      if (!trackId || !item?.trackName || seen.has(trackId)) continue
      // Music videos and audiobooks slip into some result sets.
      if (item.kind && item.kind !== 'song') continue
      seen.add(trackId)

      const name = String(item.trackName)
      const artists = String(item.artistName ?? '')
      const primaryGenreName = String(item.primaryGenreName ?? '')
      const trackViewUrl = item.trackViewUrl ? String(item.trackViewUrl) : null
      tracks.push({
        id: String(trackId),
        trackId,
        collectionId: Number(item.collectionId) || null,
        artistId: Number(item.artistId) || null,
        name,
        artists,
        album: item.collectionName ?? '',
        primaryGenreName,
        image: pickArtwork(item.artworkUrl100),
        url: trackViewUrl,
        trackViewUrl,
        preview: item.previewUrl ?? null,
        isOpm: detectOpmGenre(primaryGenreName),
        country,
        durationMs: Number(item.trackTimeMillis) || 0,
      })
    }

    return json({ tracks })
  } catch (err) {
    const message =
      err instanceof Error ? err.message : 'Unknown error'
    const timedOut = /timed? ?out|abort/i.test(message)
    return json(
      {
        error: timedOut
          ? 'The music search took too long. Please try again.'
          : 'Music search is unavailable right now. Please try again.',
        tracks: [],
      },
      timedOut ? 504 : 500,
    )
  }
})
