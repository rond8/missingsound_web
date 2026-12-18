import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  ArrowRight,
  ChevronLeft,
  Flame,
  Headphones,
  Mic,
  Mic2,
  Music2,
  Play,
  Sparkles,
  Trophy
} from 'lucide-react'
import { useApp } from '../context/AppContext.jsx'
import VocalPracticeCanvas from '../components/VocalPracticeCanvas.jsx'
import VocalRangeFinder from '../components/VocalRangeFinder.jsx'
import LessonSummaryModal from '../components/LessonSummaryModal.jsx'
import {
  DEFAULT_VOCAL_RANGE,
  SEEDED_VOCAL_LESSONS,
  VOCAL_BADGES,
  VOCAL_CATEGORIES,
  bestScoreForLesson,
  categoryMeta,
  computeVocalStats,
  formatSeconds,
  gradeForAccuracy,
  lessonDurationSeconds,
  mergeLessons,
  mergeVocalLogs,
  normalizeRange,
  readLocalPracticeLogs,
  readLocalVocalProfile,
  writeLocalVocalProfile
} from '../lib/vocal'

function rangeFromProfile(profile) {
  if (!profile?.vocalRangeLow || !profile?.vocalRangeHigh) return null
  return normalizeRange({
    lowMidi: profile.vocalRangeLow,
    highMidi: profile.vocalRangeHigh,
    voiceType: profile.voiceType || 'Unclassified',
    source: 'profile'
  })
}

