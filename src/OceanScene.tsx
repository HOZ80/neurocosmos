// ═══════════════════════════════════════════════════════════════════════════
// Çocuk paneli: ÜNİTE SAYFASININ OKYANUS SAHNESİ (Öztuğ, 16 Aralık)
// Orman sahnesinin kardeşi: resim dosyası yok, her parça kodla
// çizilmiş SVG; aynı düz vektör tarzı (kontursuz, renk geçişli, katmanlı).
// Gündüz / gece haritayla aynı (KidsSky.tsx). Mevsim haritadaki gibi yalnızca
// suyun ışığını değiştirir (yaz sıcak, ilkbahar yeşilimsi, sonbahar soluk, kış
// soğuk mavi).
// Katmanlar: su + yüzey ışığı + ışık huzmeleri · uzak resif + uzak balık sürüsü
// · orta resif (mercanlar) + ikinci sürü · Öztuğ'un kabuk evi · kum zemin
// (deniz otu, deniz yıldızı) · ön çerçeve (yosun şeritleri, köşe kayaları).
// Uçuşanlar: gündüz kabarcık, gece parlayan plankton. Tablet eğilince / fare
// oynayınca katmanlar farklı hızda kayar (kendiliğinden kayma yok: buzlu cam).
// ═══════════════════════════════════════════════════════════════════════════
import { useEffect, useMemo, useRef } from 'react'
import type { CSSProperties } from 'react'
import { mix, rng, ridge, f1, areaPath, leafAt, grain } from './sceneKit'
import type { FSeason, FTime } from './sceneKit'

interface WaterPal { surf: string; mid: string; deep: string; glow: string; glowA: number; ray: number }
const WATER: Record<FSeason, WaterPal> = {
  yaz: { surf: '#a6e6ef', mid: '#2fa6c8', deep: '#0c5a88', glow: '#fff1c4', glowA: 0.85, ray: 0.3 },
  ilkbahar: { surf: '#b2eedb', mid: '#35b0a6', deep: '#0f6b78', glow: '#eaffd9', glowA: 0.7, ray: 0.26 },
  sonbahar: { surf: '#b3d3dc', mid: '#4b8ea6', deep: '#1c4f6c', glow: '#ffe6c8', glowA: 0.5, ray: 0.18 },
  kis: { surf: '#c2dcf2', mid: '#3c7fba', deep: '#103c76', glow: '#eaf3ff', glowA: 0.55, ray: 0.2 },
}
const NIGHT = '#05132c'

function palette(season: FSeason, time: FTime) {
  const W = WATER[season], night = time === 'gece'
  // gece: her renk lacivertle karışır; yüzey ışığı ay ışığına döner
  const n = (c: string, k = 0.62) => (night ? mix(c, NIGHT, k) : c)
  const v: Record<string, string> = {
    surf: night ? '#2a5585' : W.surf, mid: night ? '#0f305a' : W.mid, deep: night ? '#041431' : W.deep,
    glow: night ? '#bcd4ff' : W.glow, glowA: String(night ? 0.35 : W.glowA),
    ray: night ? '#cfe0ff' : '#ffffff', rayA: String(night ? 0.07 : W.ray),
    far: n(mix(W.mid, W.surf, 0.35), 0.6), far2: n(mix(W.mid, W.deep, 0.15), 0.6),
    reef: n(mix(W.deep, '#1d6f7e', 0.4), 0.6), reef2: n(mix(W.deep, '#0b3d55', 0.35), 0.6),
    coral1: n(mix('#f08f78', W.mid, 0.35)), coral2: n(mix('#f6c066', W.mid, 0.4)), coral3: n(mix('#c98bd6', W.mid, 0.4)), coral4: n(mix('#5fc7a8', W.mid, 0.35)),
    fishFar: n(mix(W.mid, W.surf, 0.55), 0.55), fishMid: n(mix('#ffb14e', W.mid, 0.3)),
    sand1: n(mix('#f3dcaa', W.surf, 0.25)), sand2: n(mix('#d8b47c', W.mid, 0.25)),
    grass: n(mix('#3f9a6e', W.mid, 0.3)), star: n('#f28a5c', 0.55),
    shell: n('#f7d2b2', 0.55), shellSh: n('#e2a586', 0.55), shellDk: n('#a8634c', 0.55),
    win: night ? '#ffd36a' : '#5a3a34', winA: night ? '.9' : '0',
    kelp1: n('#1f5f4c', 0.5), kelp2: n('#2f7a55', 0.5), fg: night ? mix('#0a2e3e', '#020818', 0.5) : '#0b3442',
    plank: night ? '1' : '0', bub: night ? '0' : '1',
  }
  return v
}

