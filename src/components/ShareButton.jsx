import { useState } from 'react'
import { Share2, Check } from 'lucide-react'
import { safeShareUrl } from '../lib/appLinks'

// System share sheet on mobile, clipboard copy everywhere else.
export default function ShareButton({ title, text, url, style }) {
  const [copied, setCopied] = useState(false)

  async function handleShare() {
    const rawUrl = url || (typeof window !== 'undefined' ? window.location.href : '')
    const shareUrl = safeShareUrl(rawUrl)
    if (navigator.share) {
      try {
        await navigator.share({ title: title || 'Missing Sound', text: text || '', url: shareUrl })
        return
      } catch (e) { /* dismissed — fall through to copy */ }
    }
    try {
      await navigator.clipboard.writeText(shareUrl)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch (e) {
      window.prompt('Copy this link:', shareUrl)
    }
  }

  return (
    <button className="btn btn-outline" style={{ padding: '8px 12px', fontSize: 13, ...style }} onClick={handleShare}>
      {copied ? <Check size={14} /> : <Share2 size={14} />}
      {copied ? 'Copied' : 'Share'}
    </button>
  )
}
