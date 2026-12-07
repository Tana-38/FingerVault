// Scroll-driven intro at the top of the homepage, played on every refresh:
// a man walks up to a fingerprint-patterned door, touches the handle, the
// scan ripples out, the door swings open and he walks into the light. The
// door shuts behind him, the camera swings round to look at it at an angle,
// and then the door shrinks into the top-left corner, where it becomes the
// site's logo (LogoMark.tsx) as the wall fades and the hero slides in
// underneath. The nav bar fades in with it (the --nav-in and --logo-in
// variables, read by theme.css).
//
// The drawing (big SVG paths) lives in door-scene.html and the styles in
// door-scene.css. Everything is driven by how far the section has been
// scrolled (p goes 0 -> 1).
//
// Once the door has landed, the scene is taken out of the page and the hero
// becomes the top: scrolling back up stops there. Only a refresh brings the
// intro back. With "reduce motion" turned on the scene is skipped.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ScrollTrigger } from 'gsap/ScrollTrigger'
import { jumpTo } from './motion'
import markup from './door-scene.html?raw'
import './door-scene.css'

/* ---------- helpers ---------- */
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const seg = (p: number, [a, b]: readonly [number, number]) => clamp((p - a) / (b - a))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const mix = (a: string, b: string, t: number) => {
  const A = hex(a), B = hex(b)
  return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`
}

/* ---------- colours (site palette, theme.css) ---------- */
const WALL = '#f7f0df'       // sand (matches --wall in door-scene.css)
const WALL_OPEN = '#f4e6dc'  // a touch of hibiscus once the door is open
const FLOOR = '#ebdfc4'      // matches --floor
const FLOOR_OPEN = '#ead8cc'
const MAN = '#2b2823'        // charcoal silhouette
const MAN_BACKLIT = '#1f1d19'
const MAN_LIGHT = '#fffaf0'  // what he dissolves into

const TITLE_GROW = 0.3       // title scale goes 1 -> 1.3 while he walks up
const TITLE_GROW_STEP = 0.08 // and a little more as he steps into the doorway

/* ---------- scene geometry (in % of the square scene) ---------- */
const HORIZON = 48.7                                     // where the floor would vanish
const heightAt = (feetY: number) => 1.27 * (feetY - HORIZON) // farther = smaller
const START = { x: 22, y: 99 }                           // man starts bottom-left
const AT_HANDLE = { x: 54, y: 77 }                       // stands beside the handle
const IN_DOOR = { x: 50, y: 75.6 }                       // stands in the doorway
const STANDING = 2                                       // walk frame used when standing still

/* ---------- timeline (fractions of the scroll) ---------- */
const T = {
  hint: [0.0, 0.04],
  walk: [0.03, 0.3],   // walks up to the handle
  scan: [0.3, 0.38],   // scan rings ripple out from the handle
  open: [0.38, 0.5],   // door swings open, light floods out
  light: [0.38, 0.45], // the opening behind the door lights up
  back: [0.4, 0.52],   // man turns into a back-lit silhouette
  step: [0.48, 0.56],  // steps into the doorway
  leave: [0.55, 0.64], // walks on into the light
  shadowOff: [0.55, 0.6],
  dissolve: [0.58, 0.64],
  vanish: [0.62, 0.66],
  close: [0.64, 0.74], // the door shuts behind him
  zoom: [0.6, 0.76],   // camera swings round and leans in on the door
  fly: [0.78, 1.0],    // door shrinks into the logo spot; the last screen of scroll
  nav: [0.9, 1.0],     // nav bar fades in
} as const

const ZOOM = 2.1     // how far the camera leans in
const TURN = 24      // degrees the camera swings round the door
// The door inside LogoMark's 1000 x 1316 box (75..925 wide, 50..1291 tall).
const LOGO_DOOR = { x: 0.075, w: 0.85, y: 50 / 1316, h: 1241 / 1316 }
// The door inside the scene, in % of the scene (see .ds-door).
const DOOR = { x: 32.25, y: 26, w: 35.55, h: 50 }

// True once the door has landed as the logo. A plain variable, not
// localStorage, so it lasts until the page is refreshed and no longer.
let doorPlayed = false

const css = document.documentElement.style
const setNav = (navIn: number, logoIn: number) => {
  css.setProperty('--nav-in', navIn.toFixed(3))
  css.setProperty('--logo-in', String(logoIn))
}

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export default function DoorScene() {
  const host = useRef<HTMLDivElement>(null)
  const [gone, setGone] = useState(reducedMotion() || doorPlayed)
  // The hero and where it sat on screen just before the scene was removed,
  // so it can be put back in the same spot.
  const keep = useRef<{ el: Element; top: number } | null>(null)

  useLayoutEffect(() => {
    if (!gone) return
    setNav(1, 1)
    const k = keep.current
    if (!k) return
    keep.current = null
    jumpTo(Math.max(0, window.scrollY + k.el.getBoundingClientRect().top - k.top))
    ScrollTrigger.refresh() // everything below moved up by the scene's height
  }, [gone])

  useEffect(() => {
    if (gone) return
    const root = host.current?.querySelector<HTMLElement>('.ds')
    if (!root) return
    const q = <E extends Element = HTMLElement>(sel: string) => root.querySelector<E>(sel)!

    const sticky = q('.ds-sticky')
    const scene = q('.ds-scene')
    const man = q<SVGSVGElement>('.ds-man')
    const manPaths = man.querySelectorAll('path')
    const shadow = q<SVGSVGElement>('.ds-shadow')
    const shadowPaths = shadow.querySelectorAll('path')
    const contact = q('.ds-contact')
    const door = q('.ds-door')
    const floor = q('.ds-floor')
    const leaf = q('.ds-leaf')
    const leafWrap = q('.ds-leafwrap')
    const leafShade = q<SVGPathElement>('.ds-leafshade')
    const opening = q<SVGSVGElement>('.ds-opening')
    const beam = q('.ds-beam')
    const glow = q('.ds-glow')
    const hint = q('.ds-hint')
    const rings = root.querySelectorAll<SVGCircleElement>('.ds-ring')
    const handleGlow = q<SVGCircleElement>('.ds-handle-glow')
    const tint = q('.ds-tint')
    const titleWrap = q<SVGGElement>('.ds-titlewrap')

    let u = 1
    let frame = -1
    let sawStart = false
    // Where the camera ends up: door centre on screen at rest, the lean-in
    // offset, and the move and scale that put the door on the logo.
    let rest = { x: 0, y: 0 }
    let lean = { x: 0, y: 0 }
    let land = { x: 0, y: 0, s: 1 }

    function layout() {
      const vw = sticky.clientWidth, vh = sticky.clientHeight
      const S = Math.min(vh, vw * 1.25)
      u = S / 100
      const left = (vw - S) / 2, top = (vh - S) / 2
      scene.style.width = scene.style.height = S + 'px'
      scene.style.left = left + 'px'
      scene.style.top = top + 'px'
      const ox = (DOOR.x + DOOR.w / 2) * u, oy = (DOOR.y + DOOR.h / 2) * u
      scene.style.transformOrigin = `${ox}px ${oy}px`
      rest = { x: left + ox, y: top + oy }
      lean = { x: vw / 2 - rest.x, y: vh / 2 - rest.y }
      const logo = document.querySelector('.site-nav .logo-mark')?.getBoundingClientRect()
      if (logo) {
        land = {
          x: logo.left + logo.width * (LOGO_DOOR.x + LOGO_DOOR.w / 2) - rest.x,
          y: logo.top + logo.height * (LOGO_DOOR.y + LOGO_DOOR.h / 2) - rest.y,
          s: (logo.width * LOGO_DOOR.w) / (DOOR.w * u),
        }
      }
      for (const el of [man, shadow]) {
        el.style.width = 44 * u + 'px'
        el.style.height = 100 * u + 'px'
      }
      leafWrap.style.perspective = 3 * S + 'px'
    }

    function setFrame(i: number) {
      if (i === frame) return
      frame = i
      manPaths.forEach((p, k) => p.classList.toggle('on', k === i))
      shadowPaths.forEach((p, k) => p.classList.toggle('on', k === i))
    }

    function progress() {
      const r = root!.getBoundingClientRect()
      const total = root!.offsetHeight - sticky.clientHeight
      return total > 0 ? clamp(-r.top / total) : 0
    }

    function render() {
      const p = progress()

      /* 1. walk to the handle, 2. step into the doorway, 3. walk into the light */
      const w = easeInOut(seg(p, T.walk))
      const s = easeInOut(seg(p, T.step))
      const l = easeInOut(seg(p, T.leave))
      let x = lerp(START.x, AT_HANDLE.x, w)
      let y = lerp(START.y, AT_HANDLE.y, w)
      x = lerp(x, IN_DOOR.x, s)
      y = lerp(y, IN_DOOR.y, s)
      y -= l * 4
      const phase = w * 22 + s * 4 + l * 4 // which walk frame we are on
      const moving = (w > 0 && w < 1) || (s > 0 && s < 1) || (l > 0 && l < 1)
      setFrame(moving ? Math.floor(phase) % 4 : w === 0 ? 0 : STANDING)
      const h = heightAt(y) * (1 - l * 0.3)
      const bob = moving ? Math.abs(Math.sin((phase * Math.PI) / 2)) * 0.012 * h : 0
      man.style.transform = `translate(${(x - 22) * u}px, ${(y - 100 - bob) * u}px) scale(${h / 100})`

      /* the title over the door grows as he comes up to it (scaled around the
         door's arch centre, 500,450 in door units, so it stays arched over it) */
      const ts = 1 + TITLE_GROW * w + TITLE_GROW_STEP * s
      titleWrap.setAttribute('transform', `translate(500 450) scale(${ts.toFixed(4)}) translate(-500 -450)`)

      /* contact shadow under the feet */
      contact.style.transform = `translate(${(x - 5) * u}px, ${(y - 1) * u}px) scale(${h / 40}, ${h / 40})`

      /* fingerprint scan: rings ripple out from the handle */
      const sc = seg(p, T.scan)
      const o = easeInOut(seg(p, T.open))
      rings.forEach((ring, i) => {
        const t = clamp(sc * 1.6 - i * 0.25)
        ring.setAttribute('r', (52 + easeOut(t) * 260).toFixed(1))
        ring.style.opacity = String(t > 0 && t < 1 ? 1 - t : 0)
      })
      handleGlow.style.opacity = Math.sin(clamp(sc * 1.2) * Math.PI).toFixed(3)

      /* door swings open, inward */
      const shut = easeInOut(seg(p, T.close))
      const swing = o * (1 - shut)
      leaf.style.transform = `rotateY(${swing * 74}deg)`
      leafShade.style.opacity = (swing * 0.6).toFixed(3) // soft shade on the door's inside face
      opening.style.opacity = String(seg(p, T.light) * (1 - shut))
      glow.style.opacity = String(swing)
      beam.style.opacity = String(swing)

      /* faint sage while he walks, gone once the door is open */
      tint.style.opacity = String(1 - o)
      root!.style.setProperty('--tint', String(1 - o))

      /* room dims a little, man becomes a back-lit silhouette */
      root!.style.setProperty('--wall', mix(WALL, WALL_OPEN, o))
      root!.style.setProperty('--floor', mix(FLOOR, FLOOR_OPEN, o))
      const back = seg(p, T.back)
      const fade = seg(p, T.dissolve) // dissolves into the light
      man.style.fill = fade > 0 ? mix(MAN_BACKLIT, MAN_LIGHT, fade) : mix(MAN, MAN_BACKLIT, back)
      man.style.opacity = String(1 - seg(p, T.vanish))
      const rim = back * (1 - fade) + fade * 2
      man.style.filter = back > 0
        ? `drop-shadow(0 0 ${(rim * 0.9 * u).toFixed(1)}px rgba(255,250,240,${Math.min(0.9, rim * 0.55).toFixed(2)}))`
        : 'none'
      contact.style.opacity = String((1 - o) * (1 - l))

      /* long shadow cast toward the viewer */
      shadow.style.transform = `translate(${(x - 22) * u}px, ${(y - 76) * u}px) skewX(-16deg) scale(${(h / 100) * 1.3}, ${(h / 100) * 1.25})`
      shadow.style.opacity = String(0.3 * (1 - seg(p, T.shadowOff)))

      /* lean in on the door at an angle, then fly it onto the logo */
      const z = easeInOut(seg(p, T.zoom))
      const f = easeInOut(seg(p, T.fly))
      const scale = Math.exp(lerp(z * Math.log(ZOOM), Math.log(land.s), f))
      const tx = lerp(lean.x * z, land.x, f), ty = lerp(lean.y * z, land.y, f)
      const turn = Math.sin(z * Math.PI * 0.5) * (1 - f)
      scene.style.transform = `translate(${tx}px, ${ty}px) rotateY(${-TURN * turn}deg) rotateX(${6 * turn}deg) scale(${scale})`

      /* everything but the door fades, so the hero shows through */
      const room = 1 - f
      sticky.style.background = f > 0 ? `rgba(247, 240, 223, ${room.toFixed(3)})` : ''
      // The floor would show as a tilted slab while the camera turns, so it goes first.
      floor.style.opacity = String(1 - clamp(z * 1.4))
      for (const el of [tint, glow, beam, contact]) el.style.opacity = String(Number(el.style.opacity) * room)
      titleWrap.style.opacity = String(1 - clamp(f * 3))
      const landed = p >= 0.998
      door.style.visibility = landed ? 'hidden' : ''
      setNav(seg(p, T.nav), landed ? 1 : 0)
      if (p < 0.5) sawStart = true
      // only a reader who scrolled through lands it, not a restored scroll position
      if (p >= 1 && sawStart && !doorPlayed) finish()

      hint.style.opacity = String(1 - seg(p, T.hint))
    }

    /** The door is the logo now: take the scene out, keeping the hero in place. */
    function finish() {
      doorPlayed = true
      const next = host.current?.nextElementSibling
      if (next) keep.current = { el: next, top: next.getBoundingClientRect().top }
      setGone(true)
    }

    let queued = 0
    const onScroll = () => {
      if (queued) return
      queued = requestAnimationFrame(() => {
        queued = 0
        render()
      })
    }
    const onResize = () => {
      layout()
      render()
    }

    jumpTo(0) // a refresh always starts the intro from the top
    layout()
    render()
    document.fonts?.ready.then(onResize) // the logo moves once its font arrives
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
      if (queued) cancelAnimationFrame(queued)
      setNav(1, 1) // leaving the page mid-intro: other pages show the full nav
    }
  }, [gone])

  if (gone) return null
  return <div ref={host} className="ds-host" dangerouslySetInnerHTML={{ __html: markup }} />
}
