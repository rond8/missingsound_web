import { Star } from 'lucide-react'
import { RARITIES, cardNumber } from '../../lib/photocards'

export interface CardArtist {
  id: string
  name: string
  avatarUrl: string | null
  swatch: string
  genre: string
  points: number
  number: number
}

interface Props {
  artist: CardArtist
  rarity: keyof typeof RARITIES
  copies?: number
  className?: string
}

/** The collectible itself — a 3:4 dark-studio photocard framed by rarity. */
export default function PhotoCard({ artist, rarity, copies = 0, className = '' }: Props) {
  const r = RARITIES[rarity]
  return (
    <div className={`pcx-card pcx-card--${rarity} ${className}`} style={{ ['--frame' as string]: r.color }}>
      <div className="pcx-card__frame">
        <div className="pcx-card__photo">
          {artist.avatarUrl ? (
            <img src={artist.avatarUrl} alt={artist.name} draggable={false} />
          ) : (
            <span className="pcx-card__initial" style={{ background: artist.swatch }}>{artist.name?.[0] || '?'}</span>
          )}
          <div className="pcx-card__fade" />
        </div>

        <span className="pcx-card__no">{cardNumber(artist.number)}</span>
        <span className="pcx-card__pts"><Star size={11} fill="currentColor" /> {artist.points}</span>
        {rarity === 'ultra_rare' && <span className="pcx-card__stamp">LIMITED EDITION</span>}

        <div className="pcx-card__info">
          <h3 className="pcx-card__name">{artist.name}</h3>
          <div className="pcx-card__row">
            <span className="pcx-card__genre">{artist.genre}</span>
            <span className="pcx-card__tier">{r.short || r.label}</span>
          </div>
        </div>
        {(rarity === 'super_rare' || rarity === 'ultra_rare') && <div className="pcx-card__shine" />}
      </div>
      {copies > 1 && <span className="pcx-card__copies">x{copies}</span>}
    </div>
  )
}
