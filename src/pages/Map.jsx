import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import { useApp } from '../context/AppContext.jsx'
import { supabase } from '../lib/supabaseClient'
import { MAP_PLACES, PLACE_KIND_LABELS, PLACE_KIND_ICONS } from '../data/mapPlaces.js'

const FALLBACK_CENTER = [14.5995, 120.9842] // Manila, PH
const FALLBACK_ZOOM = 11

const BASEMAPS = {
  streets: {
    label: 'Streets',
    // OSM Standard — free, no API key, no watermark
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    options: {
      maxZoom: 19,
      subdomains: 'abc',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
    }
  },
  light: {
    label: 'Light',
    // OSM Humanitarian (HOT) — free, no key, lighter style
    url: 'https://{s}.tile.openstreetmap.fr/hot/{z}/{x}/{y}.png',
    options: {
      maxZoom: 19,
      subdomains: 'abc',
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, Tiles style by <a href="https://www.hotosm.org/">HOT</a>'
    }
  },
  dark: {
    label: 'Dark',
    // Esri dark-gray canvas — free, no key (CARTO now requires an API key, hence the watermark)
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}',
    options: {
      maxZoom: 19,
      attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ'
    }
  },
  satellite: {
    label: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    options: {
      maxZoom: 19,
      attribution: 'Tiles &copy; Esri &mdash; Source: Esri, Maxar, Earthstar Geographics'
    }
  }
}

// Well-known PH cities so text-only locations still land on the map instantly
const KNOWN_PLACES = {
  'manila': [14.5995, 120.9842],
  'quezon city': [14.676, 121.0437],
  'makati': [14.5547, 121.0244],
  'taguig': [14.5176, 121.0509],
  'pasig': [14.5764, 121.0851],
  'cebu': [10.3157, 123.8854],
  'cebu city': [10.3157, 123.8854],
  'davao': [7.1907, 125.4553],
  'davao city': [7.1907, 125.4553],
  'baguio': [16.4023, 120.596],
  'iloilo': [10.7202, 122.5621],
  'bacoor': [14.4623, 120.9565],
  'cavite': [14.4793, 120.8963],
  'batangas': [13.7565, 121.0583],
  'lipa': [13.9411, 121.1631],
  'lipa batangas': [13.9411, 121.1631],
  'laguna': [14.2691, 121.4113],
  'bulacan': [14.7943, 120.8799],
  'pampanga': [15.0794, 120.6198],
  'angeles': [15.1472, 120.5849],
  'olongapo': [14.8292, 120.2828],
  'naga': [13.6218, 123.1948],
  'legazpi': [13.1391, 123.7438],
  'tacloban': [11.2448, 125.0036],
  'cagayan de oro': [8.4542, 124.6319],
  'zamboanga': [6.9214, 122.079],
  'general santos': [6.1128, 125.1717],
  'butuan': [8.9475, 125.5406],
  'tagaytay': [14.1053, 120.9628],
  'antipolo': [14.5866, 121.1754],
  'caloocan': [14.6507, 120.9678],
  'valenzuela': [14.7008, 120.983],
  'marikina': [14.6507, 121.0309],
  'las pinas': [14.4445, 120.9939],
  'paranaque': [14.4793, 121.0198],
  'muntinlupa': [14.4081, 121.0415],
  'pasay': [14.5378, 121.0014],
  'mandaluyong': [14.5794, 121.0359],
  'san juan': [14.6019, 121.0355],
  'austin': [30.2672, -97.7431],
}

function jitter(seed, amount = 0.02) {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  const r1 = ((h % 1000) / 1000 - 0.5) * 2 * amount
  const r2 = (((h >> 3) % 1000) / 1000 - 0.5) * 2 * amount
  return [r1, r2]
}

function resolveKnownPlace(text) {
  if (!text) return null
  const key = text.toLowerCase().split(',')[0].trim()
  if (KNOWN_PLACES[key]) return KNOWN_PLACES[key]
  for (const [k, v] of Object.entries(KNOWN_PLACES)) {
    if (key.includes(k) || k.includes(key)) return v
  }
  return null
}

