import { useCallback, useEffect, useState } from 'react'
import { ChevronLeft, Coins, Heart, Plus, Search, Trash2, Vote } from 'lucide-react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabaseClient'
import { useApp } from '../context/AppContext.jsx'
import SeasonProgress from '../components/SeasonProgress.jsx'

export default function FavoriteArtists() {
  const navigate = useNavigate()
  const { userId, profile, setProfileState } = useApp()
  const [artists, setArtists] = useState([])
  const [myVote, setMyVote] = useState(null)
  const [followedVotes, setFollowedVotes] = useState([])
  const [search, setSearch] = useState('')
  const [name, setName] = useState('')
  const [type, setType] = useState('Singer')
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const refresh = useCallback(async () => {
    const { data, error: loadError } = await supabase.rpc('favorite_artist_list')
    if (loadError) setError(loadError.message)
    else {
      setArtists(data?.artists || [])
      setMyVote(data?.myVote || null)
      setFollowedVotes(data?.followedVotes || [])
      setProfileState((prev) => prev ? { ...prev, coins: data?.coinBalance ?? prev.coins } : prev)
    }
    setLoading(false)
  }, [])

  useEffect(() => { refresh() }, [refresh])

  async function nominate(e) {
    e.preventDefault()
    const cleanName = name.trim()
    if (!cleanName || busy) return
    setBusy(true)
    setError('')
    const { error: insertError } = await supabase.from('favorite_artists').insert({ name: cleanName, artist_type: type, nominated_by: userId })
    if (insertError) setError(insertError.code === '23505' ? 'That artist is already on the list.' : insertError.message)
    else setName('')
    await refresh()
    setBusy(false)
  }

  async function vote(artistId) {
    if (busy) return
    setBusy(true)
    setError('')
    const { error: voteError } = await supabase.rpc('vote_favorite_artist', { p_artist_id: artistId })
    if (voteError) setError(voteError.message)
    await refresh()
    setBusy(false)
  }

  async function buyVote(artistId) {
    if (busy) return
    setBusy(true)
    setError('')
    const { data, error: buyError } = await supabase.rpc('buy_favorite_artist_votes', {
      p_artist_id: artistId,
      p_votes: 1
    })
    if (buyError) setError(buyError.message)
    else {
      setProfileState((prev) => prev ? { ...prev, coins: data?.coin_balance ?? Math.max(0, (prev.coins || 0) - 1) } : prev)
      await refresh()
    }
    setBusy(false)
  }

  async function removeArtist(artist) {
    const reason = window.prompt(`Why are you removing “${artist.name}”? The person who nominated it will be notified.`)
    if (reason === null) return
    if (!reason.trim()) {
      setError('Enter a reason so the nominator knows why it was removed.')
      return
    }
    if (busy) return
    setBusy(true)
    setError('')
    const { error: removeError } = await supabase.rpc('admin_remove_favorite_artist', {
      p_artist_id: artist.id,
      p_reason: reason.trim()
    })
    if (removeError) setError(removeError.message)
    else await refresh()
    setBusy(false)
  }

  const sections = ['Band', 'Singer', 'Musician']
  return (
    <div className="app-screen favorite-artists-screen">
      <div className="section-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: 4 }} aria-label="Go back"><ChevronLeft size={24} /></button>
          <div><span className="eyebrow">Community vote</span><h2>Favorite artists</h2></div>
        </div>
      </div>

      <div className="favorite-artist-search">
        <Search size={17} aria-hidden="true" />
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search bands, singers, musicians" aria-label="Search favorite artists" />
      </div>
      <p className="favorite-sort-label">Artist choices are sorted by most votes</p>

      <SeasonProgress compact />

      <section className="ticket-card favorite-follow-votes" style={{ marginBottom: 16 }}>
        <h3 style={{ margin: '0 0 8px', fontSize: 16 }}>People you follow voted today</h3>
        {followedVotes.length === 0
          ? <p className="field-hint" style={{ margin: 0 }}>No votes from people you follow today yet.</p>
          : followedVotes.map((item) => (
            <div className="favorite-follow-vote" key={`${item.user_id}:${item.artist_id}`}>
              <strong>{item.name}</strong><span>voted for</span><strong>{item.artist_name}</strong>
              {item.votes > 1 && <small>{item.votes} votes today</small>}
            </div>
          ))}
      </section>

      <div className="ticket-card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 6 }}><Heart size={19} color="var(--amber)" /><strong>Who’s your all-time favorite?</strong></div>
        <p className="field-hint" style={{ margin: 0 }}>Vote once each day for one band, singer, or musician. Spend coins for extra votes.</p>
        <p className="favorite-coin-balance"><Coins size={15} /> {profile?.coins || 0} coins</p>
        <form onSubmit={nominate} style={{ display: 'flex', gap: 8, marginTop: 14, flexWrap: 'wrap' }}>
          <select aria-label="Artist type" value={type} onChange={(e) => setType(e.target.value)} style={{ width: 112, margin: 0 }}>
            {sections.map((item) => <option key={item}>{item}</option>)}
          </select>
          <input aria-label="Artist name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Add a band or artist" maxLength={100} style={{ flex: '1 1 150px', margin: 0 }} />
          <button className="btn favorite-artists-add" disabled={busy || !name.trim()} type="submit"><Plus size={16} /> Add</button>
        </form>
        {error && <p role="alert" style={{ color: 'var(--venue-red)', fontSize: 12, marginBottom: 0 }}>{error}</p>}
      </div>

      {loading ? <p className="field-hint">Loading artists…</p> : sections.map((section) => {
        const rows = artists.filter((artist) => artist.artist_type === section && artist.name.toLowerCase().includes(search.trim().toLowerCase()))
        return <section key={section} className="ticket-card" style={{ marginBottom: 12 }}>
          <h3 style={{ margin: '0 0 10px', fontSize: 16 }}>{section === 'Band' ? 'Bands' : `${section}s`}</h3>
          {rows.length === 0 ? <p className="field-hint">{search.trim() ? 'No matching artists.' : 'No nominations yet.'}</p> : rows.map((artist) => {
            const selected = myVote === artist.id
            return <div key={artist.id} className="favorite-artists-row" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '9px 0', borderTop: '1px solid var(--line)' }}>
              <div style={{ flex: 1, minWidth: 0, fontWeight: 700 }}>{artist.name}</div>
              <span className="field-hint" style={{ whiteSpace: 'nowrap' }}>{artist.votes} {artist.votes === 1 ? 'vote' : 'votes'}</span>
              <button className={`btn favorite-artists-vote${selected ? ' is-selected' : ''}`} style={{ padding: '7px 10px', fontSize: 12 }} onClick={() => vote(artist.id)} disabled={busy}>
                <Vote size={14} /> {selected ? 'Voted' : 'Vote'}
              </button>
              <button className="btn favorite-artists-coin-vote" style={{ padding: '7px 10px', fontSize: 12 }} onClick={() => buyVote(artist.id)} disabled={busy || (profile?.coins || 0) < 1} title="Spend 1 coin for one extra vote">
                <Coins size={14} /> 1 coin
              </button>
              {profile?.role === 'admin' && <button className="btn favorite-artists-remove" style={{ padding: '7px 9px', fontSize: 12 }} onClick={() => removeArtist(artist)} disabled={busy} aria-label={`Remove ${artist.name}`} title="Remove choice and notify its nominator">
                <Trash2 size={14} />
              </button>}
            </div>
          })}
        </section>
      })}
    </div>
  )
}
