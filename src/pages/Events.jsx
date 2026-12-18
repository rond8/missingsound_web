import { useMemo, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import {
  Award,
  CalendarDays,
  Check,
  ChevronLeft,
  Clock,
  ExternalLink,
  MapPin,
  Pencil,
  Plus,
  Send,
  Sparkles,
  Ticket,
  Trash2,
  Users,
  X
} from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import EmptyState from '../components/EmptyState.jsx'
import AvatarCircle from '../components/AvatarCircle.jsx'

const NOMINEE_TYPES = ['Band', 'Solo Artist', 'Producer', 'Songwriter', 'Musician', 'Other']
const STATUS_LABEL = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' }

function pad(n) {
  return String(n).padStart(2, '0')
}

function toInputValue(iso) {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function formatDateTime(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
}

function formatTime(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}

function formatDeadline(iso) {
  if (!iso) return ''
  return new Date(iso).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit'
  })
}

function monthShort(iso) {
  return new Date(iso).toLocaleDateString(undefined, { month: 'short' })
}

function dayNumber(iso) {
  return new Date(iso).toLocaleDateString(undefined, { day: 'numeric' })
}

function weekdayShort(iso) {
  return new Date(iso).toLocaleDateString(undefined, { weekday: 'short' })
}

function timeLeft(iso) {
  const diff = new Date(iso).getTime() - Date.now()
  if (diff <= 0) return 'Deadline passed'
  const days = Math.floor(diff / 86400000)
  const hours = Math.floor((diff % 86400000) / 3600000)
  const minutes = Math.floor((diff % 3600000) / 60000)
  if (days > 0) return `${days}d ${hours}h left`
  if (hours > 0) return `${hours}h ${minutes}m left`
  return `${minutes}m left`
}

function isCategoryOpen(category) {
  return category.isOpen && new Date(category.deadline).getTime() > Date.now()
}

export default function Events() {
  const location = useLocation()
  const navigate = useNavigate()
  const tab = location.pathname === '/awards' ? 'awards' : 'events'

  function switchTab(next) {
    navigate(next === 'awards' ? '/awards' : '/events')
  }

  return (
    <div className="app-screen events-screen">
      <div className="section-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: 4 }} aria-label="Go back">
            <ChevronLeft size={24} />
          </button>
          <div>
            <span className="eyebrow">On the scene</span>
            <h2>Events &amp; awards</h2>
          </div>
        </div>
      </div>

      <div className="events-tabs">
        <button
          type="button"
          className={`chip${tab === 'events' ? ' selected' : ''}`}
          onClick={() => switchTab('events')}
        >
          <CalendarDays size={14} /> Events
        </button>
        <button
          type="button"
          className={`chip${tab === 'awards' ? ' selected' : ''}`}
          onClick={() => switchTab('awards')}
        >
          <Award size={14} /> Nomination awards
        </button>
      </div>

      {tab === 'events' ? <EventsTab /> : <AwardsTab />}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

function EventsTab() {
  const { events, eventsLoading, profile, createEvent, updateEvent, deleteEvent } = useApp()
  const isAdmin = profile?.role === 'admin'
  const [modal, setModal] = useState(null) // null | { event?: object }

  const { upcoming, past } = useMemo(() => {
    const visible = events.filter((event) => isAdmin || event.isPublished)
    const now = Date.now()
    return {
      upcoming: visible
        .filter((event) => new Date(event.endDate || event.eventDate).getTime() >= now)
        .sort((a, b) => new Date(a.eventDate) - new Date(b.eventDate)),
      past: visible
        .filter((event) => new Date(event.endDate || event.eventDate).getTime() < now)
        .sort((a, b) => new Date(b.eventDate) - new Date(a.eventDate))
    }
  }, [events, isAdmin])

  async function handleDelete(event) {
    if (!window.confirm(`Delete “${event.title}”? This cannot be undone.`)) return
    const res = await deleteEvent(event.id)
    if (res.error) alert(res.error)
  }

  async function handleSave(fields) {
    if (modal?.event) return updateEvent(modal.event.id, fields)
    return createEvent(fields)
  }

  return (
    <>
      <div className="events-toolbar">
        <p className="field-hint" style={{ margin: 0 }}>
          Shows, jams, and meetups from the Missing Sound team.
        </p>
        {isAdmin && (
          <button className="btn btn-primary" onClick={() => setModal({})}>
            <Plus size={16} /> Add event
          </button>
        )}
      </div>

      {eventsLoading && (
        <div className="empty-state">
          <div className="spinner" style={{ width: 40, height: 40 }} />
        </div>
      )}

      {!eventsLoading && upcoming.length === 0 && past.length === 0 && (
        <EmptyState
          icon={<CalendarDays size={32} color="var(--amber)" />}
          title="No events yet"
          subtitle={isAdmin ? 'Add the first show or meetup with the button above.' : 'Check back soon — the team is cooking something up.'}
        />
      )}

      {!eventsLoading && upcoming.length > 0 && (
        <section>
          <h3 className="events-section-heading">
            <Sparkles size={16} color="var(--amber)" /> Upcoming
          </h3>
          {upcoming.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              isAdmin={isAdmin}
              onEdit={() => setModal({ event })}
              onDelete={() => handleDelete(event)}
            />
          ))}
        </section>
      )}

      {!eventsLoading && past.length > 0 && (
        <section>
          <h3 className="events-section-heading">
            <Clock size={16} color="var(--amber)" /> Past events
          </h3>
          {past.map((event) => (
            <EventCard
              key={event.id}
              event={event}
              isAdmin={isAdmin}
              past
              onEdit={() => setModal({ event })}
              onDelete={() => handleDelete(event)}
            />
          ))}
        </section>
      )}

      {modal && (
        <EventModal
          initial={modal.event}
          onClose={() => setModal(null)}
          onSave={handleSave}
        />
      )}
    </>
  )
}

