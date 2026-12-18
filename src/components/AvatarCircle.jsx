import { useState } from 'react'

export default function AvatarCircle({ url, name, swatch, size = 46, style }) {
  const [imgError, setImgError] = useState(false)
  const initial = name ? name.charAt(0).toUpperCase() : '?'

  if (url && !imgError) {
    return (
      <img
        src={url}
        alt={name || 'Profile photo'}
        onError={() => setImgError(true)}
        style={{
          width: size,
          height: size,
          borderRadius: '50%',
          objectFit: 'cover',
          flexShrink: 0,
          ...style
        }}
      />
    )
  }

  return (
    <div
      className="avatar"
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.38),
        background: swatch || 'var(--bg-elevated)',
        ...style
      }}
    >
      {initial}
    </div>
  )
}
