// The tools FingerVault is built with, for the tools grid (Tools.tsx) and the
// belt in the feature grid (Bento.tsx). Brand logos come from simple-icons;
// the few tools without one get a small drawn icon.
import {
  siArduino, siCplusplus, siEspressif, siReact, siTypescript, siVite, siPython,
  siNumpy, siNextdotjs, siGreensock, siVitest, siOverleaf, siGithub,
} from 'simple-icons'

export type Tool = { name: string; note: string; path: string; color: string }

const brand = (icon: { path: string; hex: string }, name: string, note: string): Tool => ({
  name, note, path: icon.path, color: `#${icon.hex}`,
})

// 24 x 24 drawings for the tools with no brand logo.
const SENSOR = 'M12 3a8 8 0 0 0-8 8v6h2v-6a6 6 0 0 1 12 0v6h2v-6a8 8 0 0 0-8-8Zm0 4a4 4 0 0 0-4 4v8h2v-8a2 2 0 0 1 4 0v5h2v-5a4 4 0 0 0-4-4Zm-1 4h2v10h-2z'
const CHIP = 'M7 4h10a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1Zm-4 2h2v2H3zm0 4h2v2H3zm0 4h2v2H3zm16-8h2v2h-2zm0 4h2v2h-2zm0 4h2v2h-2zM10 6a2 2 0 0 0 4 0z'
const SERIAL = 'M9 2h6v5h2v6a5 5 0 0 1-4 4.9V22h-2v-4.1A5 5 0 0 1 7 13V7h2zm2 2v3h2V4z'
const WAVE = 'M2 14c3-6 5-6 8 0s5 6 8 0 3-4 4-4v3c-1 0-2 1-4 4-3 5-6 5-9 0s-5-5-7 0z'
const STORE = 'M4 6h16l-2 6H6zm2 8h12v6H6zm3 2v2h6v-2z'

export const TOOLS: Tool[] = [
  brand(siArduino, 'Arduino Uno', 'the board'),
  { name: 'R307 sensor', note: 'reads the finger', path: SENSOR, color: '#e0718b' },
  { name: '74HC chips', note: 'decoder and mux', path: CHIP, color: '#2b2823' },
  brand(siCplusplus, 'C++', 'the firmware'),
  brand(siEspressif, 'ESP32', 'the next kiosk'),
  { name: 'Web Serial', note: 'board to browser', path: SERIAL, color: '#2f5fc4' },
  brand(siReact, 'React', 'the screens'),
  brand(siTypescript, 'TypeScript', 'every line typed'),
  brand(siVite, 'Vite', 'builds the site'),
  { name: 'Zustand', note: 'live state', path: STORE, color: '#6f6758' },
  brand(siGreensock, 'GSAP', 'the motion'),
  { name: 'Lenis', note: 'smooth scroll', path: WAVE, color: '#2b2823' },
  brand(siVitest, 'Vitest', 'the tests'),
  brand(siPython, 'Python', 'the experiments'),
  brand(siNumpy, 'NumPy', 'the numbers'),
  brand(siNextdotjs, 'Next.js', 'paper prototype'),
  brand(siOverleaf, 'Overleaf', 'the paper'),
  brand(siGithub, 'GitHub', 'where it lives'),
]

