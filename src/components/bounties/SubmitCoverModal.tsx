import { useEffect, useRef, useState } from 'react'
import {
  Check,
  Clock3,
  Copy,
  ExternalLink,
  FileAudio,
  Loader2,
  ShieldCheck,
  Upload,
  X
} from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import {
  AUTO_APPROVE_HOURS,
  netPayout,
  peso,
  uploadBountyFile
} from '../../lib/bounties'

export default function SubmitCoverModal({ open, onClose, bounty, userId, onSubmitted }) {
  const [file, setFile] = useState(null)
  const [link, setLink] = useState('')
  const [notes, setNotes] = useState('')
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  const [done, setDone] = useState(null)
  const [copied, setCopied] = useState(false)
  const fileRef = useRef(null)

  useEffect(() => {
    if (!open) return
    setFile(null)
    setLink('')
    setNotes('')
    setBusy(false)
    setUploading(false)
    setError('')
    setDone(null)
    setCopied(false)
    if (fileRef.current) fileRef.current.value = ''
  }, [open])

  if (!open || !bounty) return null

  const split = netPayout(bounty.payoutPerCover)

  async function copyOriginal() {
    try {
      await navigator.clipboard.writeText(bounty.originalSongLink || '')
      setCopied(true)
      setTimeout(() => setCopied(false), 1800)
    } catch (e) {
      setCopied(false)
    }
  }

  async function submit(event) {
    event.preventDefault()
    if (busy || uploading) return
    setError('')

    if (!file && !link.trim()) {
      setError('Upload your cover file or paste a TikTok / Facebook Reel / YouTube link.')
      return
    }

    setBusy(true)
    let mediaUrl = link.trim()

    if (file) {
      setUploading(true)
      const uploaded = await uploadBountyFile(file, userId, 'covers')
      setUploading(false)
      if (uploaded.error) {
        setBusy(false)
        setError(uploaded.error)
        return
      }
      mediaUrl = uploaded.url
    }

    if (!mediaUrl) {
      setBusy(false)
      setError('We could not prepare your cover link. Try again.')
      return
    }

    const { data, error: rpcError } = await supabase.rpc('submit_cover_bounty', {
      p_bounty_id: bounty.id,
      p_cover_media_url: mediaUrl,
      p_social_post_url: link.trim() || null,
      p_notes: notes.trim() || null
    })
    setBusy(false)

    if (rpcError) {
      setError(rpcError.message)
      return
    }

    setDone({
      submissionId: data?.submission_id,
      autoApproveAt: data?.auto_approve_at,
      gross: Number(data?.gross_payout_php) || bounty.payoutPerCover,
      net: Number(data?.net_payout_php) || split.net
    })
    onSubmitted?.(data)
  }

  return (
    <div
      className="modal-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget && !busy) onClose?.()
      }}
    >
      <div className="modal-panel cb-modal" role="dialog" aria-modal="true">
        <div className="modal-panel__head">
          <div>
            <span className="eyebrow">Cover & Earn</span>
            <h3>{bounty.songTitle}</h3>
            <p className="field-hint" style={{ margin: '4px 0 0' }}>
              by {bounty.artistName} · {peso(bounty.payoutPerCover)} bounty ·{' '}
              you earn {peso(split.net)} net
            </p>
          </div>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => !busy && onClose?.()}
            aria-label="Close"
            style={{ padding: 6 }}
          >
            <X size={20} />
          </button>
        </div>

        {done ? (
          <div className="cb-success">
            <div className="cb-success__icon"><Check size={30} /></div>
            <h3>Cover submitted!</h3>
            <p>
              Your entry is pending sponsor review. If they don’t review it within{' '}
              {AUTO_APPROVE_HOURS} hours, it auto-approves and{' '}
              <strong>{peso(done.net)}</strong> net is added to your cover earnings
              after the {peso(split.fee)} Missing Sound fee.
            </p>
            <div className="cb-notice">
              <Clock3 size={15} />
              <span>Track the status under <strong>Earnings</strong> in This Cover.</span>
            </div>
            <button type="button" className="btn btn-primary cb-block" onClick={() => onClose?.()}>
              Done
            </button>
          </div>
        ) : (
          <form onSubmit={submit} className="cb-form">
            <div className="cb-rules">
              <div className="cb-rules__title"><ShieldCheck size={16} /> Bounty rules</div>
              <ul>
                <li>Record a cover of <strong>{bounty.songTitle}</strong> (30s minimum).</li>
                <li>One submission per creator. You cannot submit to your own bounty.</li>
                <li>Tag <strong>#MissingSound</strong> and link the original song in your post.</li>
                <li>
                  Approved covers pay <strong>{peso(split.gross)}</strong> bounty;
                  you take home <strong>{peso(split.net)}</strong> net after the 10%
                  Missing Sound fee. Pending entries auto-approve after{' '}
                  {AUTO_APPROVE_HOURS} hours.
                </li>
              </ul>
              {bounty.requirements && <p>{bounty.requirements}</p>}
            </div>

            <div className="cb-original-link">
              <div>
                <span className="eyebrow">Original song</span>
                <p>Use this link in your caption.</p>
              </div>
              <div className="cb-original-link__actions">
                <button type="button" className="btn btn-outline" onClick={copyOriginal}>
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  {copied ? 'Copied' : 'Copy'}
                </button>
                <a
                  className="btn btn-outline"
                  href={bounty.originalSongLink}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <ExternalLink size={15} /> Open
                </a>
              </div>
            </div>

            <div className="cb-drop">
              <FileAudio size={24} />
              <div>
                <strong>{file ? file.name : 'Upload your cover'}</strong>
                <p>
                  Audio or video · up to 50 MB · MP3, M4A, WAV, MP4, MOV
                </p>
              </div>
              <label className="btn btn-outline cb-file-btn">
                <Upload size={15} /> Choose file
                <input
                  ref={fileRef}
                  type="file"
                  accept="audio/*,video/*"
                  onChange={(e) => {
                    setFile(e.target.files?.[0] || null)
                    setError('')
                  }}
                  hidden
                />
              </label>
            </div>

            <div className="cb-or">or paste your post link</div>

            <label className="field">
              TikTok / Facebook Reel / YouTube cover link
              <input
                type="url"
                value={link}
                onChange={(e) => setLink(e.target.value)}
                placeholder="https://www.tiktok.com/@you/video/…"
              />
            </label>

            <label className="field">
              Notes for the sponsor <span className="cb-optional">optional</span>
              <textarea
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={2}
                maxLength={600}
                placeholder="Gear used, timestamp of your favorite part, etc."
              />
            </label>

            {error && <p className="form-error">{error}</p>}

            <div className="cb-modal__actions">
              <button type="button" className="btn btn-outline" onClick={() => onClose?.()} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy || uploading}>
                {busy || uploading
                  ? <><Loader2 size={15} className="cb-spin" /> {uploading ? 'Uploading…' : 'Submitting…'}</>
                  : <>Claim slot & submit</>}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
