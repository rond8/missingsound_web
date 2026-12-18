const COLORS = ['var(--amber)', 'var(--venue-red)', 'var(--teal)', 'var(--paper)']

export default function Confetti({ count = 14, colors = COLORS }) {
  const pieces = Array.from({ length: count })
  return (
    <div className="confetti-burst">
      {pieces.map((_, i) => (
        <span
          key={i}
          className="confetti-piece"
          style={{
            background: colors[i % colors.length],
            '--dx': `${Math.round(Math.random() * 160 - 80)}px`,
            '--dy': `${Math.round(-70 - Math.random() * 50)}px`,
            '--rot': `${Math.round(Math.random() * 360)}deg`,
            animationDelay: `${Math.round(Math.random() * 70)}ms`
          }}
        />
      ))}
    </div>
  )
}