// Zemin çizgileri (orman sahnesiyle aynı yöntem: sinüs toplamı)
const RFAR = ridge(560, [[34, 0.0042, 0.6], [14, 0.013, 2.1], [6, 0.03, 1.2]])
const RMID = ridge(640, [[30, 0.0037, 2.2], [12, 0.011, 0.4]])
const RSAND = ridge(742, [[18, 0.0031, 1.4], [7, 0.012, 2.8]])

interface Built {
  rays: string[]
  farRocks: string; farFish: string
  midRocks: string; tubes: string; fans: string; brains: string; branch: [string, string, string]; midFish: string
  grass: string; stars: string; pebbles: string
  kelpL: { body: string; blades: string }[]; kelpR: { body: string; blades: string }[]
  cornerL: string; cornerR: string; fgCoral: [string, string]
}

// tek balık (dir 1: sağa bakar): gövde + kuyruk
const fish = (x: number, y: number, s: number, dir = 1) => {
  const L = 16 * s, H = 5.5 * s, T = 6 * s, d = dir
  return `M${f1(x)} ${f1(y)} Q${f1(x + d * L * 0.5)} ${f1(y - H)} ${f1(x + d * L)} ${f1(y)} Q${f1(x + d * L * 0.5)} ${f1(y + H)} ${f1(x)} ${f1(y)} Z M${f1(x + d * L * 0.08)} ${f1(y)} L${f1(x - d * T)} ${f1(y - T * 0.75)} L${f1(x - d * T * 0.7)} ${f1(y)} L${f1(x - d * T)} ${f1(y + T * 0.75)} Z `
}
// yuvarlak kaya / beyin mercanı (yarım kubbe)
const blob = (x: number, y: number, w: number, h: number) =>
  `M${f1(x - w)} ${f1(y + 4)} C${f1(x - w)} ${f1(y - h * 0.7)} ${f1(x - w * 0.45)} ${f1(y - h)} ${f1(x)} ${f1(y - h)} C${f1(x + w * 0.5)} ${f1(y - h)} ${f1(x + w)} ${f1(y - h * 0.6)} ${f1(x + w)} ${f1(y + 4)} Z `
// uzak kaya sütunu: tepesi dar, eteği geniş
const spire = (x: number, y: number, w: number, h: number, lean: number) =>
  `M${f1(x - w)} ${f1(y + 6)} C${f1(x - w * 0.7)} ${f1(y - h * 0.4)} ${f1(x - w * 0.45 + lean)} ${f1(y - h * 0.8)} ${f1(x - w * 0.25 + lean)} ${f1(y - h)} Q${f1(x + lean)} ${f1(y - h * 1.08)} ${f1(x + w * 0.3 + lean)} ${f1(y - h * 0.96)} C${f1(x + w * 0.5 + lean)} ${f1(y - h * 0.7)} ${f1(x + w * 0.75)} ${f1(y - h * 0.35)} ${f1(x + w)} ${f1(y + 6)} Z `
// boru mercan: ucu yuvarlak ince kapsül
const tube = (x: number, y: number, h: number, w: number) =>
  `M${f1(x - w)} ${f1(y + 4)} L${f1(x - w)} ${f1(y - h + w)} A${f1(w)} ${f1(w)} 0 0 1 ${f1(x + w)} ${f1(y - h + w)} L${f1(x + w)} ${f1(y + 4)} Z `
