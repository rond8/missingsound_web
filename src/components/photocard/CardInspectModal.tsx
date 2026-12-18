import { useRef, useState } from 'react'
import { X, Share2, User } from 'lucide-react'
import PhotoCard, { CardArtist } from './PhotoCard'
import { RARITIES } from '../../lib/photocards'

interface Props {
  artist: CardArtist
  rarity: keyof typeof RARITIES
  copies: number
  onClose: () => void
  onViewProfile: () => void
  onShare: () => void
}

/** Full-screen, finger/mouse-tiltable card preview. */
export default function CardInspectModal({ artist, rarity, copies, onClose, onViewProfile, onShare }: Props) {
  const ref = useRef<HTMLDivElement>(null)
  const [t, setT] = useState({ x: 0, y: 0, gx: 50, gy: 30 })

  const move = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect()
    const px = (e.clientX - r.left) / r.width
    const py = (e.clientY - r.top) / r.height
    setT({ x: (0.5 - py) * 26, y: (px - 0.5) * 30, gx: px * 100, gy: py * 100 })
  }
  const reset = () => setT({ x: 0, y: 0, gx: 50, gy: 30 })

  return (
    <div className="pcx-modal" role="dialog" aria-modal="true" aria-label={`${artist.name} photocard`} onClick={onClose}>
      <button className="pcx-modal__close" onClick={onClose} aria-label="Close"><X size={22} /></button>
      <div className="pcx-modal__body" onClick={(e) => e.stopPropagation()}>
        <div
          ref={ref}
          className="pcx-tilt"
          onPointerMove={move}
          onPointerLeave={reset}
          onPointerUp={reset}
          style={{
            transform: `perspective(900px) rotateX(${t.x}deg) rotateY(${t.y}deg)`,
            ['--gx' as string]: `${t.gx}%`,
            ['--gy' as string]: `${t.gy}%`
          }}
        >
          <PhotoCard artist={artist} rarity={rarity} copies={copies} />
          <div className="pcx-tilt__glare" />
        </div>
        <p className="pcx-modal__meta">{RARITIES[rarity].label}{copies > 1 ? ` · you own ${copies}` : ''}</p>
        <div className="pcx-modal__actions">
          <button className="btn btn-primary" onClick={onViewProfile}><User size={16} /> View Artist Profile</button>
          <button className="btn btn-outline" onClick={onShare}><Share2 size={16} /> Share Card</button>
        </div>
      </div>
    </div>
  )
}
