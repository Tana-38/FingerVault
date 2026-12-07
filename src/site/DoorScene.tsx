// Scroll-driven intro at the top of the homepage: a man walks up to a
// fingerprint-patterned door, touches the handle, the scan ripples out, the
// door swings open and the camera pushes into the light, which fades into the
// hero below. Colours follow the site palette (cream, blush, wine); the room
// only dims a little when the door opens, so it stays light throughout.
// A very faint sage tint sits on the room while he walks and fades out as the
// door opens. The "fingervault" title over the door grows as he walks up.
//
// The drawing (big SVG paths) lives in door-scene.html and the styles in
// door-scene.css, both copied unchanged from the original scene apart from
// the cream end colour and the top-bar offset. This file is the original
// door-scene.js ported into a React effect. Everything is driven by how far
// the section has been scrolled (p goes 0 -> 1); nothing animates on a timer.
//
// Once the man has walked through the door (scrolling down), the page glides
// the rest of the way to the hero on its own, playing the zoom and white-out
// on the way. Scrolling up, touching the screen or pressing a key stops the
// glide, so it never fights the reader.
//
// The scene plays once. When the glide ends (or the reader scrolls past the
// scene), it is taken out of the page and the site starts at the hero, even
// after visiting other pages and coming back. Refreshing the page brings the
// man and the door back.
//
// With "reduce motion" turned on, the scene is skipped entirely, like the
// other moving parts of the site.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import markup from './door-scene.html?raw'
import './door-scene.css'

/* ---------- helpers ---------- */
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v))
const seg = (p: number, [a, b]: readonly [number, number]) => clamp((p - a) / (b - a))
const lerp = (a: number, b: number, t: number) => a + (b - a) * t
const easeInOut = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2)
const easeOut = (t: number) => 1 - Math.pow(1 - t, 3)
const easeIn = (t: number) => t * t * t
const hex = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))
const mix = (a: string, b: string, t: number) => {
  const A = hex(a), B = hex(b)
  return `rgb(${A.map((v, i) => Math.round(lerp(v, B[i], t))).join(',')})`
}

/* ---------- colours (site palette, theme.css) ---------- */
const WALL = '#fef8ea'       // cream (matches --wall in door-scene.css)
const WALL_OPEN = '#f7e4dd'  // soft blush once the door is open
const FLOOR = '#f1e5d3'      // warm sand (matches --floor)
const FLOOR_OPEN = '#ecd6cc'
const MAN = '#4a1822'        // wine-deep silhouette
const MAN_BACKLIT = '#2f1d1f'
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
  walk: [0.03, 0.36],  // walks up to the handle
  scan: [0.36, 0.46],  // scan rings ripple out from the handle
  open: [0.46, 0.62],  // door swings open, light floods out
  light: [0.46, 0.54], // the opening behind the door lights up
  back: [0.49, 0.66],  // man turns into a back-lit silhouette
  step: [0.6, 0.72],   // steps into the doorway
  leave: [0.78, 0.9],  // walks on into the light
  shadowOff: [0.78, 0.84],
  dissolve: [0.84, 0.92],
  vanish: [0.9, 0.93],
  zoom: [0.87, 0.98],  // camera pushes into the light
  white: [0.93, 1.0],
} as const

/* ---------- auto-glide to the hero ---------- */
const GLIDE_AT = 0.86   // he is through the door: glide from here when scrolling down
const GLIDE_RESET = 0.8 // scroll back above this before the glide can run again
const GLIDE_MS = 1800

// True once the man has gone through the door. A plain variable, not
// localStorage, so it lasts until the page is refreshed and no longer.
let doorPlayed = false

function reducedMotion(): boolean {
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches
}

