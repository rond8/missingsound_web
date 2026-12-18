import { useNavigate } from 'react-router-dom'
import { ChevronLeft, FlaskConical, Gauge, Guitar, Mic2, Mic, Timer, FileText, Music2, Heart, ScanFace, Layers, Star } from 'lucide-react'

const TOOLS = [
  {
    id: 'song-ratings',
    title: 'Song Ratings',
    subtitle: 'Search songs and score them out of 100 with the community.',
    icon: <Star size={24} color="var(--amber)" />,
    path: '/songs'
  },
  {
    id: 'cards',
    title: 'Artist Cards',
    subtitle: 'Scratch a daily photocard and collect every artist in your binder.',
    icon: <Layers size={24} color="var(--amber)" />,
    path: '/cards'
  },
  {
    id: 'airjam',
    title: 'AirJam AR',
    subtitle: 'Air-guitar with face + hand tracking, a face blur, and live nylon guitar.',
    icon: <ScanFace size={24} color="var(--amber)" />,
    path: '/airjam'
  },
  {
    id: 'jam',
    title: 'Jam Lab',
    subtitle: 'Instruments, drums, mixer, FX, layers & edits in one studio.',
    icon: <FlaskConical size={24} color="var(--amber)" />,
    path: '/jam'
  },
  {
    id: 'songs',
    title: 'Song Chords',
    subtitle: 'Search, transpose, and add song chord charts.',
    icon: <Guitar size={24} color="var(--amber)" />,
    path: '/song-chords'
  },
  {
    id: 'chords',
    title: 'Chords Library',
    subtitle: 'Look up chord notes, guitar voicings, and piano keys.',
    icon: <Music2 size={24} color="var(--amber)" />,
    path: '/chords-library'
  },
  {
    id: 'favorites',
    title: 'Favorite Artists',
    subtitle: 'Nominate and vote for your favorite bands and singers.',
    icon: <Heart size={24} color="var(--amber)" />,
    path: '/favorite-artists'
  },
  {
    id: 'tuner',
    title: 'Tuner',
    subtitle: 'Tune guitar, bass, or ukulele with live pitch detection.',
    icon: <Gauge size={24} color="var(--amber)" />,
    path: '/tuner'
  },
  {
    id: 'metronome',
    title: 'Metronome',
    subtitle: 'Rock-solid tempo with tap-tempo and time signatures.',
    icon: <Timer size={24} color="var(--amber)" />,
    path: '/metronome'
  },
  {
    id: 'karaoke',
    title: 'Karaoke',
    subtitle: 'Sing YouTube karaoke tracks with synced lyrics, score, and post your take.',
    icon: <Mic size={24} color="var(--amber)" />,
    path: '/karaoke'
  },
  {
    id: 'vocal-lessons',
    title: 'Vocal Lessons',
    subtitle: 'Find your range, train pitch with live feedback, and build a daily streak.',
    icon: <Mic2 size={24} color="var(--amber)" />,
    path: '/vocal-lessons'
  },
  {
    id: 'gear',
    title: 'Gear Exchange',
    subtitle: 'Buy, sell, and trade instruments and music gear with other musicians.',
    icon: <Guitar size={24} color="var(--amber)" />,
    path: '/gear'
  },
  {
    id: 'tutorials',
    title: 'Tutorials',
    subtitle: 'Read and watch guides for musicians, producers, and songwriters.',
    icon: <FileText size={24} color="var(--amber)" />,
    path: '/tutorials'
  },
  {
    id: 'duet',
    title: 'Duet',
    subtitle: 'Sing or play along with any track, mix, and post.',
    icon: <Mic2 size={24} color="var(--amber)" />,
    path: '/duet'
  }
]

export default function Tools() {
  const navigate = useNavigate()

  return (
    <div className="app-screen">
      <div className="section-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button className="btn btn-ghost" onClick={() => navigate(-1)} style={{ padding: 4 }}>
            <ChevronLeft size={24} />
          </button>
          <div>
            <span className="eyebrow">Musician toolkit</span>
            <h2>Tools</h2>
          </div>
        </div>
      </div>

      <div className="tools-grid">
        {TOOLS.map((t) => (
          <button key={t.id} className="tool-card" onClick={() => navigate(t.path)}>
            <div className="tool-card__icon">{t.icon}</div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div className="tool-card__title">{t.title}</div>
              <div className="tool-card__sub">{t.subtitle}</div>
            </div>
          </button>
        ))}
      </div>
    </div>
  )
}