export default function VocalLessonsPage() {
  const navigate = useNavigate()
  const {
    profile,
    saveVocalProfile,
    fetchVocalLessons,
    fetchVocalPracticeLogs,
    logVocalPractice
  } = useApp()

  const [lessons, setLessons] = useState(SEEDED_VOCAL_LESSONS)
  const [logs, setLogs] = useState(() => readLocalPracticeLogs())
  const [range, setRange] = useState(() => {
    const local = normalizeRange(readLocalVocalProfile())
    return local ? { ...local, source: 'local' } : DEFAULT_VOCAL_RANGE
  })
  const [category, setCategory] = useState('All')
  const [activeLesson, setActiveLesson] = useState(null)
  const [sessionKey, setSessionKey] = useState(0)
  const [showRangeFinder, setShowRangeFinder] = useState(false)
  const [summary, setSummary] = useState(null)
  const [loadingLessons, setLoadingLessons] = useState(true)
  const [toast, setToast] = useState('')

  // Pull the saved range from the profile when it becomes available, otherwise
  // fall back to the on-device copy.
  useEffect(() => {
    const fromProfile = rangeFromProfile(profile)
    if (fromProfile) {
      setRange(fromProfile)
      writeLocalVocalProfile(fromProfile)
      return
    }
    const local = normalizeRange(readLocalVocalProfile())
    if (local) setRange({ ...local, source: 'local' })
  }, [profile?.vocalRangeLow, profile?.vocalRangeHigh, profile?.voiceType])

  // Load any additional lessons from Supabase. Seeded lessons always remain so
  // the feature is fully playable before the SQL migration is run.
  useEffect(() => {
    let cancelled = false
    async function loadLessons() {
      setLoadingLessons(true)
      try {
        const remote = await fetchVocalLessons()
        if (!cancelled) setLessons(mergeLessons(remote, SEEDED_VOCAL_LESSONS))
      } catch (err) {
        console.error('Failed to load vocal lessons', err)
      } finally {
        if (!cancelled) setLoadingLessons(false)
      }
    }
    loadLessons()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    let cancelled = false
    async function loadLogs() {
      try {
        const rows = await fetchVocalPracticeLogs()
        if (!cancelled) setLogs(mergeVocalLogs(rows, readLocalPracticeLogs()))
      } catch (err) {
        console.error('Failed to load vocal practice logs', err)
      }
    }
    loadLogs()
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id])

  useEffect(() => {
    if (!toast) return undefined
    const timer = setTimeout(() => setToast(''), 3600)
    return () => clearTimeout(timer)
  }, [toast])

  const hasSavedRange = Boolean(range && range.source !== 'default' && range.lowMidi && range.highMidi)
  const stats = useMemo(
    () => computeVocalStats(logs, { hasRange: hasSavedRange }),
    [logs, hasSavedRange]
  )
  const earnedBadgeIds = useMemo(
    () => new Set(stats.badges.map((badge) => badge.id)),
    [stats.badges]
  )

  const filteredLessons = useMemo(
    () => (category === 'All' ? lessons : lessons.filter((lesson) => lesson.category === category)),
    [category, lessons]
  )

  const activeLessonIndex = activeLesson
    ? lessons.findIndex((lesson) => lesson.slug === activeLesson.slug)
    : -1
  const nextLesson =
    activeLessonIndex >= 0 && activeLessonIndex < lessons.length - 1
      ? lessons[activeLessonIndex + 1]
      : null

  function openLesson(lesson) {
    if (!lesson) return
    setActiveLesson(lesson)
    setSessionKey((value) => value + 1)
    setSummary(null)
  }

  function backToLessons() {
    setActiveLesson(null)
    setSummary(null)
  }

  async function handleLessonComplete(result) {
    if (!activeLesson) return
    const previousBest = bestScoreForLesson(logs, activeLesson)

    let response = null
    try {
      response = await logVocalPractice({
        lessonId: activeLesson.id,
        lessonSlug: activeLesson.slug,
        lessonTitle: activeLesson.title,
        category: activeLesson.category,
        accuracy: result.accuracy,
        durationSeconds: result.durationSeconds,
        notesHit: result.notesHit,
        notesTotal: result.notesTotal
      })
    } catch (err) {
      console.error('Failed to save vocal practice session', err)
    }

    const mergedLogs = mergeVocalLogs(
      response?.log ? [response.log] : [],
      readLocalPracticeLogs()
    )
    setLogs(mergedLogs)

    const nextStats = computeVocalStats(mergedLogs, { hasRange: hasSavedRange })
    const isNewBest = previousBest == null || result.accuracy > previousBest

    setSummary({
      result,
      lesson: activeLesson,
      isNewBest,
      bestScore: Math.max(previousBest || 0, result.accuracy),
      streak: response?.streak ?? nextStats.currentStreak,
      newBadges: response?.newBadges || []
    })
  }

  async function handleSaveRange(payload) {
    const nextRange = {
      ...normalizeRange(payload),
      source: 'profile'
    }
    setRange(nextRange)
    writeLocalVocalProfile(nextRange)

    let result = null
    try {
      result = await saveVocalProfile(nextRange)
    } catch (err) {
      console.error('Failed to save vocal range', err)
      return { local: true, error: err?.message }
    }

    if (result?.saved) setToast('Vocal range saved to your profile.')
    else setToast('Vocal range saved on this device.')
    return result
  }

  function handleRetry() {
    setSummary(null)
    setSessionKey((value) => value + 1)
  }

  function handleNext() {
    if (!nextLesson) {
      setSummary(null)
      backToLessons()
      return
    }
    setSummary(null)
    setActiveLesson(nextLesson)
    setSessionKey((value) => value + 1)
  }

  if (activeLesson) {
    return (
      <div className="app-screen vocal-page">
        <VocalPracticeCanvas
          key={`${activeLesson.slug}-${sessionKey}`}
          lesson={activeLesson}
          range={range}
          onComplete={handleLessonComplete}
          onExit={backToLessons}
        />
        <LessonSummaryModal
          open={Boolean(summary)}
          lesson={summary?.lesson || activeLesson}
          result={summary?.result}
          isNewBest={summary?.isNewBest}
          bestScore={summary?.bestScore}
          streak={summary?.streak || 0}
          newBadges={summary?.newBadges || []}
          onClose={() => {
            setSummary(null)
            backToLessons()
          }}
          onRetry={handleRetry}
          onNext={nextLesson ? handleNext : null}
        />
        {toast && <div className="vocal-toast">{toast}</div>}
      </div>
    )
  }

  return (
    <div className="app-screen vocal-page">
      <div className="section-title vocal-page-head">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: 4 }} aria-label="Back">
            <ChevronLeft size={24} />
          </button>
          <div>
            <span className="eyebrow">Voice studio</span>
            <h2>Vocal Lessons</h2>
          </div>
        </div>
        <button className="vocal-range-btn" onClick={() => setShowRangeFinder(true)}>
          <Mic size={15} /> {hasSavedRange ? 'My range' : 'Find my range'}
        </button>
      </div>

      <section className="vocal-hero">
        <div className="vocal-hero-copy">
          <div className="vocal-eyebrow">Interactive vocal practice</div>
          <h1>Train the instrument you already carry.</h1>
          <p>
            Find your comfortable range, follow the pitch highway, and turn a few minutes a day
            into a stronger voice. Every exercise auto-transposes to fit you.
          </p>
          <div className="vocal-hero-actions">
            <button className="btn vocal-btn-primary" onClick={() => setShowRangeFinder(true)}>
              <Mic2 size={16} /> {hasSavedRange ? 'Recalibrate range' : 'Find my range'}
            </button>
            <button
              className="btn vocal-btn-secondary"
              onClick={() => openLesson(filteredLessons[0] || lessons[0])}
              disabled={!lessons.length}
            >
              <Play size={15} /> Quick warm-up
            </button>
          </div>
        </div>
        <div className="vocal-hero-orbit" aria-hidden="true">
          <div className="vocal-hero-orbit-ring" />
          <Music2 size={30} />
          <span>PITCH</span>
        </div>
      </section>

      <section className="vocal-dashboard">
        <div className="vocal-streak-card">
          <div className="vocal-streak-flame"><Flame size={26} /></div>
          <div className="vocal-streak-copy">
            <div className="vocal-hud-label">Vocal streak</div>
            <strong>{stats.currentStreak} day{stats.currentStreak === 1 ? '' : 's'}</strong>
            <span>{stats.currentStreak ? 'Keep the voice warm today.' : 'Sing one lesson to start.'}</span>
          </div>
          <div className="vocal-week-dots" aria-label="Practice over the last seven days">
            {stats.last7.map((day) => (
              <div key={day.key} className={`vocal-week-day${day.practiced ? ' is-practiced' : ''}`}>
                <span>{day.label}</span>
                <i title={day.practiced ? `${day.sessions} session${day.sessions === 1 ? '' : 's'}` : 'No practice'} />
              </div>
            ))}
          </div>
        </div>

        <div className="vocal-stat-grid">
          <div>
            <span>Sessions</span>
            <strong>{stats.totalSessions}</strong>
          </div>
          <div>
            <span>Best score</span>
            <strong>{stats.bestAccuracy ? `${stats.bestAccuracy}%` : '—'}</strong>
          </div>
          <div>
            <span>Average</span>
            <strong>{stats.avgAccuracy ? `${stats.avgAccuracy}%` : '—'}</strong>
          </div>
        </div>
      </section>

      <button className="vocal-range-card" onClick={() => setShowRangeFinder(true)}>
        <div className="vocal-range-card-icon"><Mic2 size={22} /></div>
        <div className="vocal-range-card-copy">
          <div className="vocal-hud-label">Your vocal range</div>
          <strong>{range.lowLabel} – {range.highLabel}</strong>
          <span>
            {range.voiceType || 'Unclassified'}
            {hasSavedRange ? ' · lessons auto-transpose to fit' : ' · using a comfortable default'}
          </span>
        </div>
        <ArrowRight size={18} />
      </button>

      <div className="vocal-badges-section">
        <div className="vocal-badges-head">
          <span><Sparkles size={14} /> Badges</span>
          <small>{earnedBadgeIds.size}/{VOCAL_BADGES.length} unlocked</small>
        </div>
        <div className="vocal-badges-strip">
          {VOCAL_BADGES.map((badge) => {
            const earned = earnedBadgeIds.has(badge.id)
            return (
              <div
                key={badge.id}
                className={`vocal-badge${earned ? ' is-earned' : ''}`}
                title={`${badge.title} — ${badge.description}`}
                style={earned ? { '--badge-color': badge.color } : undefined}
              >
                <span className="vocal-badge-icon">{earned ? badge.icon : '🔒'}</span>
                <small>{badge.title}</small>
              </div>
            )
          })}
        </div>
      </div>

      <div className="vocal-category-tabs" role="tablist" aria-label="Lesson categories">
        <button
          role="tab"
          aria-selected={category === 'All'}
          className={`vocal-category-tab${category === 'All' ? ' is-active' : ''}`}
          onClick={() => setCategory('All')}
        >
          All <span>{lessons.length}</span>
        </button>
        {VOCAL_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            role="tab"
            aria-selected={category === cat.name}
            className={`vocal-category-tab${category === cat.name ? ' is-active' : ''}`}
            onClick={() => setCategory(cat.name)}
          >
            <span aria-hidden="true">{cat.icon}</span> {cat.name}
            <span>{lessons.filter((lesson) => lesson.category === cat.name).length}</span>
          </button>
        ))}
      </div>

      <div className="vocal-category-blurb">
        {category === 'All'
          ? 'Six core exercises plus range and breath builders — all playable right now.'
          : categoryMeta(category).blurb}
      </div>

      {loadingLessons ? (
        <div className="vocal-lesson-list">
          {[0, 1, 2].map((item) => <div key={item} className="vocal-lesson-skeleton" />)}
        </div>
      ) : filteredLessons.length === 0 ? (
        <div className="vocal-empty">
          <Headphones size={26} />
          <h3>No lessons in this category yet</h3>
          <p>Pick another category or add a custom lesson in Supabase.</p>
        </div>
      ) : (
        <div className="vocal-lesson-list">
          {filteredLessons.map((lesson) => {
            const meta = categoryMeta(lesson.category)
            const best = bestScoreForLesson(logs, lesson)
            const bestGrade = best != null ? gradeForAccuracy(best) : null
            const accent = lesson.accent || meta.color
            return (
              <article
                key={lesson.slug}
                className="vocal-lesson-card"
                style={{ '--lesson-accent': accent }}
              >
                <div className="vocal-lesson-card-top">
                  <div className="vocal-lesson-icon" aria-hidden="true">{meta.icon}</div>
                  <div className="vocal-lesson-title-wrap">
                    <div className="vocal-lesson-category">{lesson.category}</div>
                    <h3>{lesson.title}</h3>
                  </div>
                  {best != null && (
                    <div className="vocal-best-badge" style={{ color: bestGrade.color }}>
                      <Trophy size={12} /> {best}%
                    </div>
                  )}
                </div>

                <p className="vocal-lesson-desc">{lesson.description}</p>

                <div className="vocal-lesson-meta">
                  <span>{lesson.level}</span>
                  <span>{formatSeconds(lessonDurationSeconds(lesson))}</span>
                  <span>{lesson.focus}</span>
                </div>

                <div className="vocal-lesson-actions">
                  <button className="btn vocal-btn-primary" onClick={() => openLesson(lesson)}>
                    <Play size={15} /> Start lesson
                  </button>
                  <span className="vocal-lesson-transpose">
                    Fits {range.lowLabel}–{range.highLabel}
                  </span>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <div className="vocal-offline-note">
        <Headphones size={15} />
        <span>
          Built-in reference tones mean lessons work without any audio files. Use headphones so the
          mic hears your voice, not the guide melody.
        </span>
      </div>

      <VocalRangeFinder
        open={showRangeFinder}
        initialRange={hasSavedRange ? range : null}
        onClose={() => setShowRangeFinder(false)}
        onSave={handleSaveRange}
      />

      {toast && <div className="vocal-toast" role="status">{toast}</div>}
    </div>
  )
}
