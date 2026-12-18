import { useState } from 'react'
import { INSTRUMENTS, GENRES } from '../data/options.js'

function toggle(list, value) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value]
}

export default function GigForm({ initial, onSubmit, submitLabel, pendingLabel }) {
  const [title, setTitle] = useState(initial?.title || '')
  const [instrumentNeeded, setInstrumentNeeded] = useState(initial?.instrumentNeeded || INSTRUMENTS[0])
  const [genres, setGenres] = useState(initial?.genres || [])
  const [location, setLocation] = useState(initial?.location || '')
  const [commitment, setCommitment] = useState(initial?.commitment || '')
  const [description, setDescription] = useState(initial?.description || '')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  const canSubmit = title.trim() && location.trim() && genres.length > 0 && description.trim()

  async function handleSubmit(e) {
    e.preventDefault()
    if (!canSubmit) return
    setPending(true)
    setError('')
    const { error: err } = await onSubmit({
      title: title.trim(),
      instrumentNeeded,
      genres,
      location: location.trim(),
      commitment: commitment.trim() || 'Flexible',
      description: description.trim()
    })
    setPending(false)
    if (err) setError(err.message || 'Something went wrong. Please try again.')
  }

  return (
    <form onSubmit={handleSubmit}>
      <div className="field">
        <label htmlFor="title">Title</label>
        <input
          id="title"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Drummer needed for touring punk 3-piece"
        />
      </div>

      <div className="field">
        <label htmlFor="instrument">Instrument needed</label>
        <select id="instrument" value={instrumentNeeded} onChange={(e) => setInstrumentNeeded(e.target.value)}>
          {INSTRUMENTS.map((i) => (
            <option key={i} value={i}>
              {i}
            </option>
          ))}
        </select>
      </div>

      <div className="field">
        <label>Genres</label>
        <div className="chip-select">
          {GENRES.map((g) => (
            <button
              type="button"
              key={g}
              className={`chip${genres.includes(g) ? ' selected' : ''}`}
              onClick={() => setGenres((prev) => toggle(prev, g))}
            >
              {g}
            </button>
          ))}
        </div>
      </div>

      <div className="field">
        <label htmlFor="location">Location</label>
        <input id="location" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Austin, TX" />
      </div>

      <div className="field">
        <label htmlFor="commitment">Commitment</label>
        <input
          id="commitment"
          value={commitment}
          onChange={(e) => setCommitment(e.target.value)}
          placeholder="Weekly practice, 2 shows/month"
        />
      </div>

      <div className="field">
        <label htmlFor="description">Description</label>
        <textarea
          id="description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          placeholder="What the band's about, what you need, and what to expect."
        />
      </div>

      <button type="submit" className="btn btn-primary btn-block" disabled={!canSubmit || pending}>
        {pending ? pendingLabel : submitLabel}
      </button>

      {error && (
        <p className="field-hint" style={{ color: 'var(--venue-red)', marginTop: 10 }}>
          {error}
        </p>
      )}
    </form>
  )
}
