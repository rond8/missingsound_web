// Spotify wordless glyph used for attribution links.
export default function SpotifyIcon({ size = 16, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      className={className}
    >
      <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm4.63 14.43a.78.78 0 0 1-1.07.26c-2.94-1.8-6.64-2.2-11-1.2a.78.78 0 1 1-.35-1.52c4.77-1.09 8.86-.63 12.16 1.39.37.22.49.7.26 1.07Zm1.24-2.76a.97.97 0 0 1-1.34.32c-3.37-2.07-8.5-2.67-12.48-1.46a.97.97 0 1 1-.57-1.86c4.55-1.38 10.2-.72 14.08 1.66.45.28.6.88.31 1.34Zm.11-2.87C14.06 8.6 7.66 8.38 4.2 9.43a1.17 1.17 0 1 1-.68-2.24c3.96-1.2 11.04-.97 15.4 1.62a1.17 1.17 0 1 1-1.2 2Z" />
    </svg>
  )
}