// yelpaze mercan: kısa sap + dalgalı kenarlı yelpaze
const fan = (x: number, y: number, r: number, tilt: number) => {
  const a0 = (-150 + tilt) * Math.PI / 180, a1 = (-30 + tilt) * Math.PI / 180, cy = y - r * 0.25
  let d = `M${f1(x - 3)} ${f1(y + 4)} L${f1(x - 3)} ${f1(cy)} `
  for (let i = 0; i <= 16; i++) {
    const a = a0 + (a1 - a0) * i / 16, rr = r * (0.9 + 0.1 * Math.cos(i * 2.2))
    d += `L${f1(x + Math.cos(a) * rr)} ${f1(cy + Math.sin(a) * rr)} `
  }
  return d + `L${f1(x + 3)} ${f1(cy)} L${f1(x + 3)} ${f1(y + 4)} Z `
}
// dallı mercan: kalın çizgiler (yuvarlak uçlu), üç kalınlık grubu
function branchCoral(x: number, y: number, h: number, r: () => number, out: [string, string, string]) {
  const grow = (x0: number, y0: number, ang: number, len: number, depth: number) => {
    const a = ang * Math.PI / 180, x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len
    const bend = (r() - 0.5) * len * 0.3
    out[Math.min(2, depth)] += `M${f1(x0)} ${f1(y0)} Q${f1((x0 + x1) / 2 + bend)} ${f1((y0 + y1) / 2)} ${f1(x1)} ${f1(y1)} `
    if (depth < 3) {
      const n = depth === 0 ? 3 : 2
      for (let i = 0; i < n; i++) grow(x1, y1, ang + (i - (n - 1) / 2) * (28 + r() * 14), len * (0.62 + r() * 0.12), depth + 1)
    }
  }
  grow(x, y + 4, -90 + (r() - 0.5) * 10, h * 0.42, 0)
}

function kelp(x0: number, h: number, amp: number, ph: number, w: number, r: () => number) {
  const N = 30, L: string[] = [], R: string[] = []
  let blades = ''
  for (let i = 0; i <= N; i++) {
    const t = i / N, y = 960 - h * t
    const x = x0 + Math.sin(t * 4.5 + ph) * amp * t
    const ww = w * (1 - t * 0.7)
    L.push(`${f1(x - ww)} ${f1(y)}`); R.unshift(`${f1(x + ww)} ${f1(y)}`)
    if (i > 2 && i < N && i % 2 === 0) {
      // yosun yaprağı: uzun, ince, yukarı doğru dalgalanan şerit
      const side = i % 4 === 0 ? 1 : -1
      blades += leafAt(x + side * ww * 0.4, y, side > 0 ? -62 - r() * 16 : -118 + r() * 16, (70 + r() * 40) * (1 - t * 0.4), 7 + r() * 2.5)
    }
  }
  return { body: `M${L.join(' L')} L${R.join(' L')} Z`, blades }
}

