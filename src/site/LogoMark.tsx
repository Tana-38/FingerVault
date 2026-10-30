// The FingerVault logo: fingerprint arcs on a wine tile (same as favicon.svg).
export default function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
      <rect width="64" height="64" rx="14" fill="#680f1b" />
      <g fill="none" stroke="#ffd8d2" strokeWidth="3.2" strokeLinecap="round">
        <path d="M18 40c0-10 6-18 14-18s14 8 14 18" />
        <path d="M23 44c0-9 4-15 9-15s9 6 9 15" />
        <path d="M28 48c0-6 2-11 4-11s4 5 4 11" />
        <path d="M14 30c3-8 10-13 18-13s15 5 18 13" />
      </g>
    </svg>
  )
}
