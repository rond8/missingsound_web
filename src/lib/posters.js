import { supabase } from './supabaseClient'

const COUNTER_KEY = 'ms_poster_counter'
const isMissingColumn = (e) => e && /placement|column|schema cache/i.test(e.message || '')

export async function fetchRankOne() {
  const { data } = await supabase
    .from('profiles')
    .select('id, name, avatar_url, swatch, recommend_points, instruments, location')
    .gt('recommend_points', 0)
    .order('recommend_points', { ascending: false })
    .limit(1)
    .maybeSingle()
  return data || null
}

// placement: 'open' (app-open poster) | 'home' (Home featured banner)
export async function fetchActivePosters(placement = 'open') {
  let q = supabase.from('app_posters').select('*').eq('active', true).eq('placement', placement)
    .order('sort_order', { ascending: true }).order('created_at', { ascending: false })
  let { data, error } = await q
  if (error && isMissingColumn(error)) {
    // migration v2 not applied yet: every old row is an app-open poster
    if (placement !== 'open') return []
    const r = await supabase.from('app_posters').select('*').eq('active', true)
      .order('sort_order', { ascending: true }).order('created_at', { ascending: false })
    data = r.data; error = r.error
  }
  return error ? [] : data || []
}

export async function fetchAllPosters(placement = 'open') {
  let { data, error } = await supabase.from('app_posters').select('*').eq('placement', placement)
    .order('sort_order', { ascending: true }).order('created_at', { ascending: false })
  if (error && isMissingColumn(error) && placement === 'open') {
    const r = await supabase.from('app_posters').select('*')
      .order('sort_order', { ascending: true }).order('created_at', { ascending: false })
    data = r.data; error = r.error
  }
  return { data: data || [], error }
}

// Every app open bumps a counter: even → Rank #1, odd → next admin poster.
// With no admin posters it is always Rank #1.
export function nextSlot(adminPosters) {
  let n = 0
  try {
    n = parseInt(localStorage.getItem(COUNTER_KEY) || '0', 10) || 0
    localStorage.setItem(COUNTER_KEY, String(n + 1))
  } catch {}
  if (!adminPosters.length) return { kind: 'rank1' }
  if (n % 2 === 0) return { kind: 'rank1' }
  return { kind: 'admin', poster: adminPosters[Math.floor(n / 2) % adminPosters.length] }
}

async function putImage(file, userId) {
  const ext = (file.name.split('.').pop() || 'jpg').toLowerCase()
  const path = `${userId}/poster_${Date.now()}.${ext}`
  const { error } = await supabase.storage.from('posters').upload(path, file, { contentType: file.type })
  if (error) {
    return { error: /bucket not found/i.test(error.message)
      ? 'The posters storage bucket is missing. Run supabase/migrations/app_posters.sql in Supabase.'
      : error.message }
  }
  return { url: supabase.storage.from('posters').getPublicUrl(path).data.publicUrl }
}

async function removeImage(url) {
  const marker = '/posters/'
  const i = (url || '').indexOf(marker)
  if (i >= 0) await supabase.storage.from('posters').remove([decodeURIComponent(url.slice(i + marker.length))])
}

export async function createPoster(file, { placement = 'open', title, subtitle, tag, link, userId }) {
  const up = await putImage(file, userId)
  if (up.error) return { error: up.error }
  const row = { image_url: up.url, title: title || null, link: link || null, created_by: userId, placement, subtitle: subtitle || null, tag: tag || null }
  let { error } = await supabase.from('app_posters').insert(row)
  if (error && isMissingColumn(error)) {
    return { error: 'Run the latest supabase/migrations/app_posters.sql (adds banner placement) first.' }
  }
  return error ? { error: error.message } : { success: true }
}

// Edit text fields, order and visibility; optionally replace the image.
export async function updatePoster(poster, fields, newFile, userId) {
  const patch = { ...fields, updated_at: new Date().toISOString() }
  if (newFile) {
    const up = await putImage(newFile, userId)
    if (up.error) return { error: up.error }
    patch.image_url = up.url
  }
  const { error } = await supabase.from('app_posters').update(patch).eq('id', poster.id)
  if (error) return { error: error.message }
  if (newFile) await removeImage(poster.image_url)
  return { success: true }
}

export const setPosterActive = (id, active) => supabase.from('app_posters').update({ active }).eq('id', id)

export async function movePoster(list, index, dir) {
  const j = index + dir
  if (j < 0 || j >= list.length) return
  const a = list[index], b = list[j]
  // normalise to contiguous order so swaps always stick
  await Promise.all(list.map((p, i) => {
    const order = i === index ? j : i === j ? index : i
    return supabase.from('app_posters').update({ sort_order: order }).eq('id', p.id)
  }))
  return [a, b]
}

export async function deletePoster(poster) {
  await removeImage(poster.image_url)
  return supabase.from('app_posters').delete().eq('id', poster.id)
}