function build(): Built {
  const r = rng(23)
  // ışık huzmeleri: yüzeyden aşağı genişleyen, uçları suya karışan şeritler
  const rays: string[] = []
  for (const [x, w, lean] of [[260, 70, 120], [470, 40, 160], [640, 90, 190], [900, 55, 230], [1080, 80, 260], [1300, 45, 300]] as [number, number, number][]) {
    rays.push(`M${x - w * 0.5} -20 L${x + w * 0.5} -20 L${x + lean + w * 1.6} 820 L${x + lean - w * 1.1} 820 Z`)
  }
  let farRocks = '', farFish = '', midRocks = '', tubes = '', fans = '', brains = '', midFish = ''
  const branch: [string, string, string] = ['', '', '']
  // uzak: az ama büyük kaya sütunları
  for (const [x, w, h, lean] of [[90, 90, 250, 20], [330, 60, 160, -10], [610, 110, 300, 30], [930, 70, 190, -20], [1240, 120, 330, -30], [1500, 80, 210, 15]] as [number, number, number, number][]) {
    farRocks += spire(x, RFAR(x) + 10, w, h, lean)
  }
  for (let i = 0; i < 22; i++) farFish += fish(r() * 170, r() * 80, 0.55 + r() * 0.25)
  // orta resif: mercan öbekleri (kabuk evin yeri boş)
  for (let x = -60; x < 1680; x += 72 + r() * 50) {
    if (x > 1080 && x < 1310) continue
    const y = RMID(x) + 4
    if (r() < 0.45) midRocks += blob(x + (r() - 0.5) * 40, y + 8, 40 + r() * 36, 26 + r() * 26)
    const k = r()
    if (k < 0.3) branchCoral(x, y, 90 + r() * 70, r, branch)
    else if (k < 0.55) { for (let j = 0; j < 4 + Math.floor(r() * 4); j++) tubes += tube(x - 26 + j * 11 + r() * 5, y, 34 + r() * 62, 4.5 + r() * 2) }
    else if (k < 0.8) fans += fan(x, y, 50 + r() * 34, (r() - 0.5) * 30)
    else brains += blob(x, y, 30 + r() * 12, 26 + r() * 10)
    if (r() < 0.5) brains += blob(x + 34, y + 2, 14 + r() * 8, 12 + r() * 6)
  }
  for (let i = 0; i < 11; i++) midFish += fish(r() * 130, r() * 54, 1.3 + r() * 0.4, -1)
  // kum: deniz otu öbekleri, deniz yıldızı, çakıl
  let grass = '', stars = '', pebbles = ''
  for (const cx0 of [120, 300, 520, 700, 880, 1010, 1380, 1520]) {
    for (let j = 0; j < 9; j++) {
      const x = cx0 + (r() - 0.5) * 60, y = RSAND(x) + 10, h = 30 + r() * 50, lean = (r() - 0.5) * 34, w = 3 + r() * 3
      grass += `M${f1(x - w)} ${f1(y)} Q${f1(x + lean * 0.3)} ${f1(y - h * 0.6)} ${f1(x + lean)} ${f1(y - h)} Q${f1(x + lean * 0.2 + w * 0.5)} ${f1(y - h * 0.5)} ${f1(x + w)} ${f1(y)} Z `
    }
  }
  for (const [x, s] of [[430, 1], [870, 0.8], [1240, 1.1]] as [number, number][]) {
    const y = RSAND(x) + 30
    for (let k = 0; k < 5; k++) {
      const a = (-90 + k * 72) * Math.PI / 180, b = a + 0.63, R = 15 * s, q = 5.5 * s
      stars += (k === 0 ? 'M' : 'L') + `${f1(x + Math.cos(a) * R)} ${f1(y + Math.sin(a) * R)} L${f1(x + Math.cos(b) * q)} ${f1(y + Math.sin(b) * q)} `
    }
    stars += 'Z '
  }
  for (let i = 0; i < 16; i++) { const x = r() * 1600, y = RSAND(x) + 34 + r() * 60, w = 6 + r() * 12; pebbles += `M${f1(x - w)} ${f1(y)} a${f1(w)} ${f1(w * 0.55)} 0 1 0 ${f1(2 * w)} 0 a${f1(w)} ${f1(w * 0.55)} 0 1 0 ${f1(-2 * w)} 0 Z ` }
  // ön çerçeve: köşelerde sık yosun ormanı, kaya ve koyu mercan siluetleri
  const kelpL = [kelp(-30, 840, 46, 1.3, 17, r), kelp(40, 900, 56, 0.4, 19, r), kelp(110, 700, 44, 2.1, 16, r), kelp(170, 520, 34, 3.0, 13, r), kelp(250, 380, 26, 1.6, 11, r), kelp(-70, 620, 30, 2.6, 15, r)]
  const kelpR = [kelp(1630, 840, 46, 2.0, 17, r), kelp(1560, 900, 56, 2.6, 19, r), kelp(1490, 700, 44, 0.9, 16, r), kelp(1430, 520, 34, 0.2, 13, r), kelp(1350, 380, 26, 1.1, 11, r), kelp(1670, 620, 30, 0.5, 15, r)]
  const cornerL = blob(60, 930, 260, 170) + blob(300, 950, 130, 86)
  const cornerR = blob(1540, 930, 260, 170) + blob(1300, 950, 130, 86)
  const fgCoral: [string, string] = ['', '']
  const fgB: [string, string, string] = ['', '', '']
  branchCoral(330, 880, 170, r, fgB); branchCoral(1270, 880, 150, r, fgB)
  fgCoral[0] = fgB[0] + fgB[1]; fgCoral[1] = fgB[2]
  return { rays, farRocks, farFish, midRocks, tubes, fans, brains, branch, midFish, grass, stars, pebbles, kelpL, kelpR, cornerL, cornerR, fgCoral }
}

