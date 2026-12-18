// Canonical public links and native deep links.
//
// Inside the Capacitor Android shell, window.location.origin is
// "https://localhost" (or capacitor://localhost), which cannot be shared.
//
// Link precedence:
//   1. VITE_PUBLIC_APP_URL, if configured (a real web domain).
//   2. The current origin, when it is a real web domain (e.g. Vercel).
//   3. A native deep link (Android intent:// with a Play Store fallback).
//
// Deep links look like missingsound://profile/<id>, which routes to
// /profile/<id> inside the app. When a public origin exists (Vercel or
// VITE_PUBLIC_APP_URL) shared links use https://<origin>/profile/<id>;
// Android App Links open those in the installed app when the domain is
// verified via public/.well-known/assetlinks.json. Without a public origin,
// the intent:// form opens the app and falls back to the Play Store.

import { Capacitor } from '@capacitor/core'

export const APP_SCHEME = 'missingsound'
export const ANDROID_PACKAGE = 'com.rdosio.missingsound'
export const PLAY_STORE_URL =
  'https://play.google.com/store/apps/details?id=com.rdosio.missingsound'

const PENDING_REDIRECT_KEY = 'missingsound:pendingRedirect'

export function isLocalOnlyUrl(url) {
  if (!url) return true
  try {
    const parsed = new URL(url, PLAY_STORE_URL)
    if (parsed.protocol === 'capacitor:' || parsed.protocol === 'ionic:') return true
    return (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '0.0.0.0' ||
      parsed.hostname === '[::1]' ||
      parsed.hostname === '::1'
    )
  } catch (e) {
    return true
  }
}

function configuredBaseUrl() {
  try {
    const configured = import.meta.env && import.meta.env.VITE_PUBLIC_APP_URL
    if (configured) return String(configured).trim().replace(/\/+$/, '')
  } catch (e) {
    // import.meta.env is unavailable outside Vite; fall through.
  }
  return ''
}

// Real, shareable web base URL ('' when the app is running from localhost or
// from the Capacitor shell).
export function publicBaseUrl() {
  const configured = configuredBaseUrl()
  if (configured) return configured
  if (typeof window === 'undefined') return ''
  const origin = window.location.origin
  if (origin && !isLocalOnlyUrl(origin)) return origin.replace(/\/+$/, '')
  return ''
}

function isNativeAndroid() {
  try {
    return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android'
  } catch (e) {
    return false
  }
}

function isNativeApp() {
  try {
    return Capacitor.isNativePlatform()
  } catch (e) {
    return false
  }
}

// Build a link that opens a specific in-app route. On Android we use the
// Chrome intent syntax so a tap launches the app and, when it is not
// installed, sends the user to the Play Store listing.
export function nativeAppUrl(path = '') {
  const clean = `/${String(path || '').replace(/^\/+/, '')}`
  if (clean === '/') return PLAY_STORE_URL
  const deepPath = clean.slice(1)

  if (isNativeAndroid()) {
    const fallback = encodeURIComponent(PLAY_STORE_URL)
    return (
      `intent://${deepPath}#Intent;scheme=${APP_SCHEME};` +
      `package=${ANDROID_PACKAGE};S.browser_fallback_url=${fallback};end`
    )
  }

  if (isNativeApp()) return `${APP_SCHEME}://${deepPath}`
  return PLAY_STORE_URL
}

export function publicProfileUrl(id) {
  const cleanId = String(id || '').trim()
  if (!cleanId) return PLAY_STORE_URL

  const base = publicBaseUrl()
  if (base) return `${base}/profile/${encodeURIComponent(cleanId)}`

  return nativeAppUrl(`profile/${encodeURIComponent(cleanId)}`)
}

export function publicUrl(path = '') {
  const clean = path.startsWith('/') ? path : `/${path}`
  const base = publicBaseUrl()
  if (base) return `${base}${clean}`

  // Only routes registered by the Android intent filters can be opened
  // directly; everything else falls back to the store listing.
  if (/^\/(profile|gigs)\//.test(clean)) return nativeAppUrl(clean)
  return PLAY_STORE_URL
}

export function referralUrl(code) {
  const clean = String(code || '').trim()
  if (!clean) return PLAY_STORE_URL

  const base = publicBaseUrl()
  if (base) return `${base}/signup?ref=${encodeURIComponent(clean)}`

  // Play Store install-referrer format; keeps the referral code with the link.
  return `${PLAY_STORE_URL}&referrer=${encodeURIComponent(`ref=${clean}`)}`
}

// Convert a missingsound:// deep link into an in-app route.
// missingsound://profile/<id>        -> /profile/<id>
// missingsound://gigs/<id>?x=1      -> /gigs/<id>?x=1
export function pathFromAppUrl(url) {
  if (!url) return ''
  try {
    const parsed = new URL(String(url).trim())
    if (parsed.protocol !== `${APP_SCHEME}:`) return ''
    const host = parsed.hostname
    if (!host) return ''

    const tail = parsed.pathname.split('/').filter(Boolean)
    const segments = [host, ...tail].map((segment) => decodeURIComponent(segment))
    return `/${segments.join('/')}${parsed.search || ''}`
  } catch (e) {
    return ''
  }
}

function isInternalPath(path) {
  return typeof path === 'string' && path.startsWith('/') && !path.startsWith('//')
}

// Remember where a deep-linked user was trying to go so login/signup/
// onboarding can continue there afterwards. Scoped to the app session.
export function rememberPendingRedirect(path) {
  if (!isInternalPath(path) || typeof window === 'undefined') return
  try {
    window.sessionStorage.setItem(PENDING_REDIRECT_KEY, path)
  } catch (e) {
    // Storage can be unavailable (private mode); the deep link still works
    // for already-signed-in users.
  }
}

export function peekPendingRedirect() {
  if (typeof window === 'undefined') return ''
  try {
    const path = window.sessionStorage.getItem(PENDING_REDIRECT_KEY) || ''
    return isInternalPath(path) ? path : ''
  } catch (e) {
    return ''
  }
}

export function clearPendingRedirect() {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(PENDING_REDIRECT_KEY)
  } catch (e) {
    // Ignore.
  }
}

export function consumePendingRedirect() {
  const path = peekPendingRedirect()
  if (path) clearPendingRedirect()
  return path
}

// Use for anything that leaves the app: share sheets, clipboard, etc.
export function safeShareUrl(url) {
  return isLocalOnlyUrl(url) ? PLAY_STORE_URL : url
}
