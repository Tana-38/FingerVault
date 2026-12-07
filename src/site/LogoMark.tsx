// The FingerVault logo: the fingerprint door from the intro, closed.
// The intro (DoorScene.tsx) shrinks its door onto this exact spot, so keep
// the proportions in step with the door there (900 x 1266 drawing units).
export default function LogoMark({ height = 38 }: { height?: number }) {
  return (
    <svg className="logo-mark" height={height} width={(height * 900) / 1266} viewBox="0 0 1000 1316" aria-hidden="true">
      <path d="M75,1291L75,475A425,425 0 0 1 925,475L925,1291Z" fill="#fffdf7" stroke="var(--ink)" strokeWidth="50" />
      <g fill="none" stroke="var(--hibiscus)" strokeWidth="44" strokeLinecap="round">
        <path d="M260,1150V640a240,240 0 0 1 480,0v300" />
        <path d="M380,1150V650a120,120 0 0 1 240,0v200" />
        <path d="M500,1150V660" />
      </g>
      <circle cx="790" cy="760" r="48" fill="var(--ink)" />
    </svg>
  )
}