// calm: kart ekranları için durgun hâl — hiçbir şey kıpırdamaz (buzlu cam kutuların arkasında yavaşlama olmasın;
// Hatice 18 Ara: "donma, yavaşlama istemiyorum"); mevsim ve gece renkleri aynen
export function OceanScene({ season, time, cls = 'kf-bg', calm = false }: { season: FSeason; time: FTime; cls?: string; calm?: boolean }) {
  const B = useMemo(build, [])
  const vars = Object.fromEntries(Object.entries(palette(season, time)).map(([k, v]) => ['--' + k, v])) as CSSProperties
  const night = time === 'gece'
  const op = (v: string) => ({ opacity: `var(--${v})` }) as unknown as CSSProperties
  const fill = (v: string) => ({ fill: `var(--${v})` }) as CSSProperties

  // Derinlik: tablet eğilince / fare oynayınca katmanlar farklı hızda kayar
  const layers = useRef<(SVGSVGElement | null)[]>([])
  useEffect(() => {
    if (calm || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let tx = 0, ty = 0, cx = 0, cy = 0, raf = 0
    const onTilt = (e: DeviceOrientationEvent) => {
      if (e.gamma == null || e.beta == null) return
      tx = Math.max(-1, Math.min(1, e.gamma / 25)); ty = Math.max(-1, Math.min(1, (e.beta - 45) / 25))
    }
    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== 'mouse') return
      tx = (e.clientX / innerWidth - 0.5) * 2; ty = (e.clientY / innerHeight - 0.5) * 2
    }
    addEventListener('deviceorientation', onTilt); addEventListener('pointermove', onMove)
    const depth = [0.02, 0.1, 0.22, 0.36, 0.5, 1]
    const tick = () => {
      if (Math.abs(tx - cx) > 0.001 || Math.abs(ty - cy) > 0.001) {
        cx += (tx - cx) * 0.04; cy += (ty - cy) * 0.04
        layers.current.forEach((g, i) => { if (g) g.style.transform = `translate3d(${f1(-cx * depth[i] * 34)}px, ${f1(-cy * depth[i] * 14)}px, 0)` })
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => { cancelAnimationFrame(raf); removeEventListener('deviceorientation', onTilt); removeEventListener('pointermove', onMove) }
  }, [calm])

  // Uçuşanlar: gündüz yükselen kabarcıklar, gece parlayan plankton
  const cv = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    const c = cv.current; if (!c) return
    const ctx = c.getContext('2d'); if (!ctx) return
    if (calm) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let W = 0, H = 0, raf = 0
    const dpr = Math.min(2, devicePixelRatio || 1)
    const size = () => { W = c.clientWidth; H = c.clientHeight; c.width = W * dpr; c.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0) }
    size(); addEventListener('resize', size)
    const R = Math.random
    const n = night ? 34 : 30
    const P = Array.from({ length: n }, () => ({ x: R() * W, y: R() * H, s: R(), a: R() * 6.28, v: R() }))
    const draw = () => {
      ctx.clearRect(0, 0, W, H)
      for (const p of P) {
        if (night) {
          p.a += 0.012 + p.v * 0.015; p.x += Math.cos(p.a * 0.6) * 0.25; p.y -= 0.06 + p.s * 0.08
          const gl = 0.25 + 0.75 * Math.abs(Math.sin(p.a * 1.1))
          ctx.globalAlpha = gl
          const rad = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, 9)
          rad.addColorStop(0, 'rgba(170,255,240,1)'); rad.addColorStop(0.3, 'rgba(110,230,230,.5)'); rad.addColorStop(1, 'rgba(110,230,230,0)')
          ctx.fillStyle = rad; ctx.beginPath(); ctx.arc(p.x, p.y, 9, 0, 6.29); ctx.fill()
        } else {
          p.y -= 0.35 + p.s * 0.8; p.x += Math.sin((p.a += 0.03)) * 0.35
          const rr = 2 + p.s * 5
          ctx.globalAlpha = 0.35 + p.s * 0.35
          ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 1.3
          ctx.beginPath(); ctx.arc(p.x, p.y, rr, 0, 6.29); ctx.stroke()
          ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.beginPath(); ctx.arc(p.x - rr * 0.35, p.y - rr * 0.35, rr * 0.28, 0, 6.29); ctx.fill()
        }
        if (p.y < -20) { p.y = H + 20; p.x = R() * W }
        if (p.x > W + 20) p.x = -20
        if (p.x < -20) p.x = W + 20
      }
      ctx.globalAlpha = 1
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', size) }
  }, [night, calm])

  const L = (i: number) => (el: SVGSVGElement | null) => { layers.current[i] = el }
  const gr = grain()
  const houseY = RMID(1195)
  return (
    <div className={cls + ' os' + (calm ? ' os-calm' : '')} style={vars} aria-hidden="true">
      <style>{OS_CSS}</style>
      {/* 0 · SU, YÜZEY IŞIĞI, IŞIK HUZMELERİ */}
      <svg className="os-l" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" ref={L(0)}>
        <defs>
          <linearGradient id="osWater" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--surf)' }} /><stop offset=".45" style={{ stopColor: 'var(--mid)' }} /><stop offset="1" style={{ stopColor: 'var(--deep)' }} />
          </linearGradient>
          <radialGradient id="osGlow" cx=".5" cy=".5" r=".5">
            <stop offset="0" style={{ stopColor: 'var(--glow)' }} /><stop offset="1" style={{ stopColor: 'var(--glow)', stopOpacity: 0 }} />
          </radialGradient>
          <linearGradient id="osRay" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" style={{ stopColor: 'var(--ray)' }} /><stop offset=".7" style={{ stopColor: 'var(--ray)', stopOpacity: 0.25 }} /><stop offset="1" style={{ stopColor: 'var(--ray)', stopOpacity: 0 }} />
          </linearGradient>
          <linearGradient id="osFar" gradientUnits="userSpaceOnUse" x1="0" y1="500" x2="0" y2="700">
            <stop offset="0" style={{ stopColor: 'var(--far)' }} /><stop offset="1" style={{ stopColor: 'var(--mid)' }} />
          </linearGradient>
          <linearGradient id="osMid" gradientUnits="userSpaceOnUse" x1="0" y1="560" x2="0" y2="800">
            <stop offset="0" style={{ stopColor: 'var(--reef)' }} /><stop offset="1" style={{ stopColor: 'var(--far2)' }} />
          </linearGradient>
          <linearGradient id="osMidFade" gradientUnits="userSpaceOnUse" x1="0" y1="640" x2="0" y2="760">
            <stop offset="0" style={{ stopColor: 'var(--far2)', stopOpacity: 0 }} /><stop offset="1" style={{ stopColor: 'var(--far2)' }} />
          </linearGradient>
          <linearGradient id="osSand" gradientUnits="userSpaceOnUse" x1="0" y1="720" x2="0" y2="900">
            <stop offset="0" style={{ stopColor: 'var(--sand1)' }} /><stop offset="1" style={{ stopColor: 'var(--sand2)' }} />
          </linearGradient>
          <radialGradient id="osWin"><stop offset="0" stopColor="#ffd36a" stopOpacity=".9" /><stop offset="1" stopColor="#ffd36a" stopOpacity="0" /></radialGradient>
          <radialGradient id="osVig" cx=".5" cy=".45" r=".75"><stop offset=".6" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".3" /></radialGradient>
        </defs>
        <rect x="-120" y="-80" width="1840" height="1080" fill="url(#osWater)" />
        <ellipse cx="900" cy="-40" rx="700" ry="220" fill="url(#osGlow)" style={op('glowA')} className="os-o" />
        {/* yüzeyin alttan görünüşü: dalgalı açık bant */}
        <path className="os-surf" d="M-120 -80 L1720 -80 L1720 34 Q1640 52 1560 36 T1400 38 T1240 34 T1080 40 T920 34 T760 40 T600 34 T440 40 T280 34 T120 40 T-40 34 T-120 38 Z" style={{ fill: 'var(--glow)', opacity: 0.35 }} />
        <g fill="url(#osRay)" style={op('rayA')} className="os-o">
          {B.rays.map((d, i) => <path key={i} d={d} className="os-ray" style={{ animationDelay: `${-i * 1.7}s` }} />)}
        </g>
      </svg>

      {/* 1 · UZAK RESİF + UZAK BALIK SÜRÜSÜ */}
      <svg className="os-l" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" ref={L(1)}>
        <g className="os-school1"><path d={B.farFish} transform="translate(0 300)" className="os-c" style={fill('fishFar')} /></g>
        <path d={areaPath(RFAR)} fill="url(#osFar)" />
        <path d={B.farRocks} fill="url(#osFar)" />
      </svg>

      {/* 2 · ORTA RESİF, MERCANLAR, KABUK EV, İKİNCİ SÜRÜ */}
      <svg className="os-l" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" ref={L(2)}>
        <g className="os-school2"><path d={B.midFish} transform="translate(0 420)" className="os-c" style={fill('fishMid')} /></g>
        <g fill="url(#osMid)"><path d={areaPath(RMID)} /><path d={B.midRocks} /></g>
        <path d={B.fans} className="os-c" style={fill('coral3')} />
        <g fill="none" strokeLinecap="round" className="os-c" style={{ stroke: 'var(--coral1)' }}>
          <path d={B.branch[0]} strokeWidth="11" /><path d={B.branch[1]} strokeWidth="8" /><path d={B.branch[2]} strokeWidth="5.5" />
        </g>
        <path d={B.tubes} className="os-c" style={fill('coral2')} />
        <path d={B.brains} className="os-c" style={fill('coral4')} />
        <path d={areaPath(x => RMID(x) + 34, -160, 1760, 16, 1100)} fill="url(#osMidFade)" />
        {/* Öztuğ'un kabuk evi */}
        <g transform={`translate(1195 ${f1(houseY + 4)})`}>
          <circle cx="0" cy="-70" r="120" fill="url(#osWin)" style={op('winA')} className="os-o" />
          <path d="M-96 6 C-100 -30 -86 -58 -60 -66 L60 -66 C86 -58 100 -30 96 6 Z" className="os-c" style={fill('shell')} />
          <path d="M-96 6 C-98 -6 -97 -14 -95 -20 C-60 -8 60 -8 95 -20 C97 -14 98 -6 96 6 Z" className="os-c" style={fill('shellSh')} />
          <path d="M-66 -60 C-70 -92 -52 -112 -34 -118 L34 -118 C52 -112 70 -92 66 -60 Z" className="os-c" style={fill('shell')} />
          <path d="M-68 -64 C-40 -54 40 -54 68 -64 L66 -58 C40 -48 -40 -48 -66 -58 Z" className="os-c" style={fill('shellSh')} />
          <path d="M-38 -114 C-40 -140 -24 -156 -8 -160 L8 -160 C24 -156 40 -140 38 -114 Z" className="os-c" style={fill('shell')} />
          <path d="M-40 -116 C-20 -108 20 -108 40 -116 L38 -110 C20 -102 -20 -102 -38 -110 Z" className="os-c" style={fill('shellSh')} />
          <path d="M-10 -158 C-6 -178 2 -190 12 -196 C10 -184 12 -170 10 -158 Z" className="os-c" style={fill('shellSh')} />
          <path d="M-18 6 V-26 a18 18 0 0 1 36 0 V6 Z" className="os-c" style={fill('shellDk')} />
          <circle cx="-52" cy="-30" r="12" className="os-c" style={{ fill: 'var(--win)' }} />
          <circle cx="52" cy="-30" r="12" className="os-c" style={{ fill: 'var(--win)' }} />
          <circle cx="0" cy="-88" r="10" className="os-c" style={{ fill: 'var(--win)' }} />
          <g className="os-hbub" fill="none" stroke="#ffffff" strokeWidth="2.2" opacity=".8"><circle cx="8" cy="-198" r="5" /><circle cx="8" cy="-198" r="4" /><circle cx="8" cy="-198" r="6" /></g>
        </g>
      </svg>

      {/* 3 · KUM ZEMİN, DENİZ OTU, DENİZ YILDIZI */}
      <svg className="os-l" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" ref={L(3)}>
        <path d={B.grass} className="os-c os-gsway" style={{ ...fill('grass'), transformOrigin: '800px 760px' }} />
        <path d={areaPath(RSAND)} fill="url(#osSand)" />
        <path d={B.pebbles} className="os-c" style={{ fill: 'var(--sand2)' }} opacity=".7" />
        <path d={B.stars} className="os-c" style={fill('star')} />
      </svg>

      {/* 4 · ÖN ÇERÇEVE: köşe kayaları ve yosun şeritleri */}
      <svg className="os-l" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" ref={L(4)}>
        <g className="os-kl" style={{ transformOrigin: '100px 960px' }}>
          {B.kelpL.map((k, i) => <g key={i}><path d={k.body} className="os-c" style={fill(i % 2 ? 'kelp2' : 'kelp1')} /><path d={k.blades} className="os-c" style={fill(i % 2 ? 'kelp1' : 'kelp2')} /></g>)}
        </g>
        <g className="os-kr" style={{ transformOrigin: '1500px 960px' }}>
          {B.kelpR.map((k, i) => <g key={i}><path d={k.body} className="os-c" style={fill(i % 2 ? 'kelp2' : 'kelp1')} /><path d={k.blades} className="os-c" style={fill(i % 2 ? 'kelp1' : 'kelp2')} /></g>)}
        </g>
        <g fill="none" strokeLinecap="round" className="os-c" style={{ stroke: 'var(--fg)' }}>
          <path d={B.fgCoral[0]} strokeWidth="18" /><path d={B.fgCoral[1]} strokeWidth="11" />
        </g>
        <path d={B.cornerL + B.cornerR} className="os-c" style={fill('fg')} />
        <rect x="-160" y="-80" width="1920" height="1080" fill="url(#osVig)" pointerEvents="none" />
      </svg>
      <canvas ref={cv} />
      {gr && <div className="os-grain" style={{ backgroundImage: `url(${gr})` }} />}
    </div>
  )
}

