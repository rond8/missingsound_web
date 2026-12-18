import Mascot from './Mascot.jsx'

export default function EmptyState({ icon, title, subtitle, action, pose = 'idle' }) {
  return (
    <div className="empty-state">
      {icon || <Mascot pose={pose} size={120} />}
      <h3>{title}</h3>
      {subtitle && <p>{subtitle}</p>}
      {action}
    </div>
  )
}
