import { useEffect, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import { Capacitor } from '@capacitor/core'
import { App as CapacitorApp } from '@capacitor/app'
import { pathFromAppUrl, rememberPendingRedirect } from '../lib/appLinks.js'

// Listens for missingsound://profile/<id> (and other in-app routes) both when
// the app is launched cold from a link and when it is already running.
// The destination is remembered so login/signup/onboarding can resume it.
export default function DeepLinkHandler() {
  const navigate = useNavigate()
  const navigateRef = useRef(navigate)
  navigateRef.current = navigate

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return undefined

    let disposed = false
    let removeListener = null

    const openUrl = (url) => {
      const path = pathFromAppUrl(url)
      if (!path || disposed) return
      rememberPendingRedirect(path)
      // replace so the deep link does not stack an extra history entry when
      // the app is cold-started from the link.
      navigateRef.current(path, { replace: true })
    }

    CapacitorApp.getLaunchUrl()
      .then((result) => {
        if (result && result.url) openUrl(result.url)
      })
      .catch(() => {})

    CapacitorApp.addListener('appUrlOpen', (event) => {
      if (event && event.url) openUrl(event.url)
    })
      .then((handle) => {
        if (disposed) {
          handle.remove()
        } else {
          removeListener = () => handle.remove()
        }
      })
      .catch(() => {})

    return () => {
      disposed = true
      if (removeListener) removeListener()
    }
  }, [])

  return null
}