const OS_CSS = `
.os{overflow:hidden;background:var(--mid)}
.os-calm *{animation:none!important}
.os>canvas,.os>.os-grain{position:absolute;inset:0;width:100%;height:100%;display:block;pointer-events:none}
.os>.os-l{position:absolute;left:-44px;top:-24px;width:calc(100% + 88px);height:calc(100% + 48px);display:block;will-change:transform}
.os>.os-grain{opacity:.045;background-size:160px 160px}
.os .os-c{transition:fill 1.4s ease,stroke 1.4s ease}
.os stop{transition:stop-color 1.4s ease}
.os .os-o{transition:opacity 1.4s ease}
@keyframes osRay{0%,100%{opacity:.55;transform:skewX(0)}50%{opacity:1;transform:skewX(-3deg)}}
.os-ray{transform-origin:800px 0;animation:osRay 9s ease-in-out infinite}
@keyframes osSurf{0%,100%{transform:translateX(0)}50%{transform:translateX(-80px)}}
.os-surf{animation:osSurf 12s ease-in-out infinite}
@keyframes osSwim1{from{transform:translate(-200px,0)}50%{transform:translate(800px,-30px)}to{transform:translate(1800px,10px)}}
@keyframes osSwim2{from{transform:translate(1800px,0)}50%{transform:translate(800px,24px)}to{transform:translate(-200px,-10px)}}
.os-school1{animation:osSwim1 70s linear infinite;animation-delay:-20s}
.os-school2{animation:osSwim2 48s linear infinite;animation-delay:-30s}
@keyframes osK1{0%,100%{transform:skewX(0)}50%{transform:skewX(-4deg)}}
@keyframes osK2{0%,100%{transform:skewX(0)}50%{transform:skewX(4deg)}}
.os-kl{animation:osK1 6s ease-in-out infinite}
.os-kr{animation:osK2 6.8s ease-in-out infinite}
@keyframes osG{0%,100%{transform:skewX(0)}50%{transform:skewX(-3deg)}}
.os-gsway{animation:osG 4.6s ease-in-out infinite}
@keyframes osHb{0%{transform:translate(0,0);opacity:0}15%{opacity:.85}100%{transform:translate(8px,-120px);opacity:0}}
.os-hbub circle{animation:osHb 5s ease-out infinite}
.os-hbub circle:nth-child(2){animation-delay:1.7s}.os-hbub circle:nth-child(3){animation-delay:3.4s}
@media (prefers-reduced-motion: reduce){.os *{animation:none!important}}
`