export default function DoorScene() {
  const host = useRef<HTMLDivElement>(null)
  const skip = reducedMotion()
  const [gone, setGone] = useState(doorPlayed)
  // The section after the scene (the hero) and where it sat on screen just
  // before the scene was removed, so it can be put back in the same spot.
  const keep = useRef<{ el: Element; top: number } | null>(null)

  useLayoutEffect(() => {
    const k = keep.current
    if (!gone || !k) return
    keep.current = null
    const moved = k.el.getBoundingClientRect().top - k.top
    window.scrollTo({ top: Math.max(0, window.scrollY + moved), behavior: 'instant' })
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
    const leaf = q('.ds-leaf')
    const leafWrap = q('.ds-leafwrap')
    const leafShade = q<SVGPathElement>('.ds-leafshade')
    const opening = q<SVGSVGElement>('.ds-opening')
    const beam = q('.ds-beam')
    const glow = q('.ds-glow')
    const white = q('.ds-white')
    const hint = q('.ds-hint')
    const rings = root.querySelectorAll<SVGCircleElement>('.ds-ring')
    const handleGlow = q<SVGCircleElement>('.ds-handle-glow')
    const tint = q('.ds-tint')
    const titleWrap = q<SVGGElement>('.ds-titlewrap')
    const nav = document.querySelector<HTMLElement>('.site-nav')

    let u = 1
    let frame = -1
    let navH = 0

    function layout() {
      // Sit just below the sticky top bar.
      navH = nav?.offsetHeight ?? 0
      root!.style.setProperty('--ds-top', `${navH}px`)

      const vw = sticky.clientWidth, vh = sticky.clientHeight
      const S = Math.min(vh, vw * 1.25)
      u = S / 100
      scene.style.width = scene.style.height = S + 'px'
      scene.style.left = (vw - S) / 2 + 'px'
      scene.style.top = (vh - S) / 2 + 'px'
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
      return clamp(-(r.top - navH) / total)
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
      leaf.style.transform = `rotateY(${o * 74}deg)`
      leafShade.style.opacity = (o * 0.6).toFixed(3) // soft wine shade on the door's inside face
      opening.style.opacity = String(seg(p, T.light))
      glow.style.opacity = String(o)
      beam.style.opacity = String(o)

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

      /* zoom into the light and fade to white */
      const z = easeInOut(seg(p, T.zoom))
      scene.style.transform = `scale(${1 + z * 9})`
      white.style.opacity = String(easeIn(seg(p, T.white)))

      hint.style.opacity = String(1 - seg(p, T.hint))
    }

    /* ---------- auto-glide: carry the reader from the door to the hero ---------- */
    let glideFrame = 0
    let glideArmed = true
    let lastY = window.scrollY

    /** He is through: remove the scene for good, keeping the hero where it is. */
    function finish() {
      if (doorPlayed) return
      doorPlayed = true
      stopGlide()
      const next = host.current?.nextElementSibling
      if (next) keep.current = { el: next, top: next.getBoundingClientRect().top }
      setGone(true)
    }

    function stopGlide() {
      if (glideFrame) cancelAnimationFrame(glideFrame)
      glideFrame = 0
    }

    function startGlide() {
      glideArmed = false
      const from = window.scrollY
      // The hero starts right after the scene; stop with it just under the top bar.
      const to = root!.getBoundingClientRect().bottom + window.scrollY - navH
      if (to <= from) return
      const t0 = performance.now()
      const step = (now: number) => {
        const t = clamp((now - t0) / GLIDE_MS)
        // 'instant' so the page's smooth scrolling doesn't smooth every frame again.
        window.scrollTo({ top: lerp(from, to, easeInOut(t)), behavior: 'instant' })
        glideFrame = t < 1 ? requestAnimationFrame(step) : 0
        if (t >= 1) finish()
      }
      glideFrame = requestAnimationFrame(step)
    }

    function checkGlide() {
      const y = window.scrollY
      const goingDown = y > lastY
      lastY = y
      if (glideFrame) return
      const p = progress()
      if (p < GLIDE_RESET) glideArmed = true
      else if (glideArmed && goingDown && p >= GLIDE_AT && p < 1) startGlide()
    }

    // While gliding: more scrolling down is absorbed, scrolling up or any
    // touch / key hands control back to the reader.
    const onWheel = (e: WheelEvent) => {
      if (!glideFrame) return
      if (e.deltaY > 0) e.preventDefault()
      else stopGlide()
    }
    const onTakeOver = () => stopGlide()

    let queued = 0
    const onScroll = () => {
      if (queued) return
      queued = requestAnimationFrame(() => {
        queued = 0
        render()
        checkGlide()
        // Scrolled right past the scene without the glide: it has played too.
        if (root!.getBoundingClientRect().bottom <= navH + 1) finish()
      })
    }
    const onResize = () => {
      layout()
      render()
    }

    layout()
    render()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', onResize)
    window.addEventListener('wheel', onWheel, { passive: false })
    window.addEventListener('touchstart', onTakeOver, { passive: true })
    window.addEventListener('keydown', onTakeOver)
    return () => {
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', onResize)
      window.removeEventListener('wheel', onWheel)
      window.removeEventListener('touchstart', onTakeOver)
      window.removeEventListener('keydown', onTakeOver)
      if (queued) cancelAnimationFrame(queued)
      stopGlide()
    }
  }, [gone])

  if (skip || gone) return null
  return <div ref={host} className="ds-host" dangerouslySetInnerHTML={{ __html: markup }} />
}
