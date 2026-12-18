// Turns the free-text profile "location" ("Santa Rosa City, Laguna",
// "Philippines, San Jose Del Monte, Bulacan", "Manila,ph") into a
// { city, region } pair so we can rank areas against each other.
const COUNTRIES = new Set([
  'philippines', 'ph', 'usa', 'us', 'united states', 'uk', 'united kingdom', 'canada', 'australia',
  'singapore', 'malaysia', 'indonesia', 'japan', 'india', 'thailand', 'vietnam', 'korea', 'south korea',
  'china', 'new zealand', 'germany', 'france', 'spain', 'italy', 'brazil', 'mexico'
])

const clean = (s) => s.replace(/\s+/g, ' ').trim()
const titleCase = (s) => s.toLowerCase().replace(/(^|[\s-])([a-zÀ-ɏ])/g, (_, a, b) => a + b.toUpperCase())
const keyOf = (s) => s.toLowerCase().replace(/\bcity\b/g, '').replace(/[^a-z0-9À-ɏ ]/g, '').replace(/\s+/g, ' ').trim()

export function parseLocation(raw) {
  if (!raw || /^not specified$/i.test(raw) || /^lat:/i.test(raw.trim())) return { city: null, region: null }
  const parts = raw.split(',').map(clean).filter(Boolean)
  const country = parts.find((p) => COUNTRIES.has(p.toLowerCase()))
  const rest = parts.filter((p) => !COUNTRIES.has(p.toLowerCase()))
  let city
  let region
  if (rest.length >= 2) {
    city = rest[0]
    region = rest[rest.length - 1]
  } else if (rest.length === 1) {
    city = rest[0]
    region = country && country.length > 2 ? country : rest[0]
  } else if (country) {
    city = region = country.length > 2 ? country : null
  }
  if (!city) return { city: null, region: null }
  return {
    city: { key: `${keyOf(city)}|${keyOf(region)}`, label: titleCase(city) },
    region: { key: keyOf(region), label: titleCase(region) }
  }
}

// Group users by "city" | "region" and rank groups by total points.
export function groupByArea(users, kind) {
  const map = new Map()
  for (const u of users) {
    const area = parseLocation(u.location)[kind]
    if (!area || !area.key) continue
    let g = map.get(area.key)
    if (!g) {
      g = { key: area.key, label: area.label, total: 0, members: [] }
      map.set(area.key, g)
    }
    g.total += u.recommend_points || 0
    g.members.push(u)
  }
  return [...map.values()]
    .map((g) => ({ ...g, members: g.members.sort((a, b) => (b.recommend_points || 0) - (a.recommend_points || 0)) }))
    .sort((a, b) => b.total - a.total || b.members.length - a.members.length)
}
