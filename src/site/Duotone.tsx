// Shows any black-and-white (or one-colour) picture in two theme colours.
// How it works (all in theme.css, .duotone):
//   1. the box is painted the DARK colour
//   2. the picture is made grey and high-contrast, and "screened" on top:
//      black parts let the dark colour show, white parts stay white
//   3. a LIGHT colour layer is "multiplied" over everything:
//      white becomes the light colour, the dark colour stays dark
// So the original image files are never changed.
import type { CSSProperties } from 'react'

interface Props {
  src: string
  alt: string
  dark?: string   // CSS colour for the lines
  light?: string  // CSS colour for the background
  className?: string
}

export default function Duotone({ src, alt, dark = 'var(--wine)', light = 'var(--blush)', className = '' }: Props) {
  const colours = { '--dark': dark, '--light': light } as CSSProperties
  return (
    <div className={`duotone ${className}`} style={colours}>
      <img src={src} alt={alt} loading="lazy" />
    </div>
  )
}
