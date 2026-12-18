import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ChevronLeft, Sparkles, Gift, Clock, Layers, PlayCircle, Coins, X } from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import { prepareRewarded, showRewarded } from '../lib/adMob'
import { publicProfileUrl } from '../lib/appLinks'
import {
  fetchArtists, loadState, saveState, startDraw, completeDraw, grantBonus,
  canFreeDraw, drawsAvailable, bonusEarnedToday, msUntilMidnight, formatCountdown,
  BONUS_CAP_PER_DAY, RARITIES, RARITY_LIST
} from '../lib/photocards'
import ArtistScratchDraw from '../components/photocard/ArtistScratchDraw'
import PhotoCard from '../components/photocard/PhotoCard'
import CardInspectModal from '../components/photocard/CardInspectModal'
import Mascot from '../components/Mascot.jsx'

export default function PhotoCards() {
  const navigate = useNavigate()
  const { profile, givePointsToMatch } = useApp()
  const uid = profile?.id

  const [artists, setArtists] = useState([])
  const [state, setState] = useState(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState('draw')
  const [left, setLeft] = useState(msUntilMidnight())
  const [active, setActive] = useState(null) // { artistId, rarity } currently on the scratch stage
  const [justRevealed, setJustRevealed] = useState(false)
  const [inspect, setInspect] = useState(null)
  const [bonusOpen, setBonusOpen] = useState(false)
  const [note, setNote] = useState('')

  useEffect(() => {
    if (!uid) return
    let alive = true
    ;(async () => {
      const [list, loaded] = await Promise.all([fetchArtists(), loadState(uid)])
      if (!alive) return
      setArtists(list)
      setState(loaded.state)
      if (loaded.state.pending) setActive(loaded.state.pending)
      setLoading(false)
    })()
    return () => { alive = false }
  }, [uid])

  // live countdown to the next free draw
  useEffect(() => {
    const id = setInterval(() => setLeft(msUntilMidnight()), 1000)
    return () => clearInterval(id)
  }, [])
  useEffect(() => {
    if (state && left > 86399000) setState((s) => ({ ...s })) // day rolled over → refresh availability
  }, [left, state])

  const byId = useMemo(() => Object.fromEntries(artists.map((a) => [a.id, a])), [artists])
  const activeArtist = active ? byId[active.artistId] : null
  const collectedCount = state ? Object.keys(state.collection).filter((id) => byId[id]).length : 0

  const persist = useCallback((next, changedId) => {
    setState(next)
    saveState(uid, next, changedId)
  }, [uid])

  function draw() {
    if (!state) return
    setJustRevealed(false)
    setNote('')
    const next = startDraw(state, artists, uid)
    if (next === state) return setNote(artists.length ? 'No draws left right now.' : 'No artists to draw yet.')
    persist(next)
    setActive(next.pending)
  }

  const onRevealed = useCallback(() => {
    setJustRevealed(true)
    setState((s) => {
      const { state: next, artistId } = completeDraw(s)
      saveState(uid, next, artistId)
      return next
    })
  }, [uid])

  async function bonusFromAd() {
    setNote('')
    try {
      await prepareRewarded()
      const reward = await showRewarded()
      if (!reward) return setNote('Rewarded ads are only available in the Missing Sound Android app.')
      const next = grantBonus(state)
      if (!next) return setNote(`Bonus limit reached (${BONUS_CAP_PER_DAY}/day).`)
      persist(next)
      setBonusOpen(false)
      setNote('+1 Bonus Draw added!')
    } catch {
      setNote('Ad skipped or unavailable.')
    }
  }

  async function bonusFromRecommend(artist) {
    setNote('')
    if ((profile?.coins || 0) < 1) return setNote('You need 1 coin to recommend. Watch an ad for free coins!')
    const res = await givePointsToMatch(artist.id, 1)
    if (res?.error) return setNote(res.error)
    const next = grantBonus(state)
    if (!next) return setNote(`Bonus limit reached (${BONUS_CAP_PER_DAY}/day).`)
    persist(next)
    setArtists((list) => list.map((a) => (a.id === artist.id ? { ...a, points: a.points + 2 } : a)))
    setBonusOpen(false)
    setNote(`You recommended ${artist.name} (+2 pts) and earned a Bonus Draw!`)
  }

  async function share(artist, rarity) {
    const url = publicProfileUrl(artist.id)
    const text = `I pulled a ${RARITIES[rarity].label} ${artist.name} card on Missing Sound! 🎴`
    try {
      if (navigator.share) await navigator.share({ title: `${artist.name} · Missing Sound`, text, url })
      else {
        await navigator.clipboard.writeText(`${text} ${url}`)
        setNote('Card link copied!')
      }
    } catch {}
  }

  const suggestions = useMemo(() => {
    const pool = artists.filter((a) => a.id !== uid)
    return [...pool].sort(() => Math.random() - 0.5).slice(0, 4)
  }, [artists, uid, bonusOpen])

  if (loading || !state) {
    return <div className="app-screen pcx"><div className="empty-state"><div className="spinner" style={{ width: 40, height: 40 }} /></div></div>
  }

  const free = canFreeDraw(state)
  const avail = drawsAvailable(state)
  const earned = bonusEarnedToday(state)

  return (
    <div className="app-screen pcx">
      <div className="section-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: 4 }} aria-label="Back"><ChevronLeft size={24} /></button>
          <div>
            <span className="eyebrow">Collect the scene</span>
            <h2>Artist Cards</h2>
          </div>
        </div>
      </div>

      <div className="lb-tabs" style={{ gridTemplateColumns: '1fr 1fr' }} role="tablist">
        <button role="tab" aria-selected={tab === 'draw'} className={`lb-tab${tab === 'draw' ? ' active' : ''}`} onClick={() => setTab('draw')}><Sparkles size={15} /> Scratch Draw</button>
        <button role="tab" aria-selected={tab === 'binder'} className={`lb-tab${tab === 'binder' ? ' active' : ''}`} onClick={() => setTab('binder')}><Layers size={15} /> My Binder · {collectedCount}/{artists.length}</button>
      </div>

      {tab === 'draw' && (
        <>
          <div className="pcx-status">
            <div>
              <strong>{free ? 'Free draw ready' : avail > 0 ? `${avail} bonus draw${avail === 1 ? '' : 's'}` : 'Come back tomorrow'}</strong>
              <span>{free ? 'One free scratch card every day' : (<><Clock size={12} /> Next free draw in <b>{formatCountdown(left)}</b></>)}</span>
            </div>
            <span className="pcx-status__bonus"><Gift size={14} /> {state.bonus}</span>
          </div>

          {activeArtist ? (
            <>
              <ArtistScratchDraw key={activeArtist.id + active.rarity} artist={activeArtist} rarity={active.rarity} onRevealed={onRevealed} />
              {justRevealed && (
                <div className="pcx-cheer"><Mascot pose="celebrate" size={110} /><span>Nice pull! Card added to your binder.</span></div>
              )}
              {justRevealed && (
                <div className="pcx-after">
                  <button className="btn btn-outline" onClick={() => setInspect({ artist: activeArtist, rarity: active.rarity, copies: state.collection[activeArtist.id]?.copies || 1 })}>Inspect</button>
                  <button className="btn btn-primary" onClick={() => { setActive(null); setJustRevealed(false) }}>
                    {drawsAvailable(state) > 0 ? 'Draw another' : 'Done'}
                  </button>
                </div>
              )}
            </>
          ) : (
            <div className="pcx-idle">
              <div className="pcx-pack"><Sparkles size={34} /><span>{artists.length} artists to collect</span></div>
              {avail < 1 && <div className="pcx-cheer"><Mascot pose="idle" size={96} /><span>All out of draws — Mango says come back tomorrow!</span></div>}
              <button className="btn btn-primary btn-block" disabled={avail < 1 || !artists.length} onClick={draw}>
                {avail > 0 ? (free ? 'Draw today’s free card' : 'Use a bonus draw') : `Next free draw in ${formatCountdown(left)}`}
              </button>
            </div>
          )}

          <button className="btn btn-outline btn-block" style={{ marginTop: 12 }} onClick={() => setBonusOpen(true)} disabled={earned >= BONUS_CAP_PER_DAY}>
            <Gift size={16} /> +1 Bonus Draw {earned >= BONUS_CAP_PER_DAY ? '(daily limit reached)' : `(${BONUS_CAP_PER_DAY - earned} left today)`}
          </button>
          {note && <p className="field-hint" style={{ marginTop: 10, textAlign: 'center' }} role="status">{note}</p>}

          <div className="pcx-odds">
            {RARITY_LIST.map((r) => (
              <span key={r.id} style={{ ['--c']: r.color }}><i />{r.short || r.label} {r.weight}%</span>
            ))}
          </div>
        </>
      )}

      {tab === 'binder' && (
        <>
          <div className="lb-bar" style={{ marginBottom: 14 }}><i style={{ width: `${artists.length ? (collectedCount / artists.length) * 100 : 0}%` }} /></div>
          {artists.length === 0 ? (
            <div className="empty-state"><h3>No artists yet</h3><p>Artists will appear here as people join Missing Sound.</p></div>
          ) : (
            <div className="pcx-binder">
              {artists.map((a) => {
                const c = state.collection[a.id]
                return c ? (
                  <button key={a.id} className="pcx-slot" onClick={() => setInspect({ artist: a, rarity: c.rarity, copies: c.copies })} aria-label={`Inspect ${a.name}`}>
                    <PhotoCard artist={a} rarity={c.rarity} copies={c.copies} />
                  </button>
                ) : (
                  <div key={a.id} className="pcx-slot pcx-slot--empty" aria-label="Not collected yet">
                    <span className="pcx-slot__no">#{String(a.number).padStart(3, '0')}</span>
                    <span className="pcx-slot__q">???</span>
                  </div>
                )
              })}
            </div>
          )}
        </>
      )}

      {bonusOpen && (
        <div className="pcx-sheet" onClick={() => setBonusOpen(false)}>
          <div className="pcx-sheet__panel" onClick={(e) => e.stopPropagation()}>
            <div className="pcx-sheet__head">
              <h3>Earn a bonus draw</h3>
              <button className="btn-ghost" onClick={() => setBonusOpen(false)} aria-label="Close"><X size={20} /></button>
            </div>
            <button className="btn btn-primary btn-block" onClick={bonusFromAd}><PlayCircle size={18} /> Watch an ad</button>
            <p className="field-hint" style={{ margin: '14px 0 8px' }}>…or recommend an artist (1 coin → +2 points for them). You have {profile?.coins || 0} coins.</p>
            <div className="pcx-suggest">
              {suggestions.map((a) => (
                <button key={a.id} className="pcx-suggest__row" onClick={() => bonusFromRecommend(a)}>
                  <span className="pcx-suggest__av" style={{ background: a.swatch }}>{a.avatarUrl ? <img src={a.avatarUrl} alt="" /> : a.name?.[0]}</span>
                  <span className="pcx-suggest__name">{a.name}<small>{a.genre} · {a.points} pts</small></span>
                  <span className="pcx-suggest__cta"><Coins size={13} /> 1</span>
                </button>
              ))}
              {!suggestions.length && <p className="field-hint">No other artists yet.</p>}
            </div>
            {note && <p className="field-hint" style={{ marginTop: 10 }} role="status">{note}</p>}
          </div>
        </div>
      )}

      {inspect && (
        <CardInspectModal
          artist={inspect.artist}
          rarity={inspect.rarity}
          copies={inspect.copies}
          onClose={() => setInspect(null)}
          onViewProfile={() => navigate(`/profile/${inspect.artist.id}`)}
          onShare={() => share(inspect.artist, inspect.rarity)}
        />
      )}
      <div style={{ height: 90 }} />
    </div>
  )
}
