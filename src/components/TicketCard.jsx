import AvatarCircle from './AvatarCircle.jsx'
import { ShieldCheck, Music, Facebook, Instagram, Youtube, Globe } from 'lucide-react'

function barcodeWidths(id) {
  const chars = (id || 'x').replace(/-/g, '')
  const widths = []
  for (let i = 0; i < 16; i++) {
    const code = chars.charCodeAt(i % chars.length) || 1
    widths.push(2 + (code % 4))
  }
  return widths
}

function formatUrl(url) {
  if (!url) return ''
  if (url.startsWith('http://') || url.startsWith('https://')) return url
  return `https://${url}`
}

function SocialLinks({ musician }) {
  if (!musician) return null
  const { spotifyUrl, facebookUrl, instagramUrl, youtubeUrl, soundcloudUrl } = musician

  const hasAny = spotifyUrl || facebookUrl || instagramUrl || youtubeUrl || soundcloudUrl
  if (!hasAny) return null

  return (
    <div className="social-links-row" style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }} onClick={(e) => e.stopPropagation()}>
      {spotifyUrl && (
        <a
          href={formatUrl(spotifyUrl)}
          target="_blank"
          rel="noopener noreferrer"
          className="social-btn"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '5px 10px',
            borderRadius: 20,
            background: '#1DB954',
            color: '#000',
            fontWeight: 800,
            fontSize: 11,
            textDecoration: 'none',
            boxShadow: '0 2px 8px rgba(0,0,0,0.2)'
          }}
        >
          <Music size={13} /> Spotify
        </a>
      )}
      {facebookUrl && (
        <a
          href={formatUrl(facebookUrl)}
          target="_blank"
          rel="noopener noreferrer"
          className="social-btn"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '5px 10px',
            borderRadius: 20,
            background: '#1877F2',
            color: '#fff',
            fontWeight: 800,
            fontSize: 11,
            textDecoration: 'none',
            boxShadow: '0 2px 8px rgba(0,0,0,0.2)'
          }}
        >
          <Facebook size={13} /> Facebook
        </a>
      )}
      {instagramUrl && (
        <a
          href={formatUrl(instagramUrl)}
          target="_blank"
          rel="noopener noreferrer"
          className="social-btn"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '5px 10px',
            borderRadius: 20,
            background: 'linear-gradient(45deg, #f09433, #e6683c, #dc2743, #cc2366, #bc1888)',
            color: '#fff',
            fontWeight: 800,
            fontSize: 11,
            textDecoration: 'none',
            boxShadow: '0 2px 8px rgba(0,0,0,0.2)'
          }}
        >
          <Instagram size={13} /> Instagram
        </a>
      )}
      {youtubeUrl && (
        <a
          href={formatUrl(youtubeUrl)}
          target="_blank"
          rel="noopener noreferrer"
          className="social-btn"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '5px 10px',
            borderRadius: 20,
            background: '#FF0000',
            color: '#fff',
            fontWeight: 800,
            fontSize: 11,
            textDecoration: 'none',
            boxShadow: '0 2px 8px rgba(0,0,0,0.2)'
          }}
        >
          <Youtube size={13} /> YouTube
        </a>
      )}
      {soundcloudUrl && (
        <a
          href={formatUrl(soundcloudUrl)}
          target="_blank"
          rel="noopener noreferrer"
          className="social-btn"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '5px 10px',
            borderRadius: 20,
            background: '#FF5500',
            color: '#fff',
            fontWeight: 800,
            fontSize: 11,
            textDecoration: 'none',
            boxShadow: '0 2px 8px rgba(0,0,0,0.2)'
          }}
        >
          <Globe size={13} /> SoundCloud
        </a>
      )}
    </div>
  )
}

export default function TicketCard({ musician, className = '', bodyClassName = '', children }) {
  const primaryInstrument = musician.instruments[0]
  const serial = (musician.id || '000000').replace(/-/g, '').slice(0, 6).toUpperCase()

  return (
    <div className={`ticket-card ${className}`}>
      <div className={`ticket-card__row ${bodyClassName}`} style={{ display: 'flex', flex: 1 }}>
        <div className="ticket-card__main">
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 4 }}>
            <AvatarCircle url={musician.avatarUrl} name={musician.name} swatch={musician.swatch} size={52} />
            <div>
              <div className="ticket-card__name" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                {musician.name}
                {musician.isVerified && (
                  <ShieldCheck size={18} color="var(--amber)" fill="rgba(0,0,0,0.5)" />
                )}
              </div>
              <div className="ticket-card__meta" style={{ marginBottom: 0, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                <span>{musician.location} &middot; {musician.experience}</span>
                <span style={{
                  fontSize: 10,
                  fontWeight: 800,
                  padding: '1px 7px',
                  borderRadius: 8,
                  background: 'rgba(242, 169, 59, 0.2)',
                  color: 'var(--amber)',
                  border: '1px solid rgba(242, 169, 59, 0.4)',
                  textTransform: 'uppercase'
                }}>
                  {musician.accountType || 'Band Member'}
                </span>
              </div>
            </div>
          </div>

          <div className="tag-row" style={{ marginTop: 10 }}>
            {musician.instruments.map((i) => (
              <span key={i} className="tag-pill instrument">
                {i}
              </span>
            ))}
            {musician.genres.map((g) => (
              <span key={g} className="tag-pill genre">
                {g}
              </span>
            ))}
          </div>

          <p className="ticket-card__bio">{musician.bio}</p>

          <span className="looking-for">Looking for: {musician.lookingFor}</span>

          <SocialLinks musician={musician} />

          {children}
        </div>

        <div className="ticket-card__stub" style={{ background: musician.swatch + '33' }}>
          <div className="ticket-card__stub-divider" />
          <span className="ticket-card__stub-label">{primaryInstrument}</span>
        </div>
      </div>

      <div className="ticket-card__footer">
        <div className="stub-barcode">
          {barcodeWidths(musician.id).map((w, i) => (
            <span key={i} style={{ width: w }} />
          ))}
        </div>
        <span className="ticket-card__serial">NO. {serial}</span>
      </div>
    </div>
  )
}