function EventCard({ event, isAdmin, past, onEdit, onDelete }) {
  return (
    <article className={`event-card${past ? ' event-card--past' : ''}`}>
      {event.imageUrl && (
        <img
          className="event-card__image"
          src={event.imageUrl}
          alt=""
          loading="lazy"
          onError={(e) => {
            e.currentTarget.style.display = 'none'
          }}
        />
      )}
      <div className="event-card__body">
        <div className="event-card__date">
          <span className="event-card__month">{monthShort(event.eventDate)}</span>
          <span className="event-card__day">{dayNumber(event.eventDate)}</span>
          <span className="event-card__weekday">{weekdayShort(event.eventDate)}</span>
        </div>
        <div className="event-card__content">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <h3 className="event-card__title">{event.title}</h3>
            {isAdmin && !event.isPublished && <span className="award-badge closed">Draft</span>}
          </div>

          <div className="event-card__meta">
            <span>
              <Clock size={13} />
              {formatDateTime(event.eventDate)}
              {event.endDate ? ` – ${formatTime(event.endDate)}` : ''}
            </span>
            {(event.venue || event.location) && (
              <span>
                <MapPin size={13} />
                {[event.venue, event.location].filter(Boolean).join(' · ')}
              </span>
            )}
          </div>

          {event.description && <p className="event-card__desc">{event.description}</p>}

          <div className="event-card__actions">
            {event.ticketUrl && (
              <a
                className="btn btn-primary"
                style={{ padding: '8px 14px', fontSize: 13 }}
                href={event.ticketUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Ticket size={15} /> Get tickets
              </a>
            )}
            {isAdmin && (
              <>
                <button className="btn btn-outline" style={{ padding: '8px 12px', fontSize: 13 }} onClick={onEdit}>
                  <Pencil size={14} /> Edit
                </button>
                <button className="btn btn-danger-outline" style={{ padding: '8px 12px', fontSize: 13 }} onClick={onDelete}>
                  <Trash2 size={14} /> Delete
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </article>
  )
}

function EventModal({ initial, onClose, onSave }) {
  const [form, setForm] = useState({
    title: initial?.title || '',
    description: initial?.description || '',
    eventDate: toInputValue(initial?.eventDate),
    endDate: toInputValue(initial?.endDate),
    venue: initial?.venue || '',
    location: initial?.location || '',
    imageUrl: initial?.imageUrl || '',
    ticketUrl: initial?.ticketUrl || '',
    isPublished: initial?.isPublished !== false
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  function set(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    const res = await onSave(form)
    setSaving(false)
    if (res?.error) {
      setError(res.error)
      return
    }
    onClose()
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-panel__head">
          <h3>{initial ? 'Edit event' : 'Add event'}</h3>
          <button className="btn-ghost" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label>Event title *</label>
            <input
              value={form.title}
              onChange={(e) => set('title', e.target.value)}
              placeholder="Friday Night Sessions"
              maxLength={160}
              required
            />
          </div>

          <div className="field">
            <label>Starts *</label>
            <input
              type="datetime-local"
              value={form.eventDate}
              onChange={(e) => set('eventDate', e.target.value)}
              required
            />
          </div>

          <div className="field">
            <label>Ends (optional)</label>
            <input
              type="datetime-local"
              value={form.endDate}
              min={form.eventDate || undefined}
              onChange={(e) => set('endDate', e.target.value)}
            />
          </div>

          <div className="field">
            <label>Venue</label>
            <input
              value={form.venue}
              onChange={(e) => set('venue', e.target.value)}
              placeholder="Bar 1986"
            />
          </div>

          <div className="field">
            <label>Location</label>
            <input
              value={form.location}
              onChange={(e) => set('location', e.target.value)}
              placeholder="Cebu City"
            />
          </div>

          <div className="field">
            <label>Description</label>
            <textarea
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
              rows={3}
              placeholder="Lineup, schedule, what to expect…"
            />
          </div>

          <div className="field">
            <label>Cover image URL</label>
            <input
              value={form.imageUrl}
              onChange={(e) => set('imageUrl', e.target.value)}
              placeholder="https://…"
            />
          </div>

          <div className="field">
            <label>Ticket URL</label>
            <input
              value={form.ticketUrl}
              onChange={(e) => set('ticketUrl', e.target.value)}
              placeholder="https://…"
            />
          </div>

          <label className="check-row">
            <input
              type="checkbox"
              checked={form.isPublished}
              onChange={(e) => set('isPublished', e.target.checked)}
            />
            Publish immediately
          </label>

          {error && <p className="form-error">{error}</p>}

          <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
            {saving ? 'Saving…' : initial ? 'Save changes' : 'Add event'}
          </button>
        </form>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Nomination awards                                                   */
/* ------------------------------------------------------------------ */

function AwardsTab() {
  const {
    awardCategories,
    awardsLoading,
    profile,
    userId,
    createAwardCategory,
    updateAwardCategory,
    deleteAwardCategory,
    submitAwardNomination,
    setAwardNominationStatus,
    deleteAwardNomination
  } = useApp()
  const isAdmin = profile?.role === 'admin'
  const [categoryModal, setCategoryModal] = useState(null) // null | { category?: object }
  const [nominationCategory, setNominationCategory] = useState(null)

  const { openCategories, closedCategories } = useMemo(
    () => ({
      openCategories: awardCategories.filter((category) => isCategoryOpen(category)),
      closedCategories: awardCategories
        .filter((category) => !isCategoryOpen(category))
        .sort((a, b) => new Date(b.deadline) - new Date(a.deadline))
    }),
    [awardCategories]
  )

  async function handleDeleteCategory(category) {
    const extra = category.nominationCount
      ? ` This also removes ${category.nominationCount} nomination${category.nominationCount === 1 ? '' : 's'}.`
      : ''
    if (!window.confirm(`Delete “${category.title}”?${extra}`)) return
    const res = await deleteAwardCategory(category.id)
    if (res.error) alert(res.error)
  }

  async function handleStatus(nomination, status) {
    const res = await setAwardNominationStatus(nomination.id, status)
    if (res.error) alert(res.error)
  }

  async function handleDeleteNomination(nomination) {
    if (!window.confirm(`Remove the nomination for “${nomination.nomineeName}”?`)) return
    const res = await deleteAwardNomination(nomination.id)
    if (res.error) alert(res.error)
  }

  async function handleSaveCategory(fields) {
    if (categoryModal?.category) return updateAwardCategory(categoryModal.category.id, fields)
    return createAwardCategory(fields)
  }

  async function handleNominate(fields) {
    const res = await submitAwardNomination(fields)
    if (!res.error) alert('Nomination submitted! 🏆')
    return res
  }

  function renderCategory(category) {
    return (
      <AwardCard
        key={category.id}
        category={category}
        isAdmin={isAdmin}
        userId={userId}
        onNominate={() => setNominationCategory(category)}
        onEdit={() => setCategoryModal({ category })}
        onDelete={() => handleDeleteCategory(category)}
        onStatus={handleStatus}
        onDeleteNomination={handleDeleteNomination}
      />
    )
  }

  return (
    <>
      <div className="award-intro">
        <Award size={28} color="var(--amber)" />
        <div>
          <strong>Nominate the artists who moved you</strong>
          <p>
            The admin opens each category with a deadline and requirements. Submit your pick before
            time runs out — nominees are reviewed before winners are announced.
          </p>
        </div>
      </div>

      {isAdmin && (
        <div className="events-toolbar" style={{ marginBottom: 14 }}>
          <p className="field-hint" style={{ margin: 0 }}>
            You control categories, deadlines, requirements, and moderation.
          </p>
          <button className="btn btn-primary" onClick={() => setCategoryModal({})}>
            <Plus size={16} /> New category
          </button>
        </div>
      )}

      {awardsLoading && (
        <div className="empty-state">
          <div className="spinner" style={{ width: 40, height: 40 }} />
        </div>
      )}

      {!awardsLoading && awardCategories.length === 0 && (
        <EmptyState
          icon={<Award size={32} color="var(--amber)" />}
          title="No award categories yet"
          subtitle={isAdmin ? 'Create the first category with a deadline and requirements.' : 'The admin will open categories soon.'}
        />
      )}

      {!awardsLoading && openCategories.length > 0 && (
        <section>
          <h3 className="events-section-heading">
            <Sparkles size={16} color="var(--amber)" /> Open for nominations
          </h3>
          {openCategories.map(renderCategory)}
        </section>
      )}

      {!awardsLoading && closedCategories.length > 0 && (
        <section>
          <h3 className="events-section-heading">
            <Clock size={16} color="var(--amber)" /> Closed
          </h3>
          {closedCategories.map(renderCategory)}
        </section>
      )}

      {categoryModal && (
        <CategoryModal
          initial={categoryModal.category}
          onClose={() => setCategoryModal(null)}
          onSave={handleSaveCategory}
        />
      )}

      {nominationCategory && (
        <NominationModal
          category={nominationCategory}
          onClose={() => setNominationCategory(null)}
          onSubmit={handleNominate}
        />
      )}
    </>
  )
}

function AwardCard({ category, isAdmin, userId, onNominate, onEdit, onDelete, onStatus, onDeleteNomination }) {
  const open = isCategoryOpen(category)
  const visibleNominations = category.nominations.filter((nomination) => isAdmin || nomination.status !== 'rejected')
  const mine = category.nominations.filter(
    (nomination) =>
      nomination.nominatedBy === userId && (isAdmin || nomination.status !== 'rejected')
  )

  return (
    <article className={`award-card${open ? '' : ' award-card--closed'}`}>
      <div className="award-card__head">
        <div style={{ minWidth: 0 }}>
          <h3 className="award-card__title">{category.title}</h3>
          <div className="award-meta">
            <span>
              <Clock size={13} /> {formatDeadline(category.deadline)}
            </span>
            <span>
              <Users size={13} /> {category.nominationCount}{' '}
              {category.nominationCount === 1 ? 'nomination' : 'nominations'}
            </span>
          </div>
        </div>
        <span className={`award-badge ${open ? 'open' : 'closed'}`}>
          {open ? timeLeft(category.deadline) : 'Closed'}
        </span>
      </div>

      {category.description && <p className="award-card__desc">{category.description}</p>}

      {category.requirements && (
        <div className="award-reqs">
          <strong>Requirements</strong>
          <span>{category.requirements}</span>
        </div>
      )}

      {mine.length > 0 && (
        <p className="field-hint" style={{ marginTop: 0 }}>
          You nominated: {mine.map((nomination) => nomination.nomineeName).join(', ')}
        </p>
      )}

      <div className="award-card__actions">
        {open ? (
          <button className="btn btn-primary" style={{ padding: '9px 16px', fontSize: 13 }} onClick={onNominate}>
            <Send size={15} /> Nominate someone
          </button>
        ) : (
          <span className="field-hint">Nominations are closed for this category.</span>
        )}
        {isAdmin && (
          <>
            <button className="btn btn-outline" style={{ padding: '9px 12px', fontSize: 13 }} onClick={onEdit}>
              <Pencil size={14} /> Edit
            </button>
            <button className="btn btn-danger-outline" style={{ padding: '9px 12px', fontSize: 13 }} onClick={onDelete}>
              <Trash2 size={14} /> Delete
            </button>
          </>
        )}
      </div>

      <div className="award-nominees">
        <div className="award-nominees__label">Nominees</div>
        {visibleNominations.length === 0 && (
          <p className="field-hint" style={{ margin: '4px 0 0' }}>
            No nominations yet — be the first.
          </p>
        )}
        {visibleNominations.map((nomination) => (
          <div className="award-nominee" key={nomination.id}>
            <AvatarCircle
              url={nomination.nominator?.avatarUrl}
              name={nomination.nomineeName}
              swatch={nomination.nominator?.swatch || 'var(--venue-red)'}
              size={34}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span className="award-nominee__name">{nomination.nomineeName}</span>
                <span className="award-nominee__type">{nomination.nomineeType}</span>
                {isAdmin && (
                  <span className={`nomination-status ${nomination.status}`}>
                    {STATUS_LABEL[nomination.status] || nomination.status}
                  </span>
                )}
              </div>
              <div className="award-nominee__reason">{nomination.reason}</div>
              <div className="award-nominee__foot">
                {nomination.nominator?.name && <span>Nominated by {nomination.nominator.name}</span>}
                {nomination.link && (
                  <a href={nomination.link} target="_blank" rel="noopener noreferrer">
                    <ExternalLink size={12} /> Evidence
                  </a>
                )}
              </div>
              {isAdmin && (
                <div className="award-nominee__mod">
                  <button
                    className="btn btn-outline"
                    style={{ padding: '4px 9px', fontSize: 11 }}
                    onClick={() => onStatus(nomination, 'approved')}
                    disabled={nomination.status === 'approved'}
                  >
                    <Check size={12} /> Approve
                  </button>
                  <button
                    className="btn btn-outline"
                    style={{ padding: '4px 9px', fontSize: 11 }}
                    onClick={() => onStatus(nomination, 'rejected')}
                    disabled={nomination.status === 'rejected'}
                  >
                    <X size={12} /> Reject
                  </button>
                  <button
                    className="btn btn-ghost"
                    style={{ padding: 4, color: 'var(--venue-red)' }}
                    onClick={() => onDeleteNomination(nomination)}
                    aria-label={`Remove nomination for ${nomination.nomineeName}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </article>
  )
}

function CategoryModal({ initial, onClose, onSave }) {
  const [form, setForm] = useState({
    title: initial?.title || '',
    description: initial?.description || '',
    requirements: initial?.requirements || '',
    deadline: toInputValue(initial?.deadline),
    isOpen: initial?.isOpen !== false
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  function set(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError('')
    const res = await onSave(form)
    setSaving(false)
    if (res?.error) {
      setError(res.error)
      return
    }
    onClose()
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-panel__head">
          <h3>{initial ? 'Edit award category' : 'New award category'}</h3>
          <button className="btn-ghost" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <div className="field">
            <label>Category title *</label>
            <input
              value={form.title}
              onChange={(e) => set('title', e.target.value)}
              placeholder="Best New Artist"
              maxLength={160}
              required
            />
          </div>

          <div className="field">
            <label>Nomination deadline *</label>
            <input
              type="datetime-local"
              value={form.deadline}
              onChange={(e) => set('deadline', e.target.value)}
              required
            />
            <span className="field-hint">Nominations close automatically at this time.</span>
          </div>

          <div className="field">
            <label>Description</label>
            <textarea
              value={form.description}
              onChange={(e) => set('description', e.target.value)}
              rows={2}
              placeholder="What this award celebrates…"
            />
          </div>

          <div className="field">
            <label>Requirements</label>
            <textarea
              value={form.requirements}
              onChange={(e) => set('requirements', e.target.value)}
              rows={4}
              placeholder={'Example:\n• Original song released this year\n• Must be based in the Philippines\n• One nomination per artist'}
            />
          </div>

          <label className="check-row">
            <input
              type="checkbox"
              checked={form.isOpen}
              onChange={(e) => set('isOpen', e.target.checked)}
            />
            Accept nominations now
          </label>

          {error && <p className="form-error">{error}</p>}

          <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
            {saving ? 'Saving…' : initial ? 'Save category' : 'Create category'}
          </button>
        </form>
      </div>
    </div>
  )
}

function NominationModal({ category, onClose, onSubmit }) {
  const [form, setForm] = useState({
    nomineeName: '',
    nomineeType: 'Band',
    reason: '',
    link: ''
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  function set(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    if (!form.nomineeName.trim()) {
      setError('Add the name of the band or artist.')
      return
    }
    if (!form.reason.trim()) {
      setError('Tell us why they deserve this award.')
      return
    }
    setSaving(true)
    setError('')
    const res = await onSubmit({ categoryId: category.id, ...form })
    setSaving(false)
    if (res?.error) {
      setError(res.error)
      return
    }
    onClose()
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-panel__head">
          <div>
            <span className="eyebrow">Nomination</span>
            <h3 style={{ margin: '2px 0 0' }}>{category.title}</h3>
          </div>
          <button className="btn-ghost" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="nomination-deadline">
          <Clock size={14} /> Closes {formatDeadline(category.deadline)}
        </div>

        {category.requirements && (
          <div className="award-reqs" style={{ marginTop: 10 }}>
            <strong>Requirements</strong>
            <span>{category.requirements}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} style={{ marginTop: 14 }}>
          <div className="field">
            <label>Nominee name *</label>
            <input
              value={form.nomineeName}
              onChange={(e) => set('nomineeName', e.target.value)}
              placeholder="Band, artist, or producer"
              maxLength={120}
              required
            />
          </div>

          <div className="field">
            <label>Nominee type</label>
            <select value={form.nomineeType} onChange={(e) => set('nomineeType', e.target.value)}>
              {NOMINEE_TYPES.map((type) => (
                <option key={type}>{type}</option>
              ))}
            </select>
          </div>

          <div className="field">
            <label>Why do they deserve it? *</label>
            <textarea
              value={form.reason}
              onChange={(e) => set('reason', e.target.value)}
              rows={4}
              placeholder="Their release, live shows, songwriting…"
              maxLength={2000}
              required
            />
          </div>

          <div className="field">
            <label>Support link</label>
            <input
              value={form.link}
              onChange={(e) => set('link', e.target.value)}
              placeholder="Spotify, YouTube, portfolio…"
            />
          </div>

          {error && <p className="form-error">{error}</p>}

          <button type="submit" className="btn btn-primary btn-block" disabled={saving}>
            {saving ? 'Submitting…' : 'Submit nomination'}
          </button>
        </form>
      </div>
    </div>
  )
}
