import { useNavigate } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import SongSearchAndRate from '../components/songs/SongSearchAndRate.jsx'

export default function SongSearch() {
  const navigate = useNavigate()

  return (
    <div className="app-screen">
      <div className="section-title">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button
            className="btn btn-ghost"
            onClick={() => navigate(-1)}
            style={{ padding: 4 }}
            aria-label="Back"
          >
            <ChevronLeft size={24} />
          </button>
          <div>
            <span className="eyebrow">Community charts</span>
            <h2>Song Ratings</h2>
          </div>
        </div>
      </div>

      <SongSearchAndRate />
    </div>
  )
}
