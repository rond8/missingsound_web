import { useEffect, useMemo, useState } from 'react'
import {
  BadgeCheck,
  CalendarClock,
  Check,
  Copy,
  ImagePlus,
  Loader2,
  ShieldCheck,
  Sparkles,
  Upload,
  X
} from 'lucide-react'
import { supabase } from '../../lib/supabaseClient'
import {
  MIN_BOUNTY_PAYOUT,
  PAYMENT_ACCOUNTS,
  computeBountyCost,
  peso,
  uploadBountyFile
} from '../../lib/bounties'

const DEFAULT_REQUIREMENTS =
  'Min 30s cover video/audio, tag #MissingSound and link original song'

function initialForm() {
  return {
    songTitle: '',
    artistName: '',
    coverArtUrl: '',
    referenceAudioUrl: '',
    originalSongLink: '',
    chordChart: '',
    requirements: DEFAULT_REQUIREMENTS,
    payoutPerCover: 50,
    maxSlots: 10,
    paymentMethod: 'Maya'
  }
}

export default function CreateBountyModal({ open, onClose, userId, onCreated }) {
  const [step, setStep] = useState('details')
  const [form, setForm] = useState(initialForm)
  const [created, setCreated] = useState(null)
  const [reference, setReference] = useState('')
  const [busy, setBusy] = useState(false)
  const [uploading, setUploading] = useState('')
  const [error, setError] = useState('')
  const [copied, setCopied] = useState('')

  useEffect(() => {
    if (!open) return
    setStep('details')
    setForm(initialForm())
    setCreated(null)
    setReference('')
    setBusy(false)
    setUploading('')
    setError('')
    setCopied('')
  }, [open])

  const cost = useMemo(
    () => computeBountyCost(form.payoutPerCover, form.maxSlots),
    [form.payoutPerCover, form.maxSlots]
  )

  if (!open) return null

  function setField(key, value) {
    setForm((old) => ({ ...old, [key]: value }))
  }

  async function handleUpload(event, field, kind) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    setUploading(kind)
    const res = await uploadBountyFile(file, userId, kind)
    setUploading('')
    if (res.error) {
      setError(res.error)
      return
    }
    setField(field, res.url)
  }

  async function copyAccount() {
    const account = PAYMENT_ACCOUNTS[created?.paymentMethod || form.paymentMethod]
    if (!account) return
    try {
      await navigator.clipboard.writeText(account.number)
      setCopied('number')
      setTimeout(() => setCopied(''), 1800)
    } catch (e) {
      setCopied('')
    }
  }

  async function submitDetails(event) {
    event.preventDefault()
    if (busy) return
    setError('')

    if (!form.songTitle.trim() || !form.artistName.trim()) {
      setError('Song title and artist name are required.')
      return
    }
    if (!form.referenceAudioUrl.trim()) {
      setError('Upload a reference track or paste a direct audio URL.')
      return
    }
    if (!form.originalSongLink.trim()) {
      setError('Add the link to your original song (Spotify, YouTube, TikTok…).')
      return
    }
    if (Number(form.payoutPerCover) < MIN_BOUNTY_PAYOUT) {
      setError(`Payout per cover must be at least ${peso(MIN_BOUNTY_PAYOUT)}.`)
      return
    }
    if (Number(form.maxSlots) < 1) {
      setError('You need at least one creator slot.')
      return
    }

    setBusy(true)
    const { data, error: rpcError } = await supabase.rpc('create_cover_bounty', {
      p_song_title: form.songTitle.trim(),
      p_artist_name: form.artistName.trim(),
      p_cover_art_url: form.coverArtUrl.trim() || null,
      p_reference_audio_url: form.referenceAudioUrl.trim(),
      p_original_song_link: form.originalSongLink.trim(),
      p_chord_chart: form.chordChart.trim() || null,
      p_requirements: form.requirements.trim() || DEFAULT_REQUIREMENTS,
      p_payout_per_cover_php: Number(form.payoutPerCover),
      p_max_slots: Math.floor(Number(form.maxSlots)),
      p_payment_method: form.paymentMethod
    })
    setBusy(false)

    if (rpcError) {
      setError(/function .* does not exist|schema cache/i.test(rpcError.message)
        ? 'The cover bounty functions are not installed yet. Run supabase/migrations/cover_bounties.sql in Supabase.'
        : rpcError.message)
      return
    }

    setCreated({
      id: data?.bounty_id,
      songTitle: form.songTitle.trim(),
      paymentMethod: form.paymentMethod,
      creatorPool: Number(data?.creator_pool_php) || cost.creatorPool,
      platformFee: Number(data?.platform_fee_php) || cost.platformFee,
      netPerCover: Number(data?.net_per_cover_php) || cost.netPerCover,
      total: Number(data?.total_escrow_php) || cost.total
    })
    setStep('payment')
  }

  async function submitPayment(event) {
    event.preventDefault()
    if (busy || !created?.id) return
    setError('')
    if (!reference.trim()) {
      setError('Paste the Maya reference number from your receipt.')
      return
    }
    setBusy(true)
    const { error: rpcError } = await supabase.rpc('submit_cover_bounty_payment', {
      p_bounty_id: created.id,
      p_payment_method: created.paymentMethod,
      p_payment_reference: reference.trim()
    })
    setBusy(false)
    if (rpcError) {
      setError(rpcError.message)
      return
    }
    onCreated?.({ ...created, reference: reference.trim() })
    onClose?.()
  }

  const account = PAYMENT_ACCOUNTS[created?.paymentMethod || form.paymentMethod]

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
            <span className="eyebrow">
              {step === 'details' ? 'New campaign' : 'Escrow payment'}
            </span>
            <h3>{step === 'details' ? 'Create a cover bounty' : 'Fund your bounty'}</h3>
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

        <div className="cb-steps" aria-hidden="true">
          <span className={step === 'details' ? 'is-active' : 'is-done'}>
            {step === 'payment' ? <Check size={13} /> : 1} Campaign
          </span>
          <span className={step === 'payment' ? 'is-active' : ''}>2 Payment</span>
        </div>

        {step === 'details' ? (
          <form onSubmit={submitDetails} className="cb-form">
            <div className="cb-two">
              <label className="field">
                Song title
                <input
                  value={form.songTitle}
                  onChange={(e) => setField('songTitle', e.target.value)}
                  maxLength={160}
                  required
                  placeholder="e.g. Ikaw Lang"
                />
              </label>
              <label className="field">
                Artist name
                <input
                  value={form.artistName}
                  onChange={(e) => setField('artistName', e.target.value)}
                  maxLength={160}
                  required
                  placeholder="Your stage name"
                />
              </label>
            </div>

            <label className="field">
              Original song link
              <input
                type="url"
                value={form.originalSongLink}
                onChange={(e) => setField('originalSongLink', e.target.value)}
                required
                placeholder="Spotify / YouTube / TikTok link"
              />
            </label>

            <label className="field">
              Reference audio <span className="cb-req">required</span>
              <input
                type="url"
                value={form.referenceAudioUrl}
                onChange={(e) => setField('referenceAudioUrl', e.target.value)}
                placeholder="Direct MP3/M4A URL — or upload below"
              />
              <span className="cb-upload-row">
                <label className="cb-file-btn">
                  {uploading === 'reference' ? <Loader2 size={15} className="cb-spin" /> : <Upload size={15} />}
                  {uploading === 'reference' ? 'Uploading…' : 'Upload audio'}
                  <input
                    type="file"
                    accept="audio/*"
                    onChange={(e) => handleUpload(e, 'referenceAudioUrl', 'reference')}
                    disabled={!!uploading}
                    hidden
                  />
                </label>
                {form.referenceAudioUrl && (
                  <span className="cb-upload-ok"><BadgeCheck size={14} /> Audio ready</span>
                )}
              </span>
            </label>

            <label className="field">
              Cover art URL <span className="cb-optional">optional</span>
              <input
                type="url"
                value={form.coverArtUrl}
                onChange={(e) => setField('coverArtUrl', e.target.value)}
                placeholder="Square artwork URL — or upload below"
              />
              <span className="cb-upload-row">
                <label className="cb-file-btn">
                  {uploading === 'coverArt' ? <Loader2 size={15} className="cb-spin" /> : <ImagePlus size={15} />}
                  {uploading === 'coverArt' ? 'Uploading…' : 'Upload artwork'}
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => handleUpload(e, 'coverArtUrl', 'cover-art')}
                    disabled={!!uploading}
                    hidden
                  />
                </label>
                {form.coverArtUrl && (
                  <img src={form.coverArtUrl} alt="" className="cb-art-thumb" />
                )}
              </span>
            </label>

            <label className="field">
              Chord chart <span className="cb-optional">optional</span>
              <textarea
                value={form.chordChart}
                onChange={(e) => setField('chordChart', e.target.value)}
                rows={4}
                maxLength={4000}
                placeholder={'Verse: C  G  Am  F\nChorus: F  C  G  Am'}
              />
            </label>

            <label className="field">
              Requirements for cover artists
              <textarea
                value={form.requirements}
                onChange={(e) => setField('requirements', e.target.value)}
                rows={2}
                maxLength={600}
              />
            </label>

            <div className="cb-two">
              <label className="field">
                Payout per approved cover (₱)
                <input
                  type="number"
                  min={MIN_BOUNTY_PAYOUT}
                  step="0.01"
                  value={form.payoutPerCover}
                  onChange={(e) => setField('payoutPerCover', e.target.value)}
                  required
                />
              </label>
              <label className="field">
                Creator slots
                <input
                  type="number"
                  min={1}
                  max={1000}
                  step="1"
                  value={form.maxSlots}
                  onChange={(e) => setField('maxSlots', e.target.value)}
                  required
                />
              </label>
            </div>

            <div className="cb-cost">
              <div className="cb-cost__row">
                <span>Creator pool ({form.maxSlots || 0} × {peso(form.payoutPerCover)})</span>
                <strong>{peso(cost.creatorPool)}</strong>
              </div>
              <div className="cb-cost__row">
                <span>Missing Sound fee (10%, from creators)</span>
                <strong className="cb-cost__deduct">−{peso(cost.platformFee)}</strong>
              </div>
              <div className="cb-cost__row">
                <span>Creator take-home pool</span>
                <strong>{peso(cost.netPool)}</strong>
              </div>
              <div className="cb-cost__row cb-cost__total">
                <span>Total you pay now</span>
                <strong>{peso(cost.total)}</strong>
              </div>
              <p className="field-hint" style={{ margin: '6px 0 0' }}>
                You pay the exact bounty pool — no extra surcharge. Each approved
                cover pays the creator <strong>{peso(cost.netPerCover)}</strong> net
                ({peso(form.payoutPerCover)} bounty − 10% fee).
              </p>
            </div>

            <div className="cb-payout-method" style={{ marginBottom: 4 }}>
              <span className="eyebrow">Payment method</span>
              <strong>Maya</strong>
              <em>GCash escrow is not available yet — pay via Maya for now.</em>
            </div>

            {error && <p className="form-error">{error}</p>}

            <div className="cb-modal__actions">
              <button type="button" className="btn btn-outline" onClick={() => onClose?.()} disabled={busy}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy || !!uploading}>
                {busy ? <><Loader2 size={15} className="cb-spin" /> Saving…</> : <>Continue to payment</>}
              </button>
            </div>
          </form>
        ) : (
          <form onSubmit={submitPayment} className="cb-form">
            <div className="cb-pay-banner">
              <ShieldCheck size={22} />
              <div>
                <strong>Escrow-protected</strong>
                <p>
                  Creators only get paid after you approve their cover (or 48 hours pass).
                  Your money is not released to anyone until then.
                </p>
              </div>
            </div>

            <div className="cb-cost">
              <div className="cb-cost__row">
                <span>Creator pool</span>
                <strong>{peso(created?.creatorPool || 0)}</strong>
              </div>
              <div className="cb-cost__row">
                <span>Missing Sound fee (10%, from creators)</span>
                <strong className="cb-cost__deduct">−{peso(created?.platformFee || 0)}</strong>
              </div>
              <div className="cb-cost__row">
                <span>Creator take-home pool</span>
                <strong>
                  {peso(Math.max(0, (created?.creatorPool || 0) - (created?.platformFee || 0)))}
                </strong>
              </div>
              <div className="cb-cost__row">
                <span>Creator take-home per cover</span>
                <strong>{peso(created?.netPerCover || 0)}</strong>
              </div>
              <div className="cb-cost__row cb-cost__total">
                <span>Send exactly</span>
                <strong>{peso(created?.total || 0)}</strong>
              </div>
            </div>

            <div className="cb-pay-account">
              <span className="eyebrow">{created?.paymentMethod || form.paymentMethod} details</span>
              <div className="cb-pay-account__row">
                <div>
                  <div className="cb-pay-account__name">{account?.name}</div>
                  <div className="cb-pay-account__number">{account?.number}</div>
                </div>
                <button type="button" className="btn btn-outline" onClick={copyAccount}>
                  {copied === 'number' ? <Check size={15} /> : <Copy size={15} />}
                  {copied === 'number' ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="field-hint">{account?.hint}</p>
            </div>

            <label className="field">
              Payment reference number
              <input
                value={reference}
                onChange={(e) => setReference(e.target.value)}
                required
                placeholder="e.g. 1234567890123"
              />
            </label>

            <div className="cb-notice">
              <CalendarClock size={15} />
              <span>
                An admin verifies your reference before the bounty goes live.
                You can also do this later from <strong>My Campaigns</strong>.
              </span>
            </div>

            {error && <p className="form-error">{error}</p>}

            <div className="cb-modal__actions">
              <button type="button" className="btn btn-outline" onClick={() => onClose?.()} disabled={busy}>
                I’ll pay later
              </button>
              <button type="submit" className="btn btn-primary" disabled={busy}>
                {busy
                  ? <><Loader2 size={15} className="cb-spin" /> Submitting…</>
                  : <><Sparkles size={15} /> I’ve sent the payment</>}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
