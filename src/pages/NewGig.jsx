import { useNavigate } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'
import GigForm from '../components/GigForm.jsx'

export default function NewGig() {
  const navigate = useNavigate()
  const { postGig, profile } = useApp()

  async function handleSubmit(values) {
    const id = await postGig(values)
    if (id) {
      navigate(`/gigs/${id}`)
      return { error: null }
    }
    return { error: new Error('Failed to post gig. Please try again.') }
  }

  return (
    <div className="app-screen">
      <span className="eyebrow">New posting</span>
      <h2 style={{ fontSize: 26, margin: '8px 0 20px' }}>Post a gig</h2>

      <GigForm
        initial={{ location: profile?.location || '' }}
        onSubmit={handleSubmit}
        submitLabel="Post it to the noticeboard"
        pendingLabel="Posting…"
      />
    </div>
  )
}
