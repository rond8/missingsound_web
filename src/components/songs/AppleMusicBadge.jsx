/**
 * Apple Music / iTunes Store attribution icon.
 */
export default function AppleMusicBadge({ size = 14 }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <rect width="24" height="24" rx="6" fill="url(#am-grad)" />
      <path
        d="M16.5 6.2L9.8 7.55C9.35 7.64 9 8.04 9 8.5V15.1C8.62 14.88 8.15 14.78 7.64 14.88C6.57 15.09 5.83 16.05 6.03 17.03C6.23 18.01 7.26 18.63 8.33 18.42C9.29 18.23 9.96 17.44 10 16.55V10.65L15.5 9.54V13.85C15.12 13.63 14.65 13.53 14.14 13.63C13.07 13.84 12.33 14.8 12.53 15.78C12.73 16.76 13.76 17.38 14.83 17.17C15.81 16.98 16.5 16.16 16.5 15.22V6.2Z"
        fill="#FFFFFF"
      />
      <defs>
        <linearGradient id="am-grad" x1="0" y1="0" x2="24" y2="24" gradientUnits="userSpaceOnUse">
          <stop stopColor="#FA233B" />
          <stop offset="1" stopColor="#FB5C74" />
        </linearGradient>
      </defs>
    </svg>
  )
}