async function geocodeText(text) {
  const key = `ms-geo:${text.toLowerCase().trim()}`
  try {
    const cached = localStorage.getItem(key)
    if (cached) {
      const p = JSON.parse(cached)
      if (Array.isArray(p) && p.length === 2) return p
    }
  } catch { /* ignore */ }
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&q=${encodeURIComponent(text)}`,
      { headers: { Accept: 'application/json' } }
    )
    const arr = await res.json()
    if (arr && arr[0]) {
      const pt = [parseFloat(arr[0].lat), parseFloat(arr[0].lon)]
      try { localStorage.setItem(key, JSON.stringify(pt)) } catch { /* ignore */ }
      return pt
    }
  } catch { /* offline — ignore */ }
  return null
}

function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[c]))
}

function musicianIcon(m) {
  const initial = esc((m.name || 'M').trim().charAt(0).toUpperCase())
  const color = m.swatch || '#ff4d4d'
  const img = m.avatarUrl
    ? `<img src="${esc(m.avatarUrl)}" alt="" style="width:100%;height:100%;object-fit:cover;border-radius:50%" />`
    : `<span style="font-weight:900;font-size:15px;color:#fff">${initial}</span>`
  return L.divIcon({
    className: 'ms-pin-wrap',
    html:
      `<div style="position:relative;width:38px;height:48px;filter:drop-shadow(0 4px 8px rgba(0,0,0,.5))">` +
      `<div style="width:36px;height:36px;border-radius:50%;border:3px solid ${esc(color)};background:#1a1a1a;display:flex;align-items:center;justify-content:center;overflow:hidden">${img}</div>` +
      `<div style="position:absolute;left:50%;bottom:2px;transform:translateX(-50%);width:0;height:0;border-left:7px solid transparent;border-right:7px solid transparent;border-top:10px solid ${esc(color)}"></div>` +
      `</div>`,
    iconSize: [38, 48],
    iconAnchor: [19, 46],
    popupAnchor: [0, -44]
  })
}

function gigIcon() {
  return L.divIcon({
    className: 'ms-pin-wrap',
    html:
      `<div style="position:relative;width:38px;height:48px;filter:drop-shadow(0 4px 8px rgba(0,0,0,.5))">` +
      `<div style="width:36px;height:36px;border-radius:12px;border:2px solid #7a5c00;background:#FFD700;display:flex;align-items:center;justify-content:center;font-size:18px">🎸</div>` +
      `<div style="position:absolute;left:50%;bottom:2px;transform:translateX(-50%);width:0;height:0;border-left:7px solid transparent;border-right:7px solid transparent;border-top:10px solid #FFD700"></div>` +
      `</div>`,
    iconSize: [38, 48],
    iconAnchor: [19, 46],
    popupAnchor: [0, -44]
  })
}

function jamIcon() {
  return L.divIcon({
    className: 'ms-pin-wrap',
    html: '<div style="width:42px;height:42px;border-radius:50%;border:3px solid #fff;background:#ffb02e;display:flex;align-items:center;justify-content:center;font-size:22px;box-shadow:0 4px 10px #0008">🎸</div>',
    iconSize: [42, 42],
    iconAnchor: [21, 21],
    popupAnchor: [0, -22]
  })
}

function placeIcon(kind) {
  const isStudio = kind === 'studio'
  const color = isStudio ? '#5b8cff' : '#e11d38'
  const emoji = isStudio ? '🎙️' : '🎤'
  return L.divIcon({
    className: 'ms-pin-wrap',
    html:
      `<div style="position:relative;width:38px;height:48px;filter:drop-shadow(0 4px 8px rgba(0,0,0,.5))">` +
      `<div style="width:36px;height:36px;border-radius:12px;border:2px solid ${color};background:#1a1a1a;display:flex;align-items:center;justify-content:center;font-size:18px">${emoji}</div>` +
      `<div style="position:absolute;left:50%;bottom:2px;transform:translateX(-50%);width:0;height:0;border-left:7px solid transparent;border-right:7px solid transparent;border-top:10px solid ${color}"></div>` +
      `</div>`,
    iconSize: [38, 48],
    iconAnchor: [19, 46],
    popupAnchor: [0, -44]
  })
}

function distanceKm(aLat, aLng, bLat, bLng) {
  const toRad = (deg) => (deg * Math.PI) / 180
  const dLat = toRad(bLat - aLat)
  const dLng = toRad(bLng - aLng)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLng / 2) ** 2
  return 6371 * 2 * Math.asin(Math.min(1, Math.sqrt(h)))
}

function mapPlaceFromRow(row) {
  const lat = Number(row.latitude)
  const lng = Number(row.longitude)
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null
  return {
    id: row.id,
    kind: row.kind === 'studio' ? 'studio' : 'busking',
    name: row.name || 'Unnamed place',
    area: row.area || '',
    description: row.description || '',
    tags: Array.isArray(row.tags) ? row.tags : [],
    hours: row.hours || '',
    lat,
    lng,
    createdBy: row.created_by || null,
    createdAt: row.created_at || null
  }
}

// Community (Supabase) places first so they take priority over the
// bundled curated directory when names collide.
function mergePlaces(community, curated) {
  const seen = new Set()
  const merged = []
  for (const place of [...community, ...curated]) {
    const key = `${place.kind}:${String(place.name || '').trim().toLowerCase()}`
    if (seen.has(key)) continue
    seen.add(key)
    merged.push(place)
  }
  return merged
}

function meIcon() {
  return L.divIcon({
    className: 'ms-me-wrap',
    html:
      `<div style="position:relative;width:28px;height:28px">` +
      `<div class="ms-pulse" style="position:absolute;inset:0;border-radius:50%;background:rgba(51,136,255,.4);animation:ms-ping 1.8s ease-out infinite"></div>` +
      `<div style="position:absolute;inset:5px;border-radius:50%;background:#3388ff;border:3px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,.5)"></div>` +
      `</div><style>@keyframes ms-ping{0%{transform:scale(.6);opacity:1}100%{transform:scale(1.8);opacity:0}}</style>`,
    iconSize: [28, 28],
    iconAnchor: [14, 14]
  })
}

export default function MapPage() {
  const navigate = useNavigate()
  const { musicians, gigs, profile, setProfile } = useApp()
  const mapRef = useRef(null)
  const holderRef = useRef(null)
  const tileRef = useRef(null)
  const labelRef = useRef(null)
  const markersRef = useRef([])
  const markersByIdRef = useRef(new Map())
  const meMarkerRef = useRef(null)
  const [basemap, setBasemap] = useState('streets')
  const [layer, setLayer] = useState('all') // 'all' | 'busking' | 'studios' | 'musicians' | 'gigs'
  const [locating, setLocating] = useState(false)
  const [locMsg, setLocMsg] = useState('')
  const [query, setQuery] = useState('')
  const [searching, setSearching] = useState(false)
  const [showSuggestions, setShowSuggestions] = useState(false)
  const [activePlaceId, setActivePlaceId] = useState(null)
  const [communityPlaces, setCommunityPlaces] = useState([])
  const [placesLoading, setPlacesLoading] = useState(true)
  const [placesError, setPlacesError] = useState('')
  const [placeOpen, setPlaceOpen] = useState(false)
  const [placeKind, setPlaceKind] = useState('busking')
  const [placeName, setPlaceName] = useState('')
  const [placeArea, setPlaceArea] = useState('')
  const [placeDescription, setPlaceDescription] = useState('')
  const [placeHours, setPlaceHours] = useState('')
  const [placeTags, setPlaceTags] = useState('')
  const [placeCoords, setPlaceCoords] = useState(null)
  const [placeBusy, setPlaceBusy] = useState(false)
  const [placeLocating, setPlaceLocating] = useState(false)
  const [placeError, setPlaceError] = useState('')
  const [placeMsg, setPlaceMsg] = useState('')
  const [geoPins, setGeoPins] = useState([]) // geocoded {kind,id,lat,lng,label,sub,path}
  const [jamInvites, setJamInvites] = useState([])
  const [jamOpen, setJamOpen] = useState(false)
  const [jamTitle, setJamTitle] = useState('Open jam session')
  const [jamNote, setJamNote] = useState('Bring your instrument and let’s play!')
  const [jamRadius, setJamRadius] = useState(10)
  const [jamBusy, setJamBusy] = useState(false)

  const hasCoords = profile?.latitude && profile?.longitude
  const center = hasCoords
    ? [profile.latitude, profile.longitude]
    : FALLBACK_CENTER

  useEffect(() => {
    let cancelled = false
    supabase.from('jam_invites').select('id,title,message,location,latitude,longitude,expires_at')
      .gte('expires_at', new Date().toISOString()).order('created_at', { ascending: false }).limit(100)
      .then(({ data }) => { if (!cancelled && data) setJamInvites(data) })
    return () => { cancelled = true }
  }, [])

  // ---- community busking spots + studios (Supabase) ----
  useEffect(() => {
    let cancelled = false
    supabase
      .from('map_places')
      .select('id,created_by,kind,name,area,description,tags,hours,latitude,longitude,created_at')
      .order('created_at', { ascending: false })
      .limit(500)
      .then(({ data, error }) => {
        if (cancelled) return
        if (error) {
          console.error('Failed to load map places', error)
          setPlacesError(error.message)
        } else {
          setCommunityPlaces((data || []).map(mapPlaceFromRow).filter(Boolean))
          setPlacesError('')
        }
        setPlacesLoading(false)
      })
    return () => { cancelled = true }
  }, [])

  // live updates when other users add or remove places
  useEffect(() => {
    const channel = supabase
      .channel('map_places_live')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'map_places' },
        (payload) => {
          if (payload.eventType === 'DELETE') {
            const removedId = payload.old?.id
            if (removedId) setCommunityPlaces((old) => old.filter((p) => p.id !== removedId))
            return
          }
          const next = mapPlaceFromRow(payload.new)
          if (!next) return
          setCommunityPlaces((old) => [next, ...old.filter((p) => p.id !== next.id)])
        }
      )
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [])

  useEffect(() => {
    if (hasCoords && mapRef.current) mapRef.current.setView(center, 12)
  }, [hasCoords, profile?.latitude, profile?.longitude])

  useEffect(() => {
    const requestedId = new URLSearchParams(window.location.search).get('jam')
    const requestedInvite = jamInvites.find((invite) => invite.id === requestedId)
    if (requestedInvite && mapRef.current) {
      mapRef.current.setView([requestedInvite.latitude, requestedInvite.longitude], 14)
    }
  }, [jamInvites])

  // ---- init map once ----
  useEffect(() => {
    if (!holderRef.current || mapRef.current) return
    const map = L.map(holderRef.current, { zoomControl: false, attributionControl: true }).setView(center, hasCoords ? 12 : FALLBACK_ZOOM)
    L.control.zoom({ position: 'bottomright' }).addTo(map)
    L.control.scale({ position: 'bottomright', imperial: false }).addTo(map)
    const b = BASEMAPS.streets
    tileRef.current = L.tileLayer(b.url, b.options).addTo(map)
    mapRef.current = map
    // Holder uses absolute positioning — size is correct at mount, but
    // re-measure a few times in case the app shell is still settling
    const fix = () => map.invalidateSize()
    const t1 = setTimeout(fix, 100)
    const t2 = setTimeout(fix, 600)
    const t3 = setTimeout(fix, 1500)
    requestAnimationFrame(fix)
    const onResize = () => map.invalidateSize()
    window.addEventListener('resize', onResize)
    return () => {
      clearTimeout(t1)
      clearTimeout(t2)
      clearTimeout(t3)
      window.removeEventListener('resize', onResize)
      map.remove()
      mapRef.current = null
      tileRef.current = null
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // ---- basemap switching ----
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    const b = BASEMAPS[basemap] || BASEMAPS.streets
    if (tileRef.current) map.removeLayer(tileRef.current)
    if (labelRef.current) {
      map.removeLayer(labelRef.current)
      labelRef.current = null
    }
    tileRef.current = L.tileLayer(b.url, b.options).addTo(map)
    tileRef.current.bringToBack?.()
    if (basemap === 'satellite') {
      // Esri place/boundary labels — free, no key
      labelRef.current = L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        { maxZoom: 19, pane: 'overlayPane' }
      ).addTo(map)
    }
  }, [basemap])

  // ---- geocode text-only gigs + musicians so the map is actually populated ----
  useEffect(() => {
    let cancelled = false
    async function run() {
      const jobs = []
      gigs
        .filter((g) => !(g.latitude && g.longitude) && g.location)
        .slice(0, 30)
        .forEach((g) => jobs.push({ kind: 'gig', id: `gig:${g.id}`, text: g.location, title: g.title, sub: g.location, path: `/gigs/${g.id}` }))
      musicians
        .filter((m) => !(m.latitude && m.longitude) && m.location)
        .slice(0, 30)
        .forEach((m) => jobs.push({ kind: 'musician', id: `mus:${m.id}`, text: m.location, title: m.name, sub: (m.instruments || []).slice(0, 2).join(', '), path: `/profile/${m.id}`, m }))
      const out = []
      for (const j of jobs) {
        if (cancelled) return
        const known = resolveKnownPlace(j.text)
        if (known) {
          const [jx, jy] = jitter(j.id)
          out.push({ ...j, lat: known[0] + jx, lng: known[1] + jy, approx: true })
          continue
        }
      }
      // Only hit the network for the first few unknowns to stay fast + polite
      const unknowns = jobs.filter((j) => !resolveKnownPlace(j.text)).slice(0, 8)
      for (const j of unknowns) {
        if (cancelled) return
        const pt = await geocodeText(j.text)
        if (cancelled) return
        if (pt) {
          const [jx, jy] = jitter(j.id)
          out.push({ ...j, lat: pt[0] + jx, lng: pt[1] + jy, approx: true })
        }
        await new Promise((r) => setTimeout(r, 350)) // Nominatim politeness
      }
      if (!cancelled) setGeoPins(out)
    }
    run()
    return () => { cancelled = true }
  }, [gigs, musicians])

  const directPins = useMemo(() => {
    const list = []
    if (layer === 'all' || layer === 'musicians') {
      musicians
        .filter((m) => m.latitude && m.longitude)
        .slice(0, 300)
        .forEach((m) => list.push({
          kind: 'musician', id: `mus:${m.id}`, lat: m.latitude, lng: m.longitude,
          title: m.name, sub: (m.instruments || []).slice(0, 2).join(', '),
          path: `/profile/${m.id}`, m, approx: false
        }))
    }
    if (layer === 'all' || layer === 'gigs') {
      gigs
        .filter((g) => g.latitude && g.longitude)
        .slice(0, 300)
        .forEach((g) => list.push({
          kind: 'gig', id: `gig:${g.id}`, lat: g.latitude, lng: g.longitude,
          title: g.title, sub: g.location || '', path: `/gigs/${g.id}`, approx: false
        }))
    }
    return list
  }, [musicians, gigs, layer])

  const geoFiltered = useMemo(
    () => geoPins.filter((p) => layer === 'all' || (layer === 'musicians' && p.kind === 'musician') || (layer === 'gigs' && p.kind === 'gig')),
    [geoPins, layer]
  )

  const jamPins = useMemo(() => jamInvites.map((j) => ({
    kind: 'jam', id: `jam:${j.id}`, lat: j.latitude, lng: j.longitude,
    title: j.title, sub: `${j.location} · ${j.message || 'Open jam session'}`
  })), [jamInvites])

  const places = useMemo(
    () => mergePlaces(
      communityPlaces.map((p) => ({ ...p, createdByMe: !!p.createdBy && p.createdBy === profile?.id })),
      MAP_PLACES
    ),
    [communityPlaces, profile?.id]
  )

  const placePins = useMemo(() => places
    .filter((p) => (
      layer === 'all' ||
      (layer === 'busking' && p.kind === 'busking') ||
      (layer === 'studios' && p.kind === 'studio')
    ))
    .map((p) => ({
      ...p,
      title: p.name,
      sub: p.area,
      path: null,
      approx: false
    })), [places, layer])

  const allPins = useMemo(
    () => [...directPins, ...geoFiltered, ...jamPins, ...placePins],
    [directPins, geoFiltered, jamPins, placePins]
  )

  // ---- render markers ----
  useEffect(() => {
    const map = mapRef.current
    if (!map) return
    markersRef.current.forEach((mk) => map.removeLayer(mk))
    markersRef.current = []
    markersByIdRef.current = new Map()
    const openPopup = (pin) => {
      const el = document.createElement('div')
      el.style.minWidth = '190px'
      const isGig = pin.kind === 'gig'
      const isJam = pin.kind === 'jam'
      const isBusking = pin.kind === 'busking'
      const isStudio = pin.kind === 'studio'
      const isPlace = isBusking || isStudio
      const accent = isStudio ? '#5b8cff' : isBusking ? '#e11d38' : isGig ? '#FFD700' : '#ff4d4d'
      const buttonLabel = isPlace ? '🧭 Directions' : isGig ? 'View gig' : 'View profile'
      const canDelete = isPlace && pin.createdByMe
      el.innerHTML =
        `<div style="font-weight:800;font-size:14px;color:#111">${esc(pin.title)}</div>` +
        (pin.sub ? `<div style="font-size:12px;color:#555;margin-top:2px">${esc(pin.sub)}</div>` : '') +
        (isPlace ? `<div style="font-size:11px;font-weight:800;color:${accent};margin-top:5px">${PLACE_KIND_ICONS[pin.kind]} ${PLACE_KIND_LABELS[pin.kind]}</div>` : '') +
        (isPlace && pin.description ? `<div style="font-size:12px;color:#444;margin-top:5px;line-height:1.35">${esc(pin.description)}</div>` : '') +
        (isPlace && pin.hours ? `<div style="font-size:11px;color:#777;margin-top:4px">🕒 ${esc(pin.hours)}</div>` : '') +
        (pin.approx ? `<div style="font-size:11px;color:#888;margin-top:2px">📍 Approximate area</div>` : '') +
        (isJam ? `<div style="font-size:11px;color:#8a4b00;margin-top:6px">🎸 Nearby jam invite</div>` : '') +
        (isStudio ? `<div style="font-size:10px;color:#999;margin-top:5px">Community-listed — confirm details before visiting.</div>` : '') +
        (isJam ? '' : `<button data-action="primary" style="margin-top:8px;background:${accent};color:${isPlace || !isGig ? '#fff' : '#111'};border:none;border-radius:8px;padding:6px 14px;font-weight:700;cursor:pointer;width:100%">${buttonLabel}</button>`) +
        (canDelete ? `<button data-action="delete" style="margin-top:6px;background:transparent;color:#b3261e;border:1px solid #e0b4b0;border-radius:8px;padding:5px 10px;font-weight:700;font-size:11px;cursor:pointer;width:100%">Remove my listing</button>` : '')
      el.querySelector('[data-action="primary"]')?.addEventListener('click', () => {
        if (isPlace) {
          window.open(
            `https://www.google.com/maps/dir/?api=1&destination=${pin.lat},${pin.lng}`,
            '_blank',
            'noopener'
          )
          return
        }
        map.closePopup()
        navigate(pin.path)
      })
      el.querySelector('[data-action="delete"]')?.addEventListener('click', () => {
        map.closePopup()
        deletePlace(pin.id)
      })
      return el
    }
    allPins.forEach((pin) => {
      const mk = L.marker([pin.lat, pin.lng], {
        icon: pin.kind === 'jam'
          ? jamIcon()
          : pin.kind === 'gig'
            ? gigIcon()
            : pin.kind === 'busking' || pin.kind === 'studio'
              ? placeIcon(pin.kind)
              : musicianIcon(pin.m || {}),
        opacity: pin.approx ? 0.85 : 1
      }).addTo(map).bindPopup(openPopup(pin))
      markersRef.current.push(mk)
      markersByIdRef.current.set(pin.id, mk)
    })
    // my location dot
    if (meMarkerRef.current) {
      map.removeLayer(meMarkerRef.current)
      meMarkerRef.current = null
    }
    if (hasCoords) {
      meMarkerRef.current = L.marker([profile.latitude, profile.longitude], { icon: meIcon(), zIndexOffset: 1000 })
        .addTo(map)
        .bindPopup('📍 You are here')
    }
  }, [allPins, navigate, hasCoords, profile?.latitude, profile?.longitude])

  // ---- open the popup for the place picked from search ----
  useEffect(() => {
    if (!activePlaceId) return
    const mk = markersByIdRef.current.get(activePlaceId)
    if (mk) mk.openPopup()
  }, [activePlaceId, allPins])

  function fitPins(pins) {
    const map = mapRef.current
    if (!map) return
    const pts = pins.map((p) => [p.lat, p.lng])
    if (hasCoords) pts.push([profile.latitude, profile.longitude])
    if (pts.length === 0) {
      map.setView(FALLBACK_CENTER, FALLBACK_ZOOM)
      return
    }
    map.fitBounds(L.latLngBounds(pts), { padding: [50, 50], maxZoom: 13 })
  }

  function fitAll() {
    fitPins(allPins)
  }

  // auto-fit on first load with user/gig/jam data only — the place
  // directory spans the whole country, so it should not zoom us out.
  const fittedOnce = useRef(false)
  const livePins = useMemo(
    () => [...directPins, ...geoFiltered, ...jamPins],
    [directPins, geoFiltered, jamPins]
  )
  useEffect(() => {
    if (!fittedOnce.current && livePins.length > 0 && mapRef.current) {
      fittedOnce.current = true
      fitPins(livePins)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [livePins.length])

  const counts = {
    musicians: musicians.filter((m) => m.latitude && m.longitude).length + geoPins.filter((p) => p.kind === 'musician').length,
    gigs: gigs.filter((g) => g.latitude && g.longitude).length + geoPins.filter((p) => p.kind === 'gig').length,
    busking: places.filter((p) => p.kind === 'busking').length,
    studios: places.filter((p) => p.kind === 'studio').length
  }
  const empty = allPins.length === 0

  // live suggestions from the busking / studio directory
  const searchSuggestions = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return []
    const terms = q.split(/\s+/)
    return places
      .filter((p) => {
        const hay = [p.name, p.area, PLACE_KIND_LABELS[p.kind], ...(p.tags || [])]
          .join(' ')
          .toLowerCase()
        return terms.every((t) => hay.includes(t))
      })
      .map((p) => ({
        ...p,
        km: hasCoords ? distanceKm(profile.latitude, profile.longitude, p.lat, p.lng) : null
      }))
      .sort((a, b) => {
        if (a.km != null && b.km != null) return a.km - b.km
        return a.name.localeCompare(b.name)
      })
      .slice(0, 8)
  }, [query, hasCoords, profile?.latitude, profile?.longitude, places])

  function selectPlace(place) {
    if (!place) return
    setShowSuggestions(false)
    setQuery(place.name)
    setActivePlaceId(place.id)
    setLocMsg('')
    const map = mapRef.current
    if (!map) return
    if (layer !== 'all') setLayer('all')
    map.setView([place.lat, place.lng], 16)
  }

  async function handleShareLocation() {
    setLocMsg('')
    if (!navigator.geolocation) {
      setLocMsg('Geolocation is not supported on this device.')
      return
    }
    setLocating(true)
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords
        const { error } = await setProfile({ ...profile, latitude, longitude })
        setLocating(false)
        if (error) {
          setLocMsg('Could not save location: ' + error.message)
          return
        }
        if (mapRef.current) mapRef.current.setView([latitude, longitude], 13)
        setLocMsg('You are on the map!')
      },
      (err) => {
        setLocating(false)
        setLocMsg(err.code === 1
          ? 'Location blocked — allow it in your browser/app settings, then retry.'
          : 'Could not get your location: ' + err.message)
      },
      { enableHighAccuracy: true, timeout: 15000 }
    )
  }

  function handleRecenter() {
    if (hasCoords && mapRef.current) {
      mapRef.current.setView([profile.latitude, profile.longitude], 13)
    } else {
      handleShareLocation()
    }
  }

  async function handleSearch(e) {
    e?.preventDefault?.()
    const q = query.trim()
    if (!q || !mapRef.current) return
    setShowSuggestions(false)
    // busking spots and studios first
    if (searchSuggestions.length > 0) {
      selectPlace(searchSuggestions[0])
      return
    }
    // known place next (instant)
    const known = resolveKnownPlace(q)
    if (known) {
      mapRef.current.setView(known, 13)
      return
    }
    setSearching(true)
    const pt = await geocodeText(q)
    setSearching(false)
    if (pt && mapRef.current) {
      mapRef.current.setView(pt, 13)
    } else {
      setLocMsg(`No results for "${q}". Try a city, busking spot, or studio.`)
    }
  }

  // ---- add / remove community places ----
  function openAddPlace() {
    setPlaceKind(layer === 'studios' ? 'studio' : 'busking')
    setPlaceName('')
    setPlaceArea(profile?.location || '')
    setPlaceDescription('')
    setPlaceHours('')
    setPlaceTags('')
    setPlaceError('')
    setPlaceMsg('')
    setPlaceCoords(null)
    setPlaceOpen(true)
  }

  function useMapCenterForPlace() {
    const c = mapRef.current?.getCenter()
    if (!c) return
    setPlaceCoords({ lat: c.lat, lng: c.lng })
    setPlaceError('')
    setPlaceMsg('Location set to the current map center.')
  }

  function useMyLocationForPlace() {
    setPlaceError('')
    if (!navigator.geolocation) {
      setPlaceError('Geolocation is not supported on this device.')
      return
    }
    setPlaceLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const { latitude, longitude } = pos.coords
        setPlaceCoords({ lat: latitude, lng: longitude })
        setPlaceLocating(false)
        setPlaceMsg('Location set to your current position.')
        mapRef.current?.setView([latitude, longitude], 15)
      },
      (err) => {
        setPlaceLocating(false)
        setPlaceError(err.code === 1
          ? 'Location blocked — allow it in your browser/app settings, then retry.'
          : 'Could not get your location: ' + err.message)
      },
      { enableHighAccuracy: true, timeout: 15000 }
    )
  }

  async function locatePlaceArea(e) {
    e?.preventDefault?.()
    const q = placeArea.trim() || placeName.trim()
    if (!q) {
      setPlaceError('Type an area or address first.')
      return
    }
    setPlaceError('')
    setPlaceMsg('')
    setPlaceLocating(true)
    const known = resolveKnownPlace(q)
    const pt = known || await geocodeText(q)
    setPlaceLocating(false)
    if (!pt) {
      setPlaceError(`Could not find "${q}". Try a more specific address, or use the map center / your location.`)
      return
    }
    setPlaceCoords({ lat: pt[0], lng: pt[1] })
    setPlaceMsg(`Location set near ${q}.`)
    mapRef.current?.setView(pt, 15)
  }

  async function savePlace(e) {
    e.preventDefault()
    if (!profile?.id) {
      setPlaceError('Sign in to add a place.')
      return
    }
    const name = placeName.trim()
    const area = placeArea.trim()
    if (!name) {
      setPlaceError('Give the place a name.')
      return
    }
    let coords = placeCoords
    if (!coords) {
      const q = area || name
      const known = resolveKnownPlace(q)
      const pt = known || await geocodeText(q)
      if (!pt) {
        setPlaceError('Set the location with “Use map center”, your position, or a more specific address.')
        return
      }
      coords = { lat: pt[0], lng: pt[1] }
    }
    setPlaceBusy(true)
    setPlaceError('')
    const tags = placeTags
      .split(',')
      .map((t) => t.trim())
      .filter(Boolean)
      .slice(0, 8)
    const { data, error } = await supabase
      .from('map_places')
      .insert({
        created_by: profile.id,
        kind: placeKind,
        name,
        area,
        description: placeDescription.trim(),
        tags,
        hours: placeHours.trim(),
        latitude: coords.lat,
        longitude: coords.lng
      })
      .select('id,created_by,kind,name,area,description,tags,hours,latitude,longitude,created_at')
      .single()
    setPlaceBusy(false)
    if (error) {
      const missingTable = error.code === '42P01' || /schema cache|does not exist|could not find the table/i.test(error.message)
      setPlaceError(missingTable
        ? 'The map_places table is not set up in Supabase yet. Run supabase_map_places_schema.sql, then try again.'
        : error.message)
      return
    }
    const added = mapPlaceFromRow(data)
    if (!added) {
      setPlaceError('Saved, but the response was missing coordinates. Refresh the map.')
      return
    }
    setCommunityPlaces((old) => [{ ...added, createdByMe: true }, ...old.filter((p) => p.id !== added.id)])
    setPlaceOpen(false)
    setLayer('all')
    setActivePlaceId(added.id)
    mapRef.current?.setView([added.lat, added.lng], 16)
    setLocMsg(`Added “${added.name}” to the map.`)
  }

  async function deletePlace(id) {
    if (!profile?.id) return
    if (!window.confirm('Remove this listing from the map?')) return
    const { error } = await supabase
      .from('map_places')
      .delete()
      .eq('id', id)
      .eq('created_by', profile.id)
    if (error) {
      setLocMsg('Could not remove listing: ' + error.message)
      return
    }
    setCommunityPlaces((old) => old.filter((p) => p.id !== id))
    if (activePlaceId === id) setActivePlaceId(null)
    setLocMsg('Listing removed from the map.')
  }

  async function createJamInvite(e) {    e.preventDefault()
    const map = mapRef.current
    const point = map?.getCenter()
    if (!point || !profile?.id) {
      setLocMsg('Sign in and choose a map location before creating a jam invite.')
      return
    }
    setJamBusy(true)
    const location = query.trim() || profile.location || 'Nearby map area'
    const { data, error } = await supabase.rpc('create_jam_invite', {
      p_title: jamTitle.trim() || 'Open jam session',
      p_message: jamNote.trim(),
      p_location: location,
      p_latitude: point.lat,
      p_longitude: point.lng,
      p_radius_km: Number(jamRadius)
    })
    setJamBusy(false)
    if (error) {
      setLocMsg(`Could not create jam invite: ${error.message}`)
      return
    }
    const invite = data?.invite
    if (invite) setJamInvites((old) => [invite, ...old.filter((j) => j.id !== invite.id)])
    setJamOpen(false)
    setLocMsg(`Jam invite posted. ${data?.notified_count ?? 0} nearby Band Members notified.`)
  }

  return (
    <div className="app-screen reels-mode" style={{ padding: 0, position: 'relative', display: 'flex', flexDirection: 'column' }}>
      <div
        ref={holderRef}
        style={{ position: 'absolute', inset: 0, background: '#e8e4dc', zIndex: 0 }}
      />

      {/* top controls: search + filters */}
      <div style={{ position: 'absolute', top: 12, left: 12, right: 12, zIndex: 30, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ position: 'relative' }}>
          <form onSubmit={handleSearch} style={{ display: 'flex', gap: 8 }}>
            <input
              value={query}
              onChange={(e) => { setQuery(e.target.value); setShowSuggestions(true); setLocMsg('') }}
              onFocus={() => setShowSuggestions(true)}
              onBlur={() => setTimeout(() => setShowSuggestions(false), 150)}
              placeholder="Search busking spots or studios…"
              aria-label="Search busking spots or studios"
              style={{
                flex: 1, borderRadius: 12, border: '1px solid rgba(255,255,255,.15)',
                background: 'rgba(0,0,0,.65)', color: '#fff', padding: '10px 12px',
                fontSize: 14, outline: 'none', backdropFilter: 'blur(6px)'
              }}
            />
            <button
              type="submit"
              disabled={searching}
              style={{ borderRadius: 12, border: 'none', background: '#FFD700', fontWeight: 800, padding: '0 14px', cursor: 'pointer' }}
            >
              {searching ? '…' : '🔍'}
            </button>
          </form>

          {showSuggestions && query.trim().length > 0 && (
            <div style={{
              position: 'absolute', top: 'calc(100% + 6px)', left: 0, right: 0,
              background: 'rgba(12,12,12,.97)', border: '1px solid rgba(255,255,255,.14)',
              borderRadius: 12, overflow: 'hidden', boxShadow: '0 16px 40px rgba(0,0,0,.65)',
              backdropFilter: 'blur(8px)', maxHeight: '52vh', overflowY: 'auto', zIndex: 20
            }}>
              {searchSuggestions.length === 0 ? (
                <div style={{ padding: '11px 12px', fontSize: 12, color: 'rgba(255,255,255,.6)' }}>
                  No busking spots or studios match — press 🔍 to search the whole map.
                </div>
              ) : searchSuggestions.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onMouseDown={(e) => { e.preventDefault(); selectPlace(p) }}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 10, width: '100%',
                    background: 'transparent', border: 0, color: '#fff', cursor: 'pointer',
                    padding: '9px 12px', borderBottom: '1px solid rgba(255,255,255,.08)'
                  }}
                >
                  <span style={{ fontSize: 18, flex: '0 0 auto' }}>{PLACE_KIND_ICONS[p.kind]}</span>
                  <span style={{ flex: 1, minWidth: 0, textAlign: 'left' }}>
                    <span style={{ display: 'block', fontWeight: 700, fontSize: 13, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {p.name}
                    </span>
                    <span style={{ display: 'block', fontSize: 11, color: 'rgba(255,255,255,.62)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {PLACE_KIND_LABELS[p.kind]} · {p.area}
                      {p.km != null ? ` · ${p.km < 10 ? p.km.toFixed(1) : Math.round(p.km)} km` : ''}
                    </span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 2, scrollbarWidth: 'none', WebkitOverflowScrolling: 'touch' }}>
          {[
            { id: 'all', label: 'All' },
            { id: 'busking', label: `🎤 Busking (${counts.busking})` },
            { id: 'studios', label: `🎙️ Studios (${counts.studios})` },
            { id: 'musicians', label: `Musicians (${counts.musicians})` },
            { id: 'gigs', label: `Gigs (${counts.gigs})` }
          ].map((t) => (
            <button
              key={t.id}
              className={`chip${layer === t.id ? ' selected' : ''}`}
              style={{
                background: layer === t.id ? undefined : 'rgba(0,0,0,0.55)',
                backdropFilter: 'blur(4px)',
                flex: '0 0 auto',
                whiteSpace: 'nowrap'
              }}
              onClick={() => { setLayer(t.id); setActivePlaceId(null); setShowSuggestions(false) }}
            >
              {t.label}
            </button>
          ))}
          <button
            className="chip"
            onClick={openAddPlace}
            title="Add a busking spot or studio"
            style={{
              background: 'rgba(225,29,56,0.28)',
              border: '1px solid rgba(225,29,56,0.65)',
              color: '#fff',
              backdropFilter: 'blur(4px)',
              flex: '0 0 auto',
              whiteSpace: 'nowrap'
            }}
          >
            ＋ Add place
          </button>
        </div>
      </div>

      {/* basemap switcher */}
      <div style={{ position: 'absolute', top: 128, right: 12, zIndex: 30, display: 'flex', flexDirection: 'column', gap: 6, background: 'rgba(0,0,0,.6)', borderRadius: 12, padding: 6, backdropFilter: 'blur(6px)', border: '1px solid rgba(255,255,255,.12)' }}>
        {Object.entries(BASEMAPS).map(([id, b]) => (
          <button
            key={id}
            onClick={() => setBasemap(id)}
            title={b.label}
            style={{
              border: basemap === id ? '2px solid #FFD700' : '2px solid transparent',
              borderRadius: 8, background: basemap === id ? 'rgba(255,215,0,.15)' : 'transparent',
              color: '#fff', fontSize: 11, fontWeight: 800, padding: '6px 8px', cursor: 'pointer'
            }}
          >
            {id === 'streets' ? '🗺️' : id === 'satellite' ? '🛰️' : id === 'dark' ? '🌙' : '☀️'} {b.label}
          </button>
        ))}
      </div>

      {/* locate / fit buttons */}
      {profile?.accountType === 'Band Member' && <div style={{ position: 'absolute', right: 12, bottom: 164, zIndex: 30 }}>
        <button onClick={() => setJamOpen(true)} title="Invite nearby musicians to jam" style={{ border: 0, borderRadius: 12, padding: '11px 14px', background: '#FFD700', color: '#17130c', fontWeight: 900, boxShadow: '0 3px 14px #0008', cursor: 'pointer' }}>🎸 Start a jam</button>
      </div>}
      <div style={{ position: 'absolute', right: 12, bottom: 64, zIndex: 30, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <button
          onClick={handleRecenter}
          disabled={locating}
          title="My location"
          style={{ width: 44, height: 44, borderRadius: '50%', border: '1px solid rgba(255,255,255,.2)', background: 'rgba(0,0,0,.65)', color: '#fff', fontSize: 20, cursor: 'pointer', backdropFilter: 'blur(6px)' }}
        >
          {locating ? '…' : '🎯'}
        </button>
        <button
          onClick={fitAll}
          title="Show all pins"
          style={{ width: 44, height: 44, borderRadius: '50%', border: '1px solid rgba(255,255,255,.2)', background: 'rgba(0,0,0,.65)', color: '#fff', fontSize: 20, cursor: 'pointer', backdropFilter: 'blur(6px)' }}
        >
          ⤢
        </button>
      </div>

      <div
        className="field-hint"
        style={{
          position: 'absolute',
          bottom: 12,
          left: 12,
          zIndex: 30,
          background: 'rgba(0,0,0,0.55)',
          padding: '6px 12px',
          borderRadius: 8,
          backdropFilter: 'blur(4px)',
          maxWidth: 'calc(100% - 24px)',
          lineHeight: 1.4
        }}
      >
        🎤 busking · 🎙️ studios · 🔴 musicians · 🎸 gigs{geoPins.length > 0 ? ' · dimmed = approximate' : ''} · {allPins.length} pin{allPins.length === 1 ? '' : 's'}
      </div>

      {locMsg && (
        <div style={{ position: 'absolute', bottom: 48, left: 12, right: 68, zIndex: 30, background: 'rgba(0,0,0,.7)', color: '#ffd', padding: '8px 12px', borderRadius: 10, fontSize: 12 }}>
          {locMsg}
        </div>
      )}

      {placeOpen && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget) setPlaceOpen(false) }}
          style={{ position: 'absolute', inset: 0, zIndex: 55, background: '#0009', display: 'grid', placeItems: 'center', padding: 18 }}
        >
          <form
            onSubmit={savePlace}
            style={{
              width: '100%', maxWidth: 430, maxHeight: '90vh', overflowY: 'auto',
              background: 'var(--bg-elevated)', color: 'var(--text)',
              border: '1px solid var(--line-strong)', borderRadius: 18, padding: 20,
              boxShadow: '0 20px 50px #0009'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <h2 style={{ margin: 0 }}>Add a place</h2>
              <button
                type="button"
                onClick={() => setPlaceOpen(false)}
                aria-label="Close"
                style={{ border: 0, background: 'transparent', color: 'var(--text)', fontSize: 20, cursor: 'pointer' }}
              >
                ✕
              </button>
            </div>
            <p className="field-hint" style={{ marginTop: 4 }}>
              Share a busking spot or studio with everyone on the map.
            </p>

            {placesError && (
              <p className="field-hint" style={{ color: 'var(--venue-red)', marginTop: 0 }}>
                Could not load community places: {placesError}.
                {/schema cache|does not exist|could not find the table/i.test(placesError)
                  ? ' Run supabase_map_places_schema.sql in Supabase, then reload.'
                  : ' Check your connection and try again.'}
              </p>
            )}

            <div className="chip-select" style={{ marginBottom: 12 }}>
              {[
                { id: 'busking', label: '🎤 Busking spot' },
                { id: 'studio', label: '🎙️ Studio' }
              ].map((k) => (
                <button
                  key={k.id}
                  type="button"
                  className={`chip${placeKind === k.id ? ' selected' : ''}`}
                  onClick={() => setPlaceKind(k.id)}
                >
                  {k.label}
                </button>
              ))}
            </div>

            <label className="field">
              Name
              <input
                value={placeName}
                onChange={(e) => setPlaceName(e.target.value)}
                maxLength={120}
                required
                placeholder={placeKind === 'studio' ? 'e.g. Northside Recording Studio' : 'e.g. Riverside Park amphitheater'}
              />
            </label>

            <label className="field">
              Area / address
              <input
                value={placeArea}
                onChange={(e) => setPlaceArea(e.target.value)}
                maxLength={160}
                placeholder="e.g. Marikina City, near the river park"
              />
            </label>

            <label className="field">
              Description
              <textarea
                value={placeDescription}
                onChange={(e) => setPlaceDescription(e.target.value)}
                maxLength={600}
                rows={3}
                placeholder="Why it’s a good spot, what’s around, what to expect…"
              />
            </label>

            <label className="field">
              Best hours (optional)
              <input
                value={placeHours}
                onChange={(e) => setPlaceHours(e.target.value)}
                maxLength={80}
                placeholder="e.g. Weekends, 5–9 PM"
              />
            </label>

            <label className="field">
              Tags (comma separated, optional)
              <input
                value={placeTags}
                onChange={(e) => setPlaceTags(e.target.value)}
                maxLength={160}
                placeholder="acoustic, outdoor, night crowd"
              />
            </label>

            <div className="field">
              Location
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
                <button type="button" className="chip" onClick={useMyLocationForPlace} disabled={placeLocating}>
                  📍 {placeLocating ? 'Locating…' : 'My location'}
                </button>
                <button type="button" className="chip" onClick={useMapCenterForPlace}>
                  🎯 Map center
                </button>
                <button type="button" className="chip" onClick={locatePlaceArea} disabled={placeLocating}>
                  🔎 Find address
                </button>
              </div>
              <p className="field-hint" style={{ marginTop: 6, marginBottom: 0 }}>
                {placeCoords
                  ? `Pinned at ${placeCoords.lat.toFixed(5)}, ${placeCoords.lng.toFixed(5)}. Move the map first if you want the map center.`
                  : 'Set a pin using your location, the map center, or by finding the address.'}
              </p>
            </div>

            {placeMsg && <p className="field-hint" style={{ margin: '2px 0 0' }}>{placeMsg}</p>}
            {placeError && <p className="field-hint" style={{ color: 'var(--venue-red)', margin: '6px 0 0' }}>{placeError}</p>}

            <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
              <button type="button" className="btn btn-outline" onClick={() => setPlaceOpen(false)} style={{ flex: 1 }}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={placeBusy || placesLoading} style={{ flex: 1 }}>
                {placeBusy ? 'Saving…' : 'Add to map'}
              </button>
            </div>
          </form>
        </div>
      )}

      {jamOpen && (
        <div onClick={(e) => { if (e.target === e.currentTarget) setJamOpen(false) }} style={{ position: 'absolute', inset: 0, zIndex: 50, background: '#0009', display: 'grid', placeItems: 'center', padding: 18 }}>
          <form onSubmit={createJamInvite} style={{ width: '100%', maxWidth: 390, background: 'var(--bg-elevated)', color: 'var(--text)', border: '1px solid var(--line-strong)', borderRadius: 18, padding: 20, boxShadow: '0 20px 50px #0009' }}>
            <h2 style={{ margin: '0 0 6px' }}>Start a nearby jam</h2>
            <p className="field-hint" style={{ marginTop: 0 }}>Invite Band Members around {query.trim() || profile?.location || 'the map center'}.</p>
            <label className="field">Jam title<input value={jamTitle} onChange={(e) => setJamTitle(e.target.value)} maxLength={80} required /></label>
            <label className="field">Details<input value={jamNote} onChange={(e) => setJamNote(e.target.value)} maxLength={180} placeholder="What are you planning?" /></label>
            <label className="field">Notify people within<select value={jamRadius} onChange={(e) => setJamRadius(e.target.value)}><option value="5">5 km</option><option value="10">10 km</option><option value="25">25 km</option><option value="50">50 km</option></select></label>
            <div style={{ display: 'flex', gap: 8, marginTop: 16 }}>
              <button type="button" className="btn btn-outline" onClick={() => setJamOpen(false)} style={{ flex: 1 }}>Cancel</button>
              <button type="submit" className="btn btn-primary" disabled={jamBusy} style={{ flex: 1 }}>{jamBusy ? 'Posting…' : 'Notify nearby'}</button>
            </div>
          </form>
        </div>
      )}

      {empty && (
        <div style={{ position: 'absolute', inset: 0, zIndex: 25, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24, pointerEvents: 'none' }}>
          <div style={{ pointerEvents: 'auto', width: '100%', maxWidth: 340, background: 'var(--bg-elevated)', border: '1px solid var(--line-strong)', borderRadius: 20, padding: 24, textAlign: 'center', boxShadow: '0 20px 50px rgba(0,0,0,0.5)' }}>
            <div style={{ fontSize: 40 }}>🗺️</div>
            <h3 style={{ fontSize: 22, margin: '10px 0 6px' }}>Nothing on the map yet</h3>
            <p className="field-hint" style={{ marginBottom: 16 }}>
              {hasCoords
                ? 'No other musicians share their location yet. Be the reason they do — invite them!'
                : 'Pins appear once musicians share their location — starting with you.'}
            </p>
            {!hasCoords && (
              <button className="btn btn-primary btn-block" disabled={locating} onClick={handleShareLocation}>
                {locating ? 'Locating…' : '📍 Put me on the map'}
              </button>
            )}
            {locMsg && <p className="field-hint" style={{ marginTop: 10 }}>{locMsg}</p>}
          </div>
        </div>
      )}
    </div>
  )
}
