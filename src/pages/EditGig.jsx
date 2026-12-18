import { Navigate, useNavigate, useParams } from 'react-router-dom'
import { useApp } from '../context/AppContext.jsx'
import GigForm from '../components/GigForm.jsx'

export default function EditGig() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { gigs, gigsLoading, session, updateGig } = useApp()
  const gig = gigs.find((g) => g.id === id)
  const myId = session?.user?.id

  if (!gigsLoading && !gig) return <Navigate to="/gigs" replace />
  if (gig && gig.postedById !== myId) return <Navigate to={`/gigs/${id}`} replace />
  if (!gig) return null

  async function handleSubmit(values) {
    const { error } = await updateGig(id, values)
    if (!error) navigate(`/gigs/${id}`)
    return { error }
  }

  return (
    <div className="app-screen">
      <span className="eyebrow">Editing your posting</span>
      <h2 style={{ fontSize: 26, margin: '8px 0 20px' }}>Edit gig</h2>

      <GigForm
        initial={gig}
        onSubmit={handleSubmit}
        submitLabel="Save changes"
        pendingLabel="Saving…"
      />
    </div>
  )
}
