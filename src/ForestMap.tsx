// ═══════════════════════════════════════════════════════════════════════════
// Çocuk paneli: ORMAN HARİTASI — mantarlı Freepik serisiyle (16 Aralık, 56)
// ANA KAYNAK: 6998549, 6998552, 6998555, 6998557 (forestParts.ts). Renkler,
// biçim ve tarz yalnız bu serinin: kontursuz düz şekiller, koyu-açık iki ton,
// yapraklarda açık ışık lekeleri. Seride olmayan öğeler (ağaç ev, kütük kulübe,
// şelale, dere, köprü, tabela, yol) aynı renklerle, aynı dilde kodla çizilir.
// - Eğik bakış: üstte gökyüzü ve uzak siluetler, aşağı indikçe her şey büyür.
// - Üniteler hesapla yerleşir (forestLayout), ekran genişliğine uyar.
// - Mevsim (tarihe göre) ve gece = serinin renklerinin rollere göre yeniden
//   boyanması: yaz 6998549/557 göğü, ilkbahar 6998555, sonbahar 6998552.
// - Kompozisyon Gemini harita resminden (çerçeve ağaçları, orman şeridi, tek su
//   sistemi, ünite aralarında küçük sahneler); seride çam yok → serinin ağaçları.
// - Hareketler ve dokunma tepkileri Gemini prototipinden (orman-haritasi.html)
//   birebir: ağaç salınması, ateş titremesi, baca dumanı, ayının el sallaması,
//   dere ve şelale suyu, süzülen kuş sürüsü, mevsim parçacıkları, gece ışıkları,
//   yıldız ve ateşböceği. Konuşma balonu yok.
// - Hayvanlar ve şelaleli kayalık ayrı çizilip gelecek; şimdilik yer tutucu.
// - Yalnız ekranda görünen bölüm hareket eder.
// Designed by Freepik (freepik.com)
// ═══════════════════════════════════════════════════════════════════════════
import { useEffect, useMemo, useRef, useState } from 'react'
import type { CSSProperties, MouseEvent as RMouseEvent, RefObject } from 'react'
import { rng, f1 } from './sceneKit'
import type { FSeason } from './sceneKit'
import { useScene } from './KidsSky'
import { FP, FP_PAL } from './forestParts'
import { FA } from './forestAnimals'
import { FK } from './forestSnow'
import { TH_CSS, TH_H, TH_VB, TH_W, treeHouseSvg } from './TreeHouseOutside'

export const MAP_PER_SECTION = 8
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

// ── Yerleşim ────────────────────────────────────────────────────────────────
export interface Pt { x: number; y: number }
interface SecPath { poly: Pt[]; bridgeX: number; outline?: string }   // outline: yalnız okyanus haritası
export interface MapLayout {
  W: number; u: number; S: number; yh: number; T: number; secH: number; sections: number
  creekY: number; creekH: number; pw: number
  slot: (i: number) => { x: number; y: number; w: number; h: number }
  depth: (y: number) => number          // bölüm içi y → 0 (ufuk) … 1 (en ön)
  paths: SecPath[]                      // bölüm içi koordinatta
  ev: { x: number; y: number; w: number; h: number }   // Luna'nın ağaç evi (1. bölüm): taban ortası + boyutlar
}

// Taş yolun kapladığı yarı genişlik (ağaçlar üstüne gelmesin): ufukta ince, öne doğru açılır
const trailHalf = (pw: number, yh: number, u: number, dep: number, y: number) => (pw * (0.4 + 0.6 * dep) * (0.1 + 0.9 * clamp((y - yh) / (120 * u), 0, 1) ** 0.8)) / 2
export function forestLayout(W: number, count: number): MapLayout {
  const u = clamp(W / 900, 0.72, 1.25)
  const S = Math.round(clamp(W * 0.16, 170, 230))
  const yh = Math.round(210 + 60 * u)                   // ufuk (yolun başladığı yer)
  const T = yh + Math.round(80 + 40 * u)                // ilk ünite
  const tail = Math.round(S * 0.95 + 260)               // son üniteden bölüm sonuna (dere + ön plan)
  const secH = T + 7 * S + tail
  const creekH = Math.round(70 * u)
  const creekY = secH - Math.round(170 * u)
  const sections = Math.max(1, Math.ceil(count / MAP_PER_SECTION))
  const pw = Math.round(clamp(W * 0.108, 50, 142))        // taş yolun en öndeki genişliği
  const spotW = Math.round(clamp(W * 0.12, 100, 150))
  const depth = (y: number) => clamp((y - yh) / (secH - yh), 0, 1)
  // Durakların çevresinde dizildiği orta çizgi: birkaç geniş, düzensiz dönüş (düzenli zikzak olmasın)
  const BEND = [1.1, 0.35, 0.05, -0.75, 0.05, 0.95, 0.35, -0.75, -0.4, 0.5, 0.9]
  const cx = (k: number, y: number) => {
    const t = clamp((y - yh) / (secH - yh), 0, 1) * (BEND.length - 1), i = Math.min(BEND.length - 2, Math.floor(t)), f = t - i
    const g = (q: number) => BEND[clamp(q, 0, BEND.length - 1)], a = g(i - 1), b = g(i), c = g(i + 1), e = g(i + 2)
    const v = 0.5 * (2 * b + (c - a) * f + (2 * a - 5 * b + 4 * c - e) * f * f + (3 * b - a - 3 * c + e) * f * f * f)
    return W / 2 + (k % 2 ? -1 : 1) * v * clamp(W * 0.1, 16, 140) * (0.62 + 0.38 * depth(y))
  }
  // Durakların orta çizgiden uzaklığı elle, hep farklı
  const J = [0.92, 1.06, 1, 0.9, 1.08, 0.95, 1.03, 0.96]
  // Ünite yerleri: uzakta sık, öne doğru açılır
  const ly = (j: number) => T + j * S * 0.55 + 3.15 * S * (j / 7) ** 2
  const local = (i: number) => {
    const j = i % MAP_PER_SECTION, t = j / 7
    const y = ly(j), w = spotW * (0.8 + 0.5 * t)
    const off = (trailHalf(pw, yh, u, depth(y), y) + w * 0.4) * J[(j + 3 * Math.floor(i / MAP_PER_SECTION)) % 8]
    return { x: cx(Math.floor(i / MAP_PER_SECTION), y) + (i % 2 ? off : -off), y, t }
  }
  const slot = (i: number) => {
    const k = Math.floor(i / MAP_PER_SECTION), p = local(i)
    const w = Math.round(spotW * (0.8 + 0.5 * p.t))
    return { x: p.x, y: k * secH + p.y, w, h: Math.round(w * 0.5) }
  }
  const paths: SecPath[] = []
  for (let k = 0; k < sections; k++) {
    const poly: Pt[] = []
    let bridgeX = W / 2
    const Q = [{ x: cx(k, yh), y: yh - 10 }, ...Array.from({ length: 8 }, (_, q) => local(k * MAP_PER_SECTION + q)), { x: W / 2 + 40, y: secH + 90 }]
    const route = (y: number) => { let i = 0; while (i < Q.length - 2 && Q[i + 1].y < y) i++; const f = clamp((y - Q[i].y) / (Q[i + 1].y - Q[i].y), 0, 1), e = f * f * (3 - 2 * f); return Q[i].x + (Q[i + 1].x - Q[i].x) * (0.35 * f + 0.65 * e) }
    for (let y = yh - 2; y < secH + 86; y += 6) {
      const x = route(y)
      if (poly.length && poly[poly.length - 1].y < creekY && y >= creekY) bridgeX = x
      poly.push({ x, y })
    }
    paths.push({ poly, bridgeX })
  }
  // Luna'nın ağaç evi: 2. ünitenin sağındaki açık çayırda, şelalenin karşısında.
  // 2. ünitenin açıklığına ve sağ kenarın ağaçlarına değmeyecek kadar büyük.
  const narrow = W < 700
  const b1 = slot(1), evY = Math.round(b1.y + (slot(2).y - b1.y) * 0.62)
  const lo = b1.x + b1.w * 0.64 + 8 * u, hi = narrow ? W * 1.03 : W * 0.93
  const evH = Math.min(645 * (0.3 + 0.95 * depth(evY)) * u * (narrow ? 0.8 : 1), (hi - lo) * TH_H / TH_W)
  const evW = evH * TH_W / TH_H
  const ev = { x: clamp(W * 0.8, lo + evW / 2, hi - evW / 2), y: evY, w: evW, h: evH }
  return { W, u, S, yh, T, secH, sections, creekY, creekH, pw, slot, depth, paths, ev }
}

function pathDist(P: Pt[], x: number, y: number): number {
  let lo = 0, hi = P.length - 1
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (P[m].y < y) lo = m; else hi = m }
  let best = 1e9
  for (let i = Math.max(0, lo - 40); i < Math.min(P.length, lo + 40); i++) { const d = Math.hypot(P[i].x - x, P[i].y - y); if (d < best) best = d }
  return best
}

// ── Renkler: yalnız serinin renkleri, rollere göre ──────────────────────────
const h2r = (h: string) => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16))
const r2h = (r: number[]) => '#' + r.map(v => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0')).join('')
const lum = (h: string) => { const [r, g, b] = h2r(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const isGreen = (h: string) => { const [r, g, b] = h2r(h); return g > r + 6 && g >= b - 4 && !(b > g + 10) && Math.max(r, g, b) - Math.min(r, g, b) > 14 }
// Serinin yeşil rampası (koyudan açığa) ve mevsim rampaları — hepsi EPS'lerden
const GREENS = ['#031b0f', '#052413', '#0d2a15', '#123318', '#193d1b', '#234922', '#32582a', '#3f6130', '#456c34', '#567e40', '#65904d', '#729862', '#82a568', '#8bac73', '#9bb884', '#b1d397', '#c1dead']
const AUTUMN = ['#2c1308', '#572f1a', '#7d1816', '#ca4929', '#dd6744', '#f26438', '#f37234', '#f6882e', '#f89b2c', '#fec031']
const OLIVE = ['#3d220d', '#436533', '#7b8052', '#a7b480', '#bdce96', '#d5e5be']
const WINTERG = ['#031b0f', '#052413', '#0d2a15', '#123318', '#193d1b', '#234922', '#32582a', '#3f6130']
const gIdx = (h: string) => { const L = lum(h); let b = 0, bd = 1e9; GREENS.forEach((g, i) => { const d = Math.abs(lum(g) - L); if (d < bd) { bd = d; b = i } }); return b }
const pick = (ramp: string[], t: number) => ramp[clamp(Math.round(t * (ramp.length - 1)), 0, ramp.length - 1)]

// variant: 0 serinin kendisi, 1 bir ton açık, 2 bir ton koyu (aynı ağaç farklı görünsün)
export function leafColor(h: string, season: FSeason, v: number): string {
  if (!isGreen(h)) return h
  const i = gIdx(h), n = GREENS.length - 1
  const sh = v === 1 ? 1 : v === 2 ? -1 : 0
  if (season === 'yaz') return GREENS[clamp(i + sh, 0, n)]
  if (season === 'ilkbahar') return GREENS[clamp(i + 2 + sh, 0, n)]
  const t = i / n
  if (season === 'sonbahar') {
    if (v === 2) return GREENS[clamp(i - 1, 0, n)]                 // bazı ağaçlar yeşil kalır
    return v === 1 ? pick(OLIVE, t * 1.1) : pick(AUTUMN, 0.15 + t * 0.95)
  }
  // kış: açık yapraklar (ışık lekeleri) kar olur, kalanı koyu yeşil
  if (t > 0.6) return t > 0.75 ? '#ffffff' : '#dfeccd'
  return pick(WINTERG, t / 0.6 + sh * 0.1)
}
const NIGHT = [0.4, 0.48, 0.74]                                    // Gemini prototipindeki gece çarpanı
export const nightOf = (h: string) => r2h(h2r(h).map((c, i) => c * NIGHT[i]))

interface Theme {
  sky: [string, string]; stripe: string; hill: [string, string, string]
  ground: string; band: string; band2: string; dark: string; spot: string; tick: string
  clear: string
  water: string; water2: string; waterEdge: string; rock: string; rock2: string; rock3: string
  wood: string; wood2: string; wood3: string; plank: string; roof: string; roof2: string; roofSpot: string; win: string
  fg: string; snow: boolean; kar: string; kar2: string
}
function themeOf(season: FSeason, night: boolean): Theme {
  const base: Theme = {
    // yaz: 6998549 / 6998557
    sky: ['#aadee3', '#c6e8ea'], stripe: '#cdebec', hill: ['#87d0cc', '#6abcb1', '#2da59b'],
    ground: '#567e40', band: '#65904d', band2: '#82a568', dark: '#456c34', spot: '#b1d397', tick: '#32582a',
    clear: '#b78b57',
    water: '#87d0cc', water2: '#6abcb1', waterEdge: '#2da59b', rock: '#7b8052', rock2: '#a7b480', rock3: '#436533',
    wood: '#b27453', wood2: '#935530', wood3: '#572f1a', plank: '#8c654c', roof: '#ca4929', roof2: '#f26438', roofSpot: '#f68b67', win: '#2c1308',
    fg: '#052413', snow: false, kar: '#ffffff', kar2: '#cdebec',
  }
  if (season === 'ilkbahar') Object.assign(base, {
    // 6998555
    sky: ['#d5e5be', '#dfeccd'], stripe: '#e9f2dc', hill: ['#bdce96', '#a7b480', '#7b8052'],
    ground: '#65904d', band: '#729862', band2: '#9bb884', dark: '#567e40', spot: '#c1dead', tick: '#456c34',
  })
  if (season === 'sonbahar') Object.assign(base, {
    // 6998552
    sky: ['#ffdea1', '#ffe5b4'], stripe: '#fff0d2', hill: ['#eec17f', '#d2a56c', '#b78b57'],
    ground: '#58794a', band: '#729862', band2: '#a7b480', dark: '#436533', spot: '#eec17f', tick: '#3f6130',
  })
  if (season === 'kis') Object.assign(base, {
    sky: ['#b6e2e6', '#cdebec'], stripe: '#dff3f3', hill: ['#c6e8ea', '#87d0cc', '#6abcb1'],
    ground: '#ffffff', band: '#e6f5f5', band2: '#cdebec', dark: '#b6e2e6', spot: '#ffffff', tick: '#87d0cc',
    water: '#c6e8ea', water2: '#b6e2e6', waterEdge: '#87d0cc', snow: true,
  })
  if (!night) return base
  const n = { ...base } as unknown as Record<string, unknown>
  for (const k of Object.keys(n)) {
    const v = n[k]
    if (typeof v === 'string') n[k] = nightOf(v)
    else if (Array.isArray(v)) n[k] = v.map(nightOf)
  }
  const t = n as unknown as Theme
  t.sky = ['#0f1b40', '#1d2a5a']; t.stripe = '#23336a'; t.win = '#fec031'
  return t
}

// ── Serinin parçaları: <defs> içinde renk takımına göre boyanmış kopyalar ──
type PartName = keyof typeof FP & string
const TREES = ['agac-01', 'agac-02', 'agac-03', 'agac-04', 'agac-05', 'agac-06', 'agac-07', 'agac-08', 'agac-09']
const partH = (n: string) => FP[n].b[3]
const partW = (n: string) => FP[n].b[2]
function partDefs(season: FSeason, night: boolean, fgDark: string, T: Theme): string {
  let s = ''
  // Kış: taç kümelerinin üstünde lapa lapa kar (forestSnow.ts) — her kopyaya eklenir
  const kar = (name: string) => {
    const K = season === 'kis' ? FK[name] : undefined
    return K ? `<path fill="${T.kar2}" fill-rule="evenodd" d="${K[0]}"/><path fill="${T.kar}" fill-rule="evenodd" d="${K[1]}"/>` : ''
  }
  for (const name of Object.keys(FP) as PartName[]) {
    const P = FP[name]
    const vs = TREES.includes(name) || name.startsWith('cali') || name === 'egrelti' || name === 'ot' || name === 'yapraklar-02' ? [0, 1, 2] : [0]
    for (const v of vs) {
      let g = ''
      for (const [ci, d] of P.p) {
        let c = FP_PAL[ci]
        c = leafColor(c, season, v)
        if (night) c = nightOf(c)
        g += `<path fill="${c}" d="${d}"/>`
      }
      s += `<g id="fp-${name}-${v}">${g}${kar(name)}</g>`
    }
  }
  // Ön plan siluetleri: serideki gibi tek renk koyu çalı/eğrelti (koyu yeşil)
  for (const name of ['cali-01', 'cali-02', 'cali-04', 'egrelti', 'yapraklar-02', 'ot']) {
    s += `<g id="fp-${name}-fg">${FP[name].p.map(([, d]) => `<path fill="${fgDark}" d="${d}"/>`).join('')}${kar(name)}</g>`
  }
  // Tek renkli kopyalar (renk dıştaki <g fill> ile verilir): uzak siluetler
  for (const name of ['uzak-agac-01', 'uzak-agac-02', ...TREES]) s += `<g id="fp-${name}-sil">${FP[name].p.map(([, d]) => `<path d="${d}"/>`).join('')}${kar(name)}</g>`
  // Ufkun en yakın katı: serinin ağaçları iki tonlu uzak renkte (koyu kısımlar
  // tepenin koyu tonu, açık kümeler ve ışık lekeleri orta tonu) — ünite sayfasındaki uzak orman gibi
  for (const name of TREES) {
    s += `<g id="fp-${name}-h">${FP[name].p.map(([ci, d]) => `<path fill="${lum(leafColor(FP_PAL[ci], 'yaz', 0)) > 100 ? T.hill[1] : T.hill[2]}" d="${d}"/>`).join('')}${kar(name)}</g>`
  }
  return s
}
const use = (name: string, v: number | string, x: number, y: number, s: number, flip = false) =>
  `<use href="#fp-${name}-${v}" transform="translate(${f1(x)} ${f1(y)}) scale(${flip ? -s.toFixed(4) : s.toFixed(4)} ${s.toFixed(4)})"/>`

// ── Kodla çizilen öğeler (serinin renkleri ve dili) ─────────────────────────
const ell = (x: number, y: number, rx: number, ry: number) => `M${f1(x - rx)} ${f1(y)}a${f1(rx)} ${f1(ry)} 0 1 0 ${f1(2 * rx)} 0a${f1(rx)} ${f1(ry)} 0 1 0 ${f1(-2 * rx)} 0Z`
const P_ = (fill: string, d: string, extra = '') => `<path fill="${fill}" d="${d}"${extra}/>`

// Kamp ateşi (yerel: taban 0, genişlik ~60)
function fireSvg(T: Theme): string {
  let s = P_(T.rock3, ell(0, 2, 30, 7)) + P_(T.rock, ell(-22, 0, 8, 5) + ell(-8, 4, 8, 5) + ell(8, 4, 8, 5) + ell(22, 0, 8, 5))
  s += P_(T.wood3, 'M-24 -2 L20 -14 L24 -8 L-20 4Z M24 -2 L-20 -14 L-24 -8 L20 4Z')
  s += `<g class="fm-fire">${P_('#ca4929', 'M-16 -6 Q-20 -30 -4 -48 Q-6 -30 4 -36 Q2 -52 12 -62 Q12 -40 20 -28 Q22 -12 14 -6Z')}`
    + P_('#f26438', 'M-10 -6 Q-12 -24 0 -36 Q0 -24 8 -28 Q8 -40 14 -46 Q16 -26 16 -14 Q14 -6 8 -6Z')
    + P_('#f89b2c', 'M-5 -6 Q-6 -18 2 -26 Q4 -18 8 -20 Q12 -12 8 -6Z') + P_('#fec031', 'M-1 -6 Q-2 -12 3 -16 Q6 -10 5 -6Z') + '</g>'
  return s
}

// Köprü (yerel: genişlik bw*2, yükseklik bh*2, merkez 0,0)
function bridgeSvg(T: Theme, bw: number, bh: number, u: number): string {
  let s = P_(T.wood2, `M${f1(-bw - 4)} ${f1(-bh)} Q0 ${f1(-bh - 16 * u)} ${f1(bw + 4)} ${f1(-bh)} L${f1(bw + 4)} ${f1(bh + 6)} L${f1(-bw - 4)} ${f1(bh + 6)}Z`)
  s += P_(T.wood, `M${f1(-bw)} ${f1(-bh)} Q0 ${f1(-bh - 14 * u)} ${f1(bw)} ${f1(-bh)} L${f1(bw)} ${f1(bh)} L${f1(-bw)} ${f1(bh)}Z`)
  const n = 9
  for (let i = 1; i < n; i++) { const y = -bh + (2 * bh) * (i / n); s += P_(T.wood2, `M${f1(-bw)} ${f1(y)} H${f1(bw)} V${f1(y + 2 * u)} H${f1(-bw)}Z`) }
  for (const sx of [-1, 1]) {
    const x = sx * (bw + 2)
    s += P_(T.wood3, `M${f1(x - 3 * u)} ${f1(-bh - 22 * u)} h${f1(6 * u)} V${f1(bh + 4)} h${f1(-6 * u)}Z`)
    for (const y of [-bh - 22 * u, bh - 18 * u]) s += `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(4.5 * u)}" fill="${T.wood3}"/>`
  }
  if (T.snow) s += P_('#ffffff', `M${f1(-bw)} ${f1(-bh)} Q0 ${f1(-bh - 14 * u)} ${f1(bw)} ${f1(-bh)} L${f1(bw)} ${f1(-bh + 7 * u)} Q0 ${f1(-bh - 6 * u)} ${f1(-bw)} ${f1(-bh + 7 * u)}Z`)
  return s
}


// Gökyüzü şeritleri (serideki yatay, dalgalı açık bantlar)
function skyStripes(W: number, yh: number, r: () => number): string {
  let d = ''
  for (let i = 0; i < 5; i++) {
    const y = 30 + i * (yh - 80) / 5 + r() * 14, h = 8 + r() * 10, a = r() * 6
    let top = `M-20 ${f1(y)}`, bot = ''
    for (let x = -20; x <= W + 20; x += 40) {
      top += ` L${x} ${f1(y + Math.sin(x * 0.004 + a) * 6)}`
      bot = ` L${x} ${f1(y + h + Math.sin(x * 0.004 + a + 0.6) * 6)}` + bot
    }
    d += top + bot + 'Z'
  }
  return d
}

// Uzak tepe çizgisi
function hillPath(W: number, base: number, amp: number, f: number, ph: number, bottom: number): string {
  let d = `M-20 ${bottom}`
  for (let x = -20; x <= W + 20; x += 16) d += ` L${x} ${f1(base - amp * (0.55 + 0.45 * Math.sin(x * f + ph)) - amp * 0.25 * Math.sin(x * f * 2.7 + ph * 2))}`
  return d + ` L${W + 20} ${bottom}Z`
}

// Kaya (serinin zeytin/yosun tonları; seride gri taş yok)
function rockSvg(T: Theme, x: number, y: number, w: number): string {
  const h = w * 0.55
  return P_(T.rock3, `M${f1(x - w / 2)} ${f1(y)} Q${f1(x - w * 0.54)} ${f1(y - h * 0.7)} ${f1(x - w * 0.12)} ${f1(y - h)} Q${f1(x + w * 0.36)} ${f1(y - h * 1.02)} ${f1(x + w / 2)} ${f1(y - h * 0.3)} Q${f1(x + w * 0.54)} ${f1(y)} ${f1(x + w * 0.4)} ${f1(y)}Z`)
    + P_(T.rock, `M${f1(x - w * 0.44)} ${f1(y - h * 0.14)} Q${f1(x - w * 0.46)} ${f1(y - h * 0.66)} ${f1(x - w * 0.1)} ${f1(y - h * 0.9)} Q${f1(x + w * 0.3)} ${f1(y - h * 0.94)} ${f1(x + w * 0.4)} ${f1(y - h * 0.36)} Q${f1(x + w * 0.1)} ${f1(y - h * 0.22)} ${f1(x - w * 0.44)} ${f1(y - h * 0.14)}Z`)
    + P_(T.rock2, ell(x - w * 0.14, y - h * 0.68, w * 0.15, h * 0.1), ' opacity=".85"')
}

// Saz (kıyıda): ince saplar + kahverengi başlar
function reedsSvg(T: Theme, x: number, y: number, sc: number, r: () => number): string {
  let st = '', hd = ''
  for (let i = 0; i < 4; i++) {
    const bx = x + (i - 1.5) * 6 * sc, h = (34 + r() * 20) * sc, lean = (r() - 0.5) * 8 * sc
    st += `M${f1(bx - 1.2 * sc)} ${f1(y)} L${f1(bx + lean - 0.8 * sc)} ${f1(y - h)} L${f1(bx + lean + 0.8 * sc)} ${f1(y - h)} L${f1(bx + 1.2 * sc)} ${f1(y)}Z`
    if (i % 2 === 0) hd += ell(bx + lean * 0.9, y - h * 0.84, 2.6 * sc, 7 * sc)
  }
  return P_(T.dark, st) + P_(T.wood3, hd)
}

// Asma köprü (ağaç evin platformundan kenara): tahtalar + iki ip
function ropeBridgeSvg(T: Theme, x0: number, y0: number, x1: number, y1: number, sc: number): string {
  const len = Math.abs(x1 - x0), sag = len * 0.12
  const pt = (t: number) => ({ x: x0 + (x1 - x0) * t, y: y0 + (y1 - y0) * t + Math.sin(Math.PI * t) * sag })
  const n = Math.max(5, Math.round(len / (13 * sc)))
  let planks = '', hang = '', top = '', bot = ''
  for (let i = 0; i <= n; i++) {
    const p = pt(i / n)
    planks += `M${f1(p.x - 4.5 * sc)} ${f1(p.y - 1.5 * sc)} h${f1(9 * sc)} v${f1(5 * sc)} h${f1(-9 * sc)}Z`
    if (i % 2 === 0) hang += `M${f1(p.x - 0.7 * sc)} ${f1(p.y - 18 * sc + Math.sin(Math.PI * i / n) * sag * 0.25)} h${f1(1.4 * sc)} V${f1(p.y)} h${f1(-1.4 * sc)}Z`
  }
  for (let i = 0; i <= 24; i++) {
    const p = pt(i / 24)
    top += (i ? ' L' : 'M') + `${f1(p.x)} ${f1(p.y - 18 * sc + Math.sin(Math.PI * i / 24) * sag * 0.25)}`
    bot += (i ? ' L' : 'M') + `${f1(p.x)} ${f1(p.y + 1 * sc)}`
  }
  return `<path d="${bot}" fill="none" stroke="${T.wood3}" stroke-width="${f1(2.6 * sc)}"/>` + P_(T.plank, planks) + P_(T.wood3, hang)
    + `<path d="${top}" fill="none" stroke="${T.wood2}" stroke-width="${f1(2.2 * sc)}" stroke-linecap="round"/>`
}

// ── Çizim sohbetinden gelen parçalar: hayvanlar ve şelaleli kayalık ──────────
// (forestAnimals.ts, uretim/hayvan_ts.py). Ölçek: tilki = 220 birim; hepsi aynı
// çarpanla. Hayvanların renkleri mevsimden bağımsız (gece çarpanı uygulanır);
// şelalede su ve kaya haritanın renk takımından, tepedeki otlar mevsime göre.
const faCache = new Map<string, string>()
function faSvg(name: string, x: number, y: number, s: number, flip: boolean, col: (c: string) => string, key: string): string {
  const A = FA[name], ck = name + '|' + key
  let inner = faCache.get(ck)
  if (inner === undefined) {
    inner = A.s.replace(/fill="(#[0-9a-fA-F]{6})"/g, (_, c: string) => `fill="${col(c.toLowerCase())}"`)
    faCache.set(ck, inner)
  }
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${(flip ? -s : s).toFixed(4)} ${s.toFixed(4)}) translate(${-A.ax} ${-A.ay})">${inner}</g>`
}
// Parçanın kendi baktığı yön (çevirmeden): yüzleri haritanın ortasına döner
const FA_RIGHT: Record<string, boolean> = { tilki: false, tavsan: true, 'sincap-kaya': false, 'sincap-kutuk': true, geyik: true }

// Catmull-Rom ile yumuşak eğri (dere çizgisi)
function smooth(c: Pt[], per: number): Pt[] {
  const out: Pt[] = []
  for (let i = 0; i < c.length - 1; i++) {
    const p0 = c[Math.max(0, i - 1)], p1 = c[i], p2 = c[i + 1], p3 = c[Math.min(c.length - 1, i + 2)]
    for (let s = 0; s < per; s++) {
      const t = s / per, t2 = t * t, t3 = t2 * t
      const f = (a: number, b: number, cc: number, dd: number) => 0.5 * (2 * b + (-a + cc) * t + (2 * a - 5 * b + 4 * cc - dd) * t2 + (-a + 3 * b - 3 * cc + dd) * t3)
      out.push({ x: f(p0.x, p1.x, p2.x, p3.x), y: f(p0.y, p1.y, p2.y, p3.y) })
    }
  }
  out.push(c[c.length - 1])
  return out
}
function segHit(a: Pt, b: Pt, c: Pt, d: Pt): Pt | null {
  const den = (b.x - a.x) * (d.y - c.y) - (b.y - a.y) * (d.x - c.x)
  if (Math.abs(den) < 1e-9) return null
  const t = ((c.x - a.x) * (d.y - c.y) - (c.y - a.y) * (d.x - c.x)) / den
  const v = ((c.x - a.x) * (b.y - a.y) - (c.y - a.y) * (b.x - a.x)) / den
  return t >= 0 && t <= 1 && v >= 0 && v <= 1 ? { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) } : null
}

// ── Bölüm kurulumu ─────────────────────────────────────────────────────────
// Kompozisyon (Gemini resmindeki düzen; seride çam yok → serinin ağaçları):
//  - iki yanda yukarıdan aşağı iri çerçeve ağaçları, taçları köşeleri sarar
//  - ufukta tepeler + önünde sık, kesintisiz orman şeridi
//  - tek su sistemi: bir yanda kayalıktan şelale → havuz → kenar boyunca inen
//    dere → yolu köprüyle bir kez geçer → karşı kenardan çıkar
//  - ünite aralarında küçük sahneler (ağaç evler, kulübe, mantar ev, hayvanlar)
interface Obj { y: number; svg: string }
interface Built { svg: string }

function buildSection(L: MapLayout, k: number, last: boolean, season: FSeason, night: boolean, T: Theme, name: string): Built {
  const { W, u, yh, secH } = L
  const P = L.paths[k].poly
  const r = rng(31 + k * 7919 + Math.round(W))
  const winter = season === 'kis', spring = season === 'ilkbahar', autumn = season === 'sonbahar'
  const narrow = W < 700
  const d = (y: number) => (0.3 + 0.95 * L.depth(y)) * u
  const half = (y: number) => trailHalf(L.pw, yh, u, L.depth(y), y)
  const clearings = Array.from({ length: MAP_PER_SECTION }, (_, j) => { const s = L.slot(k * MAP_PER_SECTION + j); return { x: s.x, y: s.y - k * secH, w: s.w, h: s.h } })
  const cy = clearings.map(c => c.y)
  const sd = k % 2 ? 1 : -1                                       // şelale ve derenin indiği yan
  const ex = (f: number) => (sd < 0 ? f * W : W - f * W)           // şelale yanından ölçü
  const ox = (f: number) => (sd < 0 ? W - f * W : f * W)           // karşı yandan ölçü
  const nm = (o: number) => night ? nightOf(o === 0 ? '#f69471' : '#ffffff') : o === 0 ? '#f69471' : '#ffffff'

  // Korunan alanlar: ünite açıklığı + etiketi + maskot çevresi
  const boxes: [number, number, number, number][] = []
  clearings.forEach(c => {
    boxes.push([c.x - c.w * 0.7, c.y - c.h * 1.6, c.x + c.w * 0.7, c.y + c.h * 0.9])
    const right = c.x <= W / 2
    const lw = 150 * Math.min(1, u + 0.1)
    boxes.push(right ? [c.x + c.w / 2, c.y - 34, c.x + c.w / 2 + lw, c.y + 30] : [c.x - c.w / 2 - lw, c.y - 34, c.x - c.w / 2, c.y + 30])
  })
  const hit = (x0: number, y0: number, x1: number, y1: number) => boxes.some(([a, b, c, e]) => x1 > a && x0 < c && y1 > b && y0 < e)
  const unitBoxes = boxes.slice()
  const hitUnit = (x0: number, y0: number, x1: number, y1: number) => unitBoxes.some(([a, b, c, e]) => x1 > a && x0 < c && y1 > b && y0 < e)
  const nearPath = (x: number, y: number, rad: number) => pathDist(P, x, y) < half(y) + rad
  const objs: Obj[] = []

  // ---- Tek su sistemi ----
  // Şelaleli kayalık şelale yanının kenarında, 2.–3. ünite hizasında durur (kenar
  // ormanından çıkıyormuş gibi). Dere havuzundan kenar boyunca iner; yanındaki
  // ünitenin (j) altından ortaya döner, yolu j ile j+1 arasında bir kez geçer,
  // karşı kenardan çıkar.
  const daf = (y: number) => Math.max(d(y), narrow ? 0.62 : 0.8 * u)   // hayvanlarla aynı ölçek kuralı
  const wfFlip = sd < 0                                             // havuzun çıkışı kenara baksın
  // kayalık bir manzara öğesi: hayvan ölçeğinin biraz üstünde ki kenar ağaçlarının arasında okunsun
  const wfK = narrow ? 1.25 : 1.7
  let wfx = ex(0.16), wfY = (cy[1] + cy[2]) / 2, wfS = wfK * daf(wfY) * 74 / FA.tilki.w
  search: for (const fx of narrow ? [0.21, 0.18, 0.15, 0.11] : [0.16, 0.13, 0.1])
    for (const t of narrow ? [-0.5, -0.3, -0.7, -0.9, 0.5, 0.3, 0.7, 1.1, 1.6] : [0.5, 0.3, 0.7, 0.15, 0.9, 1.1, 1.3, 1.6, 1.9]) {   // telefonda maskot ortada durduğu için biraz yukarı
      const y = cy[1] + (cy[2] - cy[1]) * t, sc = wfK * daf(y) * 74 / FA.tilki.w, x = ex(fx)
      const hx = FA.selale.w * sc / 2, ht = FA.selale.h * sc
      if (!hitUnit(x - hx, y - ht * 0.85, x + hx, y + 6 * u) && pathDist(P, x, y - ht * 0.3) > half(y) + hx * 0.9) { wfx = x; wfY = y; wfS = sc; break search }
    }
  const outX = wfx + (wfFlip ? -1 : 1) * (292 - FA.selale.ax) * wfS    // dere çıkışının ortası (parçada x 258–326)
  const j = sd < 0 ? 6 : 5                                         // çift üniteler solda, tekler sağda
  const g = cy[j + 1] - cy[j]
  const yX = cy[j] + g * 0.56
  const edge = narrow ? 0.085 : 0.125
  // kıvrımlar: kenar boyunca içe-dışa salınır
  const ctrl: Pt[] = [{ x: outX, y: wfY }, { x: ex(edge + 0.02), y: wfY + 30 * u }]
  for (let q = 1; q < j; q++) if ((cy[q] + cy[q + 1]) / 2 > wfY + 60 * u) ctrl.push({ x: ex(edge + (q % 2 ? -0.025 : 0.035)), y: (cy[q] + cy[q + 1]) / 2 })
  ctrl.push({ x: ex(edge + 0.02), y: cy[j] + g * 0.3 }, { x: W / 2, y: yX }, { x: ox(0.2), y: yX - g * 0.2 }, { x: ox(-0.1), y: yX - g * 0.3 })
  const cr = smooth(ctrl, 22)
  const hw = (y: number) => (5 + 28 * L.depth(y)) * u
  const creekDist = (x: number, y: number) => { let b = 1e9, by = 0; for (const p of cr) { const dd = Math.hypot(p.x - x, p.y - y); if (dd < b) { b = dd; by = p.y } } return b - hw(by) }
  const nearCreek = (x: number, y: number, rad: number) => creekDist(x, y) < rad
  // köprü: dere ile yolun kesiştiği yer
  let bridge: Pt = { x: W / 2, y: yX }, bAng = 0
  for (let i = 1; i < cr.length; i++) {
    let found = false
    for (let q = 1; q < P.length; q++) {
      const h = segHit(cr[i - 1], cr[i], P[q - 1], P[q])
      if (h) { bridge = h; bAng = Math.atan2(P[q].x - P[q - 1].x, P[q].y - P[q - 1].y) * 180 / Math.PI; found = true; break }
    }
    if (found) break
  }

  // ---- Yerleştirme yardımcıları ----
  const taken: { x: number; y: number; rad: number; top: number }[] = []
  const free = (x: number, y: number, rad: number, tall: number, creekOk = false) => {
    if (y < yh + 8 || y > secH - 10) return false
    if (hit(x - rad, y - tall, x + rad, y + 4)) return false
    if (nearPath(x, y, rad * 0.7 + 6) || nearPath(x, y - tall * 0.5, rad * 0.8)) return false
    if (!creekOk && nearCreek(x, y, rad * 0.55 + 4)) return false
    return !taken.some(t => Math.abs(t.x - x) < (t.rad + rad) * 0.7 && y > t.top && y - tall < t.y + 6)
  }
  // hedef noktanın çevresinde ilk boş yer (yakından uzağa)
  const place = (tx: number, ty: number, rad: number, tall: number, reach = 1, creekOk = false): Pt | null => {
    if (free(tx, ty, rad, tall, creekOk)) return { x: tx, y: ty }
    for (let ring = 1; ring <= 14; ring++) {
      const R = ring * 14 * u * reach
      for (let a = 0; a < 12; a++) {
        const ang = (a / 12) * Math.PI * 2 + ring
        const x = tx + Math.cos(ang) * R, y = ty + Math.sin(ang) * R * 0.6
        if (x < -rad * 0.4 || x > W + rad * 0.4) continue
        if (free(x, y, rad, tall, creekOk)) return { x, y }
      }
    }
    return null
  }
  const tap = (kind: string, x: number, y: number, top: number, w: number, inner: string, cls = '') =>
    `<g class="fm-t ${cls}" data-k="${kind}" data-x="${f1(x)}" data-y="${f1(y)}" data-top="${f1(top)}" data-w="${f1(w)}" style="transform-origin:${f1(x)}px ${f1(y)}px">${inner}</g>`
  const blossoms = (x: number, y: number, w: number, hgt: number) => {
    // ilkbahar: taçta küçük pembe/beyaz çiçekler (serinin çiçek renkleri)
    let pk = '', wh = ''
    const ds = clamp(hgt / 220, 0.7, 1.5) * u, n = Math.round(22 * clamp(hgt / 260, 1, 3))
    for (let q = 0; q < n; q++) {
      const e = ell(x + (r() - 0.5) * w * 0.75, y - hgt * (0.5 + r() * 0.42), (2.6 + r() * 2.2) * ds, (2 + r() * 1.6) * ds)
      if (q % 3) pk += e; else wh += e
    }
    return P_(nm(0), pk) + P_(nm(1), wh)
  }
  const tree = (x: number, y: number, hgt: number, name0: string, v: number, flip: boolean, sway: string, mark = true) => {
    const s = hgt / partH(name0), w = partW(name0) * s
    let inner = use(name0, v, x, y, s, flip)
    if (spring && r() < 0.5) inner += blossoms(x, y, w, hgt)
    objs.push({ y, svg: tap('tree', x, y, y - hgt, w, inner, sway) })
    if (mark) taken.push({ x, y, rad: w * 0.3, top: y - hgt })
    return w
  }
  const small = (n0: string, x: number, y: number, s: number, v: number | string = 0, kind = '', flip = r() < 0.5) => {
    const inner = use(n0, v, x, y, s, flip)
    objs.push({ y, svg: kind ? tap(kind, x, y, y - partH(n0) * s, partW(n0) * s, inner) : inner })
  }
  // hayvanlar: boy = dünya ölçüsü × derinlik (okunur bir alt sınırla); tilki 74 birim eninde
  const FAN: Record<string, string> = { bear: 'ayi', deer: 'geyik', fox: 'tilki', squirrel: 'sincap-kaya', rabbit: 'tavsan', owl: 'baykus' }
  const af = (y: number) => Math.max(d(y), narrow ? 0.62 : 0.8 * u)
  const aS = (y: number) => af(y) * 74 / FA.tilki.w
  const aCol = (c: string) => (night ? nightOf(c) : c), aKey = night ? 'n' : 'd'
  const animal = (kind: string, x: number, y: number, part = FAN[kind]) => {
    const A = FA[part], s = aS(y), w = A.w * s, h = A.h * s
    const faces = FA_RIGHT[part]
    const flip = faces === undefined ? false : faces ? x > W / 2 : x < W / 2
    objs.push({ y: y + 0.3, svg: tap(kind, x, y, y - h, w, faSvg(part, x, y, s, flip, aCol, aKey), 'fm-an') })
    taken.push({ x, y, rad: w * 0.5, top: y - h })
    return { w, h, s, flip }
  }
  const glow = (x: number, y: number, rr: number, cls = 'fm-flk', op = 1) => night ? `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(rr)}" fill="url(#fmGlow)" class="${cls}"${op < 1 ? ` opacity="${op}"` : ''}/>` : ''

  // ---- Gökyüzü, bulutlar, kuşlar, uzak tepeler (arka) ----
  let back = `<rect x="-10" y="-10" width="${W + 20}" height="${yh + 60}" fill="url(#fmSky)"/>`
  back += `<path d="${skyStripes(W, yh, r)}" fill="${T.stripe}" opacity="${night ? 0.35 : 0.7}"/>`
  if (night) {
    let st = ''
    for (let i = 0; i < Math.round(W / 14); i++) st += `<circle cx="${f1(r() * W)}" cy="${f1(15 + r() * (yh - 110))}" r="${f1(0.8 + r() * 1.6)}" fill="#fff8dc"${r() < 0.35 ? ` class="fm-tw" style="animation-delay:-${(r() * 4).toFixed(1)}s"` : ''}/>`
    back += st
  }
  const clouds: [number, number, number, string][] = [[0.3, 54, 1.0, 'bulut-01'], [0.62, 30, 0.8, 'bulut-02'], [0.5, 112, 0.7, 'bulut-02']]
  for (const [fx, y, s, n0] of clouds) back += `<g opacity="${night ? 0.3 : 1}">${use(n0, 0, fx * W, y * u, s * u)}</g>`
  // uzak tepeler (3 ton, serideki gibi)
  back += `<path d="${hillPath(W, yh - 70 * u, 55 * u, 0.006, k * 1.3, yh + 40)}" fill="${T.hill[0]}"/>`
  // Ufuk ormanı: 3 kat, uzaktan öne koyulaşır; boylar değişken, aralarda boşluk;
  // her katın alt kenarı yumuşak, açık renkli sise karışır (ünite sayfasındaki uzak orman gibi)
  const mist = (y0: number, y1: number, op: number, ph: number) => {
    let top = `M-20 ${f1(y0)}`, bot = ''
    for (let x = -20; x <= W + 20; x += 20) {
      top += ` L${x} ${f1(y0 + Math.sin(x * 0.011 + ph) * 3.5 * u + Math.sin(x * 0.031 + ph * 2) * 2 * u)}`
      bot = ` L${x} ${f1(y1 + Math.sin(x * 0.008 + ph + 1) * 3 * u)}` + bot
    }
    return P_(T.stripe, top + bot + 'Z', ` opacity="${op}"`)
  }
  const hz = (y: number) => y + (r() - 0.5) * 5 * u
  {
    // 1. kat (en uzak): serinin uzak ağaç siluetleri, tepenin açık tonunda
    let gg = ''
    for (let x = -30; x < W + 30; ) {
      const n0 = r() < 0.5 ? 'uzak-agac-01' : 'uzak-agac-02', s = u * (0.24 + r() * 0.26) * (r() < 0.18 ? 1.35 : 1)
      gg += `<use href="#fp-${n0}-sil" transform="translate(${f1(x)} ${f1(hz(yh - 34 * u))}) scale(${(r() < 0.5 ? -s : s).toFixed(3)} ${s.toFixed(3)})"/>`
      x += partW(n0) * s * (r() < 0.2 ? 0.9 + r() * 0.4 : 0.35 + r() * 0.3)
    }
    back += `<g fill="${T.hill[0]}">${gg}</g>` + mist(yh - 44 * u, yh - 20 * u, 0.6, k)
    // 2. kat: serinin ağaçları tek renk, tepenin orta tonunda
    gg = ''
    for (let x = -40; x < W + 40; ) {
      const n0 = TREES[Math.floor(r() * TREES.length)], hgt = (46 + r() * 40) * u * (r() < 0.15 ? 1.3 : 1), s = hgt / partH(n0)
      gg += `<use href="#fp-${n0}-sil" transform="translate(${f1(x)} ${f1(hz(yh - 10 * u))}) scale(${(r() < 0.5 ? -s : s).toFixed(4)} ${s.toFixed(4)})"/>`
      x += partW(n0) * s * (r() < 0.15 ? 0.95 + r() * 0.5 : 0.4 + r() * 0.25)
    }
    back += `<g fill="${T.hill[1]}">${gg}</g>` + mist(yh - 22 * u, yh + 2 * u, 0.5, k + 2)
  }
  {
    // gökte süzülen kuş sürüsü (prototipteki gibi tek sürü, 26 sn)
    const kb = FP['kus'], ks = 0.34 * u
    let birds = ''
    for (const [dx, dy, sc] of [[0, 0, 1], [38, -14, 0.8], [70, 6, 0.65]] as [number, number, number][]) {
      birds += `<g transform="translate(${f1(dx * u)} ${f1(dy * u)}) scale(${(ks * sc).toFixed(3)})"><g class="fm-flapb">${kb.p.map(([c, dd]) => `<path fill="${night ? nightOf(FP_PAL[c]) : FP_PAL[c]}" d="${dd}"/>`).join('')}</g></g>`
    }
    back += `<g transform="translate(${f1(W * 0.5)} ${f1(70 * u)})"><g class="fm-glide" style="--gx:${f1(W * 0.7)}px;--gy:${f1(60 * u)}px">`
      + `<g class="fm-t" data-k="birds" style="transform-origin:0 0">${birds}<rect x="-10" y="-30" width="${f1(110 * u)}" height="60" fill="transparent"/></g></g></g>`
  }

  // ---- Zemin: serideki katmanlı yeşil bantlar, açık lekeler, "v" otlar ----
  let ground = `<rect x="-10" y="${yh - 2}" width="${W + 20}" height="${secH - yh + 12}" fill="${T.ground}"/>`
  {
    // 3. kat (ufkun en yakını): serinin ağaçları iki tonlu uzak renkte, öbek öbek
    let gg = '', inGroup = 0
    for (let x = -40; x < W + 40; ) {
      const n0 = TREES[Math.floor(r() * TREES.length)], hgt = (40 + r() * 32) * u * (r() < 0.15 ? 1.3 : 1), s = hgt / partH(n0)
      gg += use(n0, 'h', x, hz(yh + 10 * u), s, r() < 0.5)
      const w = partW(n0) * s
      if (++inGroup >= 2 + Math.floor(r() * 3)) { inGroup = 0; x += w * (0.8 + r() * 0.8) } else x += w * (0.42 + r() * 0.2)
    }
    ground += gg + mist(yh - 14 * u, yh + 12 * u, 0.6, k + 4)
  }
  ground += P_(T.dark, `M-20 ${f1(yh + 16 * u)} H${W + 20} V${f1(yh + 34 * u)} H-20Z`, ' opacity=".3"')
  {
    // 4. kat (en önde): serinin RENKLİ ağaçları — düz duvar değil: öbek öbek,
    // boylar ve dip hizaları değişken, öbekler arasında arkadaki silik katlar
    // görünür; dipleri çalı ve eğreltiyle kırılır (keskin taban çizgisi olmasın)
    let gg = '', bush = '', inGroup = 0, gs = 2 + Math.floor(r() * 3)
    for (let x = -30 - r() * 40; x < W + 40; ) {
      const n0 = TREES[Math.floor(r() * TREES.length)], hgt = (58 + r() * 46) * u * (r() < 0.18 ? 1.3 : 1), sc = hgt / partH(n0)
      const by = yh + (20 + r() * 14) * u, w = partW(n0) * sc
      const onPath = nearPath(x, by, w * 0.32)                       // yolun ormana girdiği yer açık kalır
      if (!onPath) gg += use(n0, Math.floor(r() * 3), x, by, sc, r() < 0.5)
      if (!onPath && r() < 0.6) {
        const bn = r() < 0.5 ? 'cali-04' : r() < 0.5 ? 'cali-02' : 'egrelti'
        bush += use(bn, Math.floor(r() * 3), x + (r() - 0.5) * w * 0.6, by + (2 + r() * 5) * u, (bn === 'egrelti' ? 0.32 : 0.2) * u * (0.8 + r() * 0.5), r() < 0.5)
      }
      if (++inGroup >= gs) { inGroup = 0; gs = 2 + Math.floor(r() * 3); x += w * (0.9 + r() * 1.1) }
      else x += w * (0.38 + r() * 0.22)
    }
    ground += gg + bush
  }
  for (let i = 0; i < 9; i++) {
    const t = (i + 0.5) / 9, y = yh + 26 * u + t * t * (secH - yh), th = (14 + 40 * t) * u, a = r() * 6
    let top = `M-20 ${f1(y)}`, bot = ''
    for (let x = -20; x <= W + 20; x += 24) {
      top += ` L${x} ${f1(y + Math.sin(x * 0.006 + a) * 10 * u * (0.4 + t))}`
      bot = ` L${x} ${f1(y + th + Math.sin(x * 0.005 + a + 1.3) * 12 * u * (0.4 + t))}` + bot
    }
    ground += P_(i % 3 === 2 ? T.dark : i % 2 ? T.band : T.band2, top + bot + 'Z', ` opacity="${i % 3 === 2 ? 0.45 : 0.6}"`)
  }
  let spots = '', ticks = ''
  for (let i = 0; i < Math.round(W * secH / 26000); i++) {
    const x = r() * W, y = yh + 34 * u + r() * (secH - yh - 34 * u), s = d(y)
    if (nearPath(x, y, 10) || nearCreek(x, y, 6)) continue
    spots += ell(x, y, (9 + r() * 16) * s, (3 + r() * 4) * s)
  }
  for (let i = 0; i < Math.round(W * secH / 9000); i++) {
    const x = r() * W, y = yh + 34 * u + r() * (secH - yh - 34 * u), s = d(y) * 0.9
    if (nearPath(x, y, 6) || nearCreek(x, y, 4)) continue
    ticks += `M${f1(x - 4 * s)} ${f1(y - 5 * s)} L${f1(x)} ${f1(y)} L${f1(x + 4 * s)} ${f1(y - 5 * s)} L${f1(x + 2.6 * s)} ${f1(y - 5 * s)} L${f1(x)} ${f1(y - 2 * s)} L${f1(x - 2.6 * s)} ${f1(y - 5 * s)}Z`
  }
  ground += P_(T.spot, spots, ' opacity=".55"') + P_(T.tick, ticks, ' opacity=".6"')

  // ---- Dere + havuz (zemin katmanı; üstündeki her şey önünde durur) ----
  const Lf: string[] = [], Rt: string[] = [], Li: string[] = []
  for (let i = 0; i < cr.length; i++) {
    const p = cr[i], n = cr[Math.min(cr.length - 1, i + 1)], o = cr[Math.max(0, i - 1)]
    let dx = n.x - o.x, dy = n.y - o.y
    const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len
    const h = hw(p.y) * (i < 6 ? 0.6 + 0.4 * (i / 6) : 1)
    Lf.push(`${f1(p.x - dy * h)} ${f1(p.y + dx * h)}`); Rt.push(`${f1(p.x + dy * h)} ${f1(p.y - dx * h)}`)
    Li.push(`${f1(p.x + dy * h * 0.55)} ${f1(p.y - dx * h * 0.55)}`)
  }
  const outline = 'M' + Lf.join(' L') + ' L' + [...Rt].reverse().join(' L') + 'Z'
  // havuz (şelalenin dibinde)
  let water = P_(T.waterEdge, outline, ` transform="translate(0 ${f1(4 * u)})"`)
  water += P_(T.water, outline)
  // açık şerit (üst kıyıya yakın ışık)
  water += P_(T.water2, 'M' + Rt.join(' L') + ' L' + [...Li].reverse().join(' L') + 'Z', ' opacity=".45"')
  // su çizgileri: derede 16 nokta (prototipteki gibi akar; kışın yok)
  if (!winter) {
    let rip = ''
    for (let i = 0; i < 16; i++) {
      const p = cr[Math.round(8 + (i / 15) * (cr.length - 14))], s = 0.5 + L.depth(p.y) * 0.7
      rip += `<path class="fm-rip" d="M${f1(p.x - 12 * s * u)} ${f1(p.y)} q${f1(12 * s * u)} ${f1(-4 * s * u)} ${f1(24 * s * u)} 0" style="--dx:${f1((24 + r() * 20) * s)}px;animation-duration:${(2.4 + r() * 1.2).toFixed(1)}s;animation-delay:-${(r() * 3).toFixed(1)}s"/>`
    }
    water += `<g fill="none" stroke="${night ? nightOf('#f4fbff') : '#f4fbff'}" stroke-width="${f1(3.4 * u)}" stroke-linecap="round">${rip}</g>`
  } else {
    // kış: donuk dere, buz lekeleri
    let ice = ''
    for (let i = 0; i < 10; i++) { const p = cr[Math.round(10 + (i / 9) * (cr.length - 20))], s = 0.5 + L.depth(p.y); ice += ell(p.x + (r() - 0.5) * 10, p.y, (10 + r() * 14) * s * u, 2.6 * s * u) }
    water += P_('#ffffff', ice, ' opacity=".8"')
  }
  // basamak taşları ve nilüferler (köprüden uzakta)
  let stones = ''
  for (let i = 0; i < 9; i++) {
    const p = cr[Math.round(16 + r() * (cr.length - 24))]
    if (Math.hypot(p.x - bridge.x, p.y - bridge.y) < 70 * u) continue
    const s = (0.5 + L.depth(p.y)) * u
    stones += ell(p.x + (r() - 0.5) * hw(p.y), p.y + (r() - 0.5) * hw(p.y) * 0.6, (6 + r() * 5) * s, (3 + r() * 2) * s)
  }
  water += P_(T.rock, stones)
  if (!winter) {
    for (let i = 0; i < 6; i++) {
      const p = cr[Math.round(20 + r() * (cr.length - 28))]
      if (Math.hypot(p.x - bridge.x, p.y - bridge.y) < 80 * u) continue
      const s = (0.5 + L.depth(p.y)) * u, q = (11 + r() * 5) * s, x = p.x + (r() - 0.5) * hw(p.y) * 0.8, y = p.y + (r() - 0.5) * hw(p.y) * 0.5
      water += `<g class="fm-pad">${P_(night ? nightOf('#567e40') : '#567e40', `M${f1(x)} ${f1(y)} L${f1(x + q)} ${f1(y - q * 0.12)} A${f1(q)} ${f1(q * 0.42)} 0 1 1 ${f1(x + q * 0.7)} ${f1(y - q * 0.36)}Z`)}`
        + (r() < 0.6 ? `<circle cx="${f1(x - q * 0.2)}" cy="${f1(y - q * 0.1)}" r="${f1(4.2 * s)}" fill="${nm(r() < 0.5 ? 0 : 1)}"/><circle cx="${f1(x - q * 0.2)}" cy="${f1(y - q * 0.1)}" r="${f1(1.7 * s)}" fill="#fec031"/>` : '') + '</g>'
    }
  }
  // kıyıda sazlar ve otlar (alt kıyıda; önde durur)
  for (let i = 0; i < Math.round(cr.length / 9); i++) {
    const p = cr[Math.round(10 + r() * (cr.length - 14))]
    if (Math.hypot(p.x - bridge.x, p.y - bridge.y) < 90 * u || p.x < -10 || p.x > W + 10) continue
    const by = p.y + hw(p.y) * 0.85, s = (0.45 + L.depth(p.y) * 0.8) * u
    if (hit(p.x - 10, by - 40 * s, p.x + 10, by)) continue
    objs.push({ y: by, svg: r() < 0.45 ? reedsSvg(T, p.x, by, s, r) : use('ot', r() < 0.5 ? 0 : 2, p.x, by, 0.42 * s, r() < 0.5) })
  }

  // ---- Taş yol (24 Aralık) ----
  // Kesintisiz yol şeridi yok (kahverengi şerit iki kez denendi, çok dikkat çekiyordu): duraktan
  // durağa çimene gömülü yassı taşlar. Renkler zeminin kendi tonlarından; kışın taşların üstü karlı.
  const cxAt = (y: number) => {
    let a = 0, b = P.length - 1
    while (b - a > 1) { const m = (a + b) >> 1; if (P[m].y < y) a = m; else b = m }
    const t = clamp((y - P[a].y) / Math.max(1, P[b].y - P[a].y), 0, 1)
    return P[a].x + (P[b].x - P[a].x) * t
  }
  const blob = (x: number, y: number, rx: number, ry: number, ph: number) => {
    const q: [number, number][] = Array.from({ length: 14 }, (_, i) => { const a = i / 14 * Math.PI * 2, m = 1 + 0.07 * Math.sin(a * 2 + ph) + 0.05 * Math.sin(a * 3 + ph * 2); return [x + Math.cos(a) * rx * m, y + Math.sin(a) * ry * m] })
    return `M${f1((q[13][0] + q[0][0]) / 2)} ${f1((q[13][1] + q[0][1]) / 2)} ` + q.map((a, i) => { const b = q[(i + 1) % 14]; return `Q${f1(a[0])} ${f1(a[1])} ${f1((a[0] + b[0]) / 2)} ${f1((a[1] + b[1]) / 2)}` }).join(' ') + 'Z'
  }
  let path = ''
  const soft = winter ? (night ? nightOf('#c2e4ea') : '#c2e4ea') : autumn ? T.band2 : T.spot
  const inStop = (x: number, y: number, m = 1) => clearings.some(c => ((x - c.x) / (c.w * 0.6 * m)) ** 2 + ((y - c.y) / (c.h * 0.68 * m)) ** 2 < 1)
  // durak: zeminden bir ton açık, kenarı eriyen küçük düzlük
  clearings.forEach((c, q) => {
    path += P_(T.dark, blob(c.x, c.y + c.h * 0.05, c.w * 0.63, c.h * 0.69, q * 1.3), winter ? ' opacity=".55"' : ' opacity=".5"')
      + P_(winter ? T.band : T.band2, blob(c.x, c.y, c.w * 0.61, c.h * 0.66, q * 1.3)) + P_(winter ? T.ground : soft, blob(c.x - c.w * 0.03, c.y - c.h * 0.05, c.w * 0.46, c.h * 0.44, q * 1.3 + 0.8), winter ? ' opacity=".8"' : ' opacity=".3"')
    if (night) path += `<ellipse cx="${f1(c.x)}" cy="${f1(c.y)}" rx="${f1(c.w * 0.95)}" ry="${f1(c.h * 1.1)}" fill="url(#fmLamp)"/>`
    // arka kıyısında iki üç taş, kış dışında birkaç çiçek
    const s = d(c.y), o = q % 2 ? 1 : -1
    path += [[0.62, -0.42, 11], [0.72, -0.2, 7], [-0.6, 0.5, 8]].map(([fx, fy, w]) => { const x = c.x + o * fx * c.w, y = c.y + fy * c.h; return P_(T.rock, blob(x, y, w * s * 1.5, w * s * 0.85, fx)) + P_(winter ? T.kar : T.rock2, blob(x - 2 * s, y - w * s * 0.26, w * s * 1.0, w * s * 0.42, fx + 1)) }).join('')
    if (!winter) small(autumn ? 'cicekler-01' : q % 2 ? 'cicekler-03' : 'cicekler-02', c.x - o * c.w * 0.68, c.y + c.h * 0.42, 0.3 * s, 0, 'flower')
  })
  // yassı taşlar: duraktan durağa, adım aralığında
  {
    let sh = '', b = '', t = ''
    for (let y = yh + 16 * u, i = 0; y < secH + 40; i++) {
      const s = d(y), x = cxAt(y) + (i % 2 ? 1 : -1) * (5 + r() * 5) * s, w = (17 + r() * 8) * s
      if (!inStop(x, y, 1.16) && Math.abs(y - bridge.y) > 52 * u) { sh += blob(x, y + 2.6 * s, w * 1.04, w * 0.5, i); b += blob(x, y, w, w * 0.46, i); t += blob(x - w * 0.08, y - w * 0.07, w * 0.78, w * 0.3, i + 1) }
      const sl = Math.abs(cxAt(y + 12) - cxAt(y)) / 12
      y += 30 * s / Math.sqrt(1 + (sl * 0.8) ** 2)
    }
    path += P_(winter ? T.tick : T.dark, sh, ' opacity=".55"') + P_(T.rock2, b) + P_(winter ? T.kar : T.spot, t, winter ? '' : ' opacity=".6"')
  }
  // köprü (yolun dereyi geçtiği tek yer)
  {
    const bw = half(bridge.y) * 1.08 + 6 * u, bh = hw(bridge.y) + 16 * u
    const ang = clamp(-bAng, -7, 7)
    objs.push({ y: bridge.y + bh, svg: `<g class="fm-t" data-k="bridge" style="transform-origin:${f1(bridge.x)}px ${f1(bridge.y + bh)}px"><g transform="translate(${f1(bridge.x)} ${f1(bridge.y)}) rotate(${f1(ang)})">${bridgeSvg(T, bw, bh, u)}</g></g>` })
    boxes.push([bridge.x - bw - 20, bridge.y - bh - 20, bridge.x + bw + 20, bridge.y + bh + 10])
  }

  // ---- Şelaleli kayalık (çizim sohbetinden) + yanında el sallayan ayı ----
  {
    const sKey = season + aKey
    const wfCol = (c: string) => {
      const m: Record<string, string> = { '#87d0cc': T.water, '#6abcb1': T.water2, '#7b8052': T.rock, '#a7b480': T.rock2 }
      if (m[c]) return m[c]
      const c2 = c === '#bdce96' ? c : leafColor(c, season, 0)
      return night ? nightOf(c2) : c2
    }
    const hw0 = FA.selale.w * wfS / 2, ht0 = FA.selale.h * wfS
    const inner = faSvg('selale', wfx, wfY, wfS, wfFlip, wfCol, sKey)
    objs.push({ y: wfY, svg: `<g class="fm-t" data-k="falls" style="transform-origin:${f1(wfx)}px ${f1(wfY)}px">${inner}</g>` })
    taken.push({ x: wfx, y: wfY, rad: hw0 * 0.9, top: wfY - ht0 })
    boxes.push([wfx - hw0, wfY - ht0, wfx + hw0, wfY + 8 * u])
    // kayalığın arkasında serinin ağaçları: şelale ormanın içinden çıkıyormuş gibi
    tree(wfx + sd * hw0 * 0.55, wfY - ht0 * 0.42, ht0 * 1.55, 'agac-06', 2, sd > 0, 'fm-sw', false)
    tree(wfx - sd * hw0 * 0.5, wfY - ht0 * 0.5, ht0 * 1.3, 'agac-02', 1, sd < 0, 'fm-sw', false)
    tree(wfx + sd * hw0 * 0.05, wfY - ht0 * 0.62, ht0 * 1.35, 'agac-08', 0, false, 'fm-sw', false)
    const bp = place(wfx - sd * (hw0 + 30 * u), wfY - 4 * u, 30 * u, 90 * u)
    if (bp) animal('bear', bp.x, bp.y)
  }

  // ---- Ağaç evler ve kulübe: çizim sohbetinden gelen parçalar (agac-ev-1, agac-ev-2, kulube) ----
  // Ağacıyla birlikte tek parça; yalnız taç (fa-tac) ve asılı fener (fa-fener) sallanır (CSS).
  // Renk: yapraklar mevsimle (leafColor), gece her şey nightOf; camlar gece sarı yanar.
  const hKey = season + (night ? 'n' : 'd')
  const hCol = (c: string) => {
    if (c === '#c6e8ea' && night) return '#fec031'
    const c2 = leafColor(c, season, 0)
    return night ? nightOf(c2) : c2
  }
  const house = (tx: number, ty: number, part: 'agac-ev-1' | 'agac-ev-2', rope: boolean) => {
    const A = FA[part]
    const s0 = d(ty) * (narrow ? 0.78 : 1), hgt = (part === 'agac-ev-2' ? 500 : 430) * s0, ks = hgt / A.h, w = A.w * ks
    const at = place(tx, ty, w * (narrow ? 0.26 : 0.36), hgt * (narrow ? 0.5 : 0.85), 1.4) ?? (narrow ? { x: tx, y: ty } : null)
    if (!at) return null
    const flip = at.x > W / 2                                   // sundurma/merdiven yanı kenara bakar
    const P = (px: number, py: number) => ({ x: at.x + (flip ? -1 : 1) * (px - A.ax) * ks, y: at.y + (py - A.ay) * ks })
    let inner = faSvg(part, at.x, at.y, ks, flip, hCol, hKey)
    if (part === 'agac-ev-2') { const f = P(120, 528); inner += glow(f.x, f.y, 40 * s0) }
    objs.push({ y: at.y, svg: tap('treehouse', at.x, at.y, at.y - hgt, w, inner) })
    taken.push({ x: at.x, y: at.y, rad: w * 0.4, top: at.y - hgt })
    boxes.push([at.x - w * 0.32, at.y - hgt, at.x + w * 0.32, at.y + 6])
    if (rope) {
      // asma köprü: platformun sundurma ucundan dış kenara (derenin üstünden)
      const p = P(80, 568), ex0 = flip ? W + 20 : -20
      if (Math.abs(ex0 - p.x) > 40 * u) objs.push({ y: at.y - 0.5, svg: ropeBridgeSvg(T, p.x, p.y, ex0, p.y - 10 * s0, s0) })
    }
    return { x: at.x, y: at.y, s0, hgt, flip, w, ks, P }
  }
  // 1. bölümde karşı yanda, üstte Luna'nın ağaç evi durur (yuva; TreeHouseOutside'daki çizim).
  // Dokunma KidsTopics'teki .kf-ev düğmesinden: yuvaya girer.
  const nest = () => {
    const { x, y, w, h } = L.ev, ks = h / TH_H
    objs.push({ y, svg: P_(T.dark, ell(x, y + 2 * u, w * 0.46, h * 0.022), ' opacity=".35"')
      + `<svg class="th" x="${f1(x - (TH_W / 2 + 40) * ks)}" y="${f1(y - (TH_H + 20) * ks)}" width="${f1(696 * ks)}" height="${f1(923 * ks)}" viewBox="${TH_VB}">${treeHouseSvg(season, night)}</svg>` })
    taken.push({ x, y, rad: w * 0.5, top: y - h })
    boxes.push([x - w * 0.5, y - h, x + w * 0.5, y + 8 * u])
    return { x, y, s0: d(y), hgt: h, flip: true, w: w * 0.8, ks, P: (px: number, py: number) => ({ x: x + (px - TH_W / 2) * ks, y: y + (py - TH_H) * ks }) }
  }
  // Öteki bölümlerde: ağaç ev 1 (merdivensiz) + tavşan + mantarlar; gece kovukta baykuş
  const h1 = k === 0 ? nest() : house(ox(narrow ? 0.12 : 0.2), cy[1] + (cy[2] - cy[1]) * 0.55, 'agac-ev-1', false)
  if (h1) {
    if (night) {
      // baykuş evin kovuğunda: çapası kovuğun ortası, kovuk parçadakinin 0,9 katı; kendi kovuğu gizli.
      // Luna'nın evinde kovuk yok: baykuş sol dala konar.
      const o = k === 0 ? h1.P(136, 487) : h1.P(215, 530), os = h1.ks * 0.9, A = FA.baykus
      objs.push({ y: h1.y + 0.4, svg: tap('owl', o.x, o.y, o.y - A.ay * os, A.w * os, `<g class="fm-owl-in">${faSvg('baykus', o.x, o.y, os, false, aCol, aKey)}</g>`, 'fm-an') })
    }
    const inw = h1.x < W / 2 ? 1 : -1
    const rp = place(h1.x + inw * (h1.w * 0.45 + 24 * u), h1.y + 10 * u, 18 * u, 46 * u)
    if (rp) animal('rabbit', rp.x, rp.y)
    // Luna'nın evinin önü ve yola bakan yanı açık çayır kalsın (ağaç öbeği gelmesin)
    if (k === 0) boxes.push([h1.x - L.ev.w * 0.95, h1.y - L.ev.h * 0.3, h1.x + L.ev.w * 0.5, h1.y + 95 * u])
    if (!winter) {
      small('mantar-01', h1.x + inw * h1.w * 0.22, h1.y + 6 * u, 0.36 * d(h1.y), 0, 'mushroom')
      small('mantar-02', h1.x + inw * h1.w * 0.32, h1.y + 12 * u, 0.26 * d(h1.y), 0, 'mushroom')
    }
    small('cali-02', h1.x - inw * h1.w * 0.25, h1.y + 8 * u, 0.42 * d(h1.y), Math.floor(r() * 3))
  }

  // ---- Karşı yan, ortada: kütük kulübe + kamp ateşi + kıvrılmış tilki ----
  {
    const ty = cy[3] + (cy[4] - cy[3]) * 0.5
    const s0 = d(ty) * (narrow ? 0.85 : 1.25)
    const K = FA.kulube, ks = s0 * 0.6                          // kulübe ~230·s0 eninde
    const cab = place(ox(narrow ? 0.13 : 0.19), ty, 112 * s0, 190 * s0, 1.4) ?? (narrow ? { x: ox(0.12), y: ty } : null)
    if (cab) {
      const chX = cab.x + (279 - K.ax) * ks, chY = cab.y - (K.ay - 8.5) * ks   // baca ağzının ortası
      let smoke = ''
      for (let i = 0; i < 3; i++) smoke += `<circle class="fm-puff" cx="${f1(chX)}" cy="${f1(chY)}" r="${f1(14 * s0)}" fill="url(#fmSmoke)" style="animation-delay:-${(i * 1.5).toFixed(1)}s"/>`
      const inner = faSvg('kulube', cab.x, cab.y, ks, false, hCol, hKey)
        + glow(cab.x, cab.y - 40 * s0, 120 * s0, '', 0.6) + glow(cab.x + (278 - K.ax) * ks, cab.y - (K.ay - 224) * ks, 30 * s0)
      // kulübenin arkasında serinin bir ağacı
      const sdir = cab.x > W / 2 ? 1 : -1
      tree(cab.x + sdir * 92 * s0, cab.y - 30 * s0, 300 * d(cab.y), 'agac-07', 2, sdir < 0, 'fm-sw', false)
      objs.push({ y: cab.y, svg: `<g class="fm-smoke">${smoke}</g>` })
      objs.push({ y: cab.y + 0.1, svg: tap('cabin', cab.x, cab.y, cab.y - K.ay * ks, K.w * ks, inner) })
      taken.push({ x: cab.x, y: cab.y, rad: 112 * s0, top: cab.y - K.ay * ks })
      boxes.push([cab.x - 112 * s0, cab.y - K.ay * ks, cab.x + 112 * s0, cab.y + 6])
      // ateş: kulübenin yola bakan yanında; tilki öbür önde
      const fs = s0 * 0.8
      const fp = place(cab.x - sdir * 150 * s0, cab.y + 18 * s0, 30 * fs, 60 * fs)
      if (fp) {
        const inner2 = glow(fp.x, fp.y - 20 * fs, 110 * fs) + `<g transform="translate(${f1(fp.x)} ${f1(fp.y)}) scale(${fs.toFixed(3)})">${fireSvg(T)}</g>`
        objs.push({ y: fp.y, svg: tap('fire', fp.x, fp.y, fp.y - 60 * fs, 60 * fs, inner2) })
        taken.push({ x: fp.x, y: fp.y, rad: 30 * fs, top: fp.y - 60 * fs })
      }
      const xp = place(cab.x + sdir * 40 * s0, cab.y + 30 * s0, 34 * af(cab.y), 40 * af(cab.y))
      if (xp) animal('fox', xp.x, xp.y)
    }
  }

  // ---- Şelale yanı, üst-orta: kaya üstünde sincap ----
  {
    const rp = place(wfx - sd * FA.selale.w * wfS * 0.3, wfY + 30 * u, 26 * u, 40 * u)
    if (rp) {
      animal('squirrel', rp.x, rp.y, 'sincap-kaya')
    }
  }

  // ---- Şelale yanı, ortada: kuleli ağaç ev 2 (merdiven, asılı fener) + asma köprü ----
  house(ex(narrow ? 0.2 : 0.27), cy[3] + (cy[4] - cy[3]) * 0.35, 'agac-ev-2', true)

  // ---- Karşı yan, dere çıkışında su içen geyik; altında kütük üstünde sincap ----
  {
    let best: Pt | null = null
    for (const p of cr) if ((sd < 0 ? p.x > W * 0.6 : p.x < W * 0.4) && p.x > W * 0.06 && p.x < W * 0.94) {
      const t = sd < 0 ? (p.x - W * 0.6) / (W * 0.34) : (W * 0.4 - p.x) / (W * 0.34)
      if (t > 0.35 && t < 0.75 && !best) best = p
    }
    if (best) {
      const by = best.y + hw(best.y) + 4 * u
      const dp = place(best.x, by, 56 * af(by), 60 * af(by), 0.8, true)
      if (dp) {
        // ağzı derenin kıyısına değsin: ağız ucu (parçada 303,187) altındaki dere kenarına göre boy ayarı
        const gs = aS(dp.y), dir = dp.x > W / 2 ? -1 : 1, mx = dp.x + dir * (303 - FA.geyik.ax) * gs
        let near: Pt | null = null
        for (const p of cr) if (Math.abs(p.y - dp.y) < 160 * u && (!near || Math.abs(p.x - mx) < Math.abs(near.x - mx))) near = p
        let gy = dp.y
        if (near && Math.abs(near.x - mx) < 30 * u) {
          const want = near.y + hw(near.y) * 0.55 + (FA.geyik.h - 187) * gs
          if (Math.abs(want - dp.y) < 50 * u) gy = want
        }
        animal('deer', dp.x, gy)
        tree(dp.x + (sd < 0 ? 1 : -1) * 90 * d(dp.y), dp.y - hw(dp.y) * 2.6, 260 * d(dp.y), 'agac-03', 1, sd > 0, 'fm-sw', false)
      }
    }
    const lp = place(ox(narrow ? 0.14 : 0.2), yX + g * 0.3, 40 * d(yX), 50 * d(yX))
    if (lp) {
      animal('squirrel', lp.x, lp.y, 'sincap-kutuk')
    }
  }

  // ---- Şelale yanı, altta: mantar ev + çiçekler ----
  {
    const ty = (yX + cy[7]) / 2 + g * 0.25
    const s0 = d(ty) * 0.9
    const mh = place(ex(narrow ? 0.14 : 0.2), ty, 70 * s0, 140 * s0, 1.3)
    if (mh) {
      small('mantar-ev', mh.x, mh.y, s0, 0, 'mushroom')
      if (night) objs.push({ y: mh.y + 0.2, svg: `<circle cx="${f1(mh.x)}" cy="${f1(mh.y - 40 * s0)}" r="${f1(90 * s0)}" fill="url(#fmGlow)" opacity=".6"/>` })
      const inw = mh.x < W / 2 ? 1 : -1
      if (!winter) {
        small('cicekler-02', mh.x + inw * 80 * s0, mh.y + 6 * s0, 0.5 * s0)
        small('mantar-01', mh.x - inw * 70 * s0, mh.y + 4, 0.42 * s0, 0, 'mushroom')
      }
      tree(mh.x - inw * 40 * s0, mh.y - 30 * s0, 330 * d(mh.y), 'agac-06', 0, inw > 0, 'fm-sw', false)
      taken.push({ x: mh.x, y: mh.y, rad: 80 * s0, top: mh.y - 150 * s0 })
    }
  }

  // ---- Çayır öbekleri: ünite sayfası sahnesindeki gibi elle kurulmuş küçük
  // topluluklar (iri bir ağaç + yanında küçüğü + dibinde çalı, eğrelti, mantar,
  // çiçek). Rastgele serpme değil: her ünitenin karşı yanındaki açık çayıra, ufuk
  // ile ilk ünite arasına ve bölüm sonuna birer öbek; sıra ve tür sabit. Yol,
  // üniteler ve dere açık kalır (place() korur). Kışın çiçek/mantar yok, kar var.
  {
    const MT = ['agac-01', 'agac-05', 'agac-09', 'agac-03', 'agac-08', 'agac-02']
    const KIND = ['A', 'B', 'C', 'B', 'A', 'C', 'A', 'B', 'C', 'A', 'B', 'C']
    const anchors: (Pt & { sm?: boolean })[] = []
    const ytop = (cy[0] + yh) / 2 + 20 * u
    anchors.push({ x: W * 0.3, y: ytop }, { x: W * 0.7, y: ytop + 14 * u })
    clearings.forEach((c, jj) => {
      // ünitenin (etiketiyle birlikte) iki yanındaki açık çayırdan geniş olanı
      const left = c.x <= W / 2, lw = 150 * Math.min(1, u + 0.1)
      const lo = left ? c.x - c.w * 0.7 : c.x - c.w / 2 - lw, hi = left ? c.x + c.w / 2 + lw : c.x + c.w * 0.7
      const sp: [number, number][] = [[W * 0.12, lo - 14 * u], [hi + 14 * u, W * 0.88]]
      const [a0, a1] = sp[0][1] - sp[0][0] > sp[1][1] - sp[1][0] ? sp[0] : sp[1]
      if (a1 - a0 > (narrow ? 44 : 110) * u) anchors.push({ x: (a0 + a1) / 2, y: c.y + (jj < 7 ? (cy[jj + 1] - c.y) * 0.2 : 30 * u), sm: a1 - a0 < 150 * u })
    })
    const yb = (cy[7] + secH) / 2
    anchors.push({ x: W * 0.28, y: yb }, { x: W * 0.72, y: yb + 20 * u })
    let n = 0
    anchors.forEach((a, ai) => {
      const kind = a.sm ? 'B' : KIND[ai % KIND.length], s0 = d(a.y) * (narrow ? 0.8 : 1)
      const big = kind === 'A' ? 250 : kind === 'C' ? 205 : 0
      const at = place(a.x, a.y, (big ? 62 : 46) * s0, (big || 70) * s0, 0.7)
      if (!at) return
      const inw = at.x < W / 2 ? 1 : -1                          // yola doğru yön
      const tn = (q: number) => MT[(n + q) % MT.length], v = n % 3
      if (kind === 'A') {
        tree(at.x - inw * 58 * s0, at.y - 14 * s0, 175 * s0, tn(1), (v + 1) % 3, inw < 0, 'fm-sw', false)
        tree(at.x, at.y, 250 * s0, tn(0), v, inw > 0, 'fm-sw')
        small('cali-02', at.x + inw * 52 * s0, at.y + 6 * s0, 0.36 * s0, v)
        small('egrelti', at.x - inw * 34 * s0, at.y + 10 * s0, 0.42 * s0, v)
        if (!winter) {
          small('mantar-03', at.x + inw * 22 * s0, at.y + 12 * s0, 0.36 * s0, 0, 'mushroom')
          small(autumn ? 'cicekler-01' : 'cicekler-03', at.x + inw * 84 * s0, at.y + 16 * s0, 0.36 * s0, 0, 'flower')
        }
      } else if (kind === 'C') {
        tree(at.x - 40 * s0, at.y - 6 * s0, 205 * s0, tn(2), v, false, 'fm-sw')
        tree(at.x + 42 * s0, at.y + 4 * s0, 180 * s0, tn(3), (v + 2) % 3, true, 'fm-sw', false)
        small('ot', at.x + inw * 82 * s0, at.y + 12 * s0, 0.4 * s0, v)
        small('cali-01', at.x - inw * 78 * s0, at.y + 10 * s0, 0.3 * s0, v)
        if (!winter) small(spring ? 'cicekler-05' : 'cicekler-02', at.x, at.y + 18 * s0, 0.34 * s0, 0, 'flower')
      } else {
        small('cali-04', at.x, at.y, 0.34 * s0, v)
        small('cali-01', at.x + inw * 44 * s0, at.y + 8 * s0, 0.32 * s0, (v + 1) % 3)
        small('egrelti', at.x - inw * 40 * s0, at.y + 6 * s0, 0.4 * s0, v)
        if (!winter) {
          small('mantar-01', at.x + inw * 12 * s0, at.y + 16 * s0, 0.3 * s0, 0, 'mushroom')
          small('mantar-03', at.x + inw * 30 * s0, at.y + 18 * s0, 0.24 * s0, 0, 'mushroom')
          small('cicekler-01', at.x - inw * 70 * s0, at.y + 16 * s0, 0.34 * s0, 0, 'flower')
        }
        taken.push({ x: at.x, y: at.y, rad: 60 * s0, top: at.y - 60 * s0 })
      }
      n++
    })
  }

  // ---- Çerçeve: iki yanda yukarıdan aşağı iri seri ağaçları ----
  const FRAME = ['agac-04', 'agac-08', 'agac-06', 'agac-02', 'agac-07', 'agac-03']
  for (const side of [-1, 1]) {
    let fi = side < 0 ? 0 : 3
    const Hf0 = clamp(W * 0.48, 290, 620)
    let y = -1, first = true
    while (y < secH + Hf0 * 0.25) {
      const n0 = FRAME[fi++ % FRAME.length], Hf = Hf0 * (first ? (side < 0 ? 1 : 1.08) : 0.9 + r() * 0.2), s = Hf / partH(n0), wf = partW(n0) * s
      if (first) y = Hf * 0.97                                     // en üstteki ağacın tacı köşeyi sarar
      let vis = clamp(W * 0.16, 60, 220)
      for (let tryi = 0; tryi < 3; tryi++) {
        const xc = side < 0 ? vis - wf / 2 : W - vis + wf / 2
        const x0 = Math.min(xc - wf / 2, xc + wf / 2), x1 = Math.max(xc - wf / 2, xc + wf / 2)
        // şelalenin düşen suyu çerçeve ağacının arkasında kalmasın
        const wfw = FA.selale.w * wfS, wfh = FA.selale.h * wfS
        const onFall = x1 > wfx - wfw * 0.12 && x0 < wfx + wfw * 0.12 && y > wfY - wfh * 0.8 && y - Hf * 0.45 > wfY - wfh * 0.8 && y - Hf < wfY - wfh * 0.2
        if ((!hitUnit(x0, y - Hf, x1, y - Hf * 0.45) && !onFall) || tryi === 2) {
          const inner = use(n0, fi % 3, xc, y, s, side > 0) + (spring && r() < 0.6 ? blossoms(xc, y, wf, Hf) : '')
          objs.push({ y: y + 40 * u, svg: tap('tree', xc, y, y - Hf, wf, inner, 'fm-sw fm-slow') })
          taken.push({ x: xc, y, rad: wf * 0.45, top: y - Hf })
          break
        }
        vis *= 0.6
      }
      y += Hf * (0.78 + r() * 0.12); first = false
    }
  }
  // kenar ormanı: çerçeve ağaçlarının arasında sık, alçak ağaç duvarı (ortası açık kalır)
  for (const side of [-1, 1]) {
    for (let y = yh + 40 * u; y < secH; ) {
      const n0 = TREES[Math.floor(r() * TREES.length)], hgt = (210 + r() * 80) * d(y), s = hgt / partH(n0), w = partW(n0) * s
      const x = side < 0 ? -w * 0.1 + r() * W * 0.035 : W + w * 0.1 - r() * W * 0.035
      const behind = taken.some(t => Math.abs(t.x - x) < (t.rad + w * 0.4) && y > t.y - 4 && y - hgt * 0.7 < t.y)
      if (!behind && !hit(x - w * 0.4, y - hgt, x + w * 0.4, y)) {
        const inner = use(n0, Math.floor(r() * 3), x, y, s, r() < 0.5)
        objs.push({ y, svg: tap('tree', x, y, y - hgt, w, inner) })
      }
      y += (46 + r() * 30) * d(y)
    }
  }

  // ---- Çiçek, ot, çalı (seyrek; yol ve dere kenarında değil) ----
  if (!winter) {
    const fl = ['cicekler-01', 'cicekler-02', 'cicekler-03', 'cicekler-05', 'cicek-04']
    for (let i = 0; i < Math.round(W * (secH - yh) / 52000); i++) {
      const y = yh + 50 * u + r() * (secH - yh - 60 * u), s0 = d(y), x = W * 0.12 + r() * W * 0.76
      if (!free(x, y, 18 * s0, 30 * s0)) continue
      const n0 = fl[Math.floor(r() * (autumn ? 2 : fl.length))]
      small(n0, x, y, (spring ? 0.48 : 0.4) * s0 * (n0 === 'cicek-04' ? 0.6 : 1))
    }
  }
  for (let i = 0; i < Math.round(W * (secH - yh) / 30000); i++) {
    const y = yh + 40 * u + r() * (secH - yh - 40 * u), s0 = d(y), x = r() * W
    if (!free(x, y, 14 * s0, 16 * s0)) continue
    const n0 = winter ? 'cali-01' : r() < 0.4 ? 'ot' : r() < 0.5 ? 'egrelti' : 'cali-03'   // kışın karda koyu leke olmasın
    small(n0, x, y, (winter ? 0.2 : 0.4) * s0, Math.floor(r() * 3))
  }
  // ateşböcekleri (gece, kış hariç; yerinde süzülür)
  let flies = ''
  if (night && !winter) {
    for (let i = 0; i < 26; i++) {
      const x = W * 0.06 + r() * W * 0.88, y = yh + 60 * u + r() * (secH - yh - 80 * u)
      flies += `<g transform="translate(${f1(x)} ${f1(y)})"><g class="fm-ff" style="animation-duration:${(5 + r() * 4).toFixed(1)}s;animation-delay:-${(r() * 9).toFixed(1)}s"><circle r="${f1(7 * u)}" fill="#fff59a" opacity=".25"/><circle r="${f1(2.6 * u)}" fill="#fffbd0"/></g></g>`
    }
  }

  // ---- Tabela (sonraki bölümün adı): bölüm sonunda yolun yanında ----
  {
    const pe = P[P.length - 1], sx0 = pe.x + (pe.x > W / 2 ? -1 : 1) * (L.pw * 0.5 + 80 * u)
    const sp0 = place(sx0, secH - 70 * u, 50 * u, 80 * u, 0.6)
    if (sp0) {
      const left = sp0.x > W / 2, sx = sp0.x, sy = sp0.y
      objs.push({ y: sy, svg: `<g class="fm-t" data-k="sign" style="transform-origin:${f1(sx)}px ${f1(sy)}px"><g transform="translate(${f1(sx)} ${f1(sy)}) scale(${f1(u)})">`
        + P_(T.wood3, 'M-3.5 0 V-50 H3.5 V0Z')
        + P_(T.wood2, left ? 'M-64 -72 H42 V-42 H-64 L-76 -57Z' : 'M-42 -72 H64 L76 -57 L64 -42 H-42Z')
        + P_(T.clear, left ? 'M-62 -70 H40 V-44 H-62 L-73 -57Z' : 'M-40 -70 H62 L73 -57 L62 -44 H-40Z')
        + `<text x="${left ? -16 : 16}" y="-52" text-anchor="middle" class="fm-sign" fill="${T.wood3}">${name.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`
        + (winter ? P_('#ffffff', left ? 'M-64 -72 H42 V-68 H-64Z' : 'M-42 -72 H64 V-68 H-42Z') : '')
        + '</g></g>' })
    }
  }

  // ---- Ön plan: serideki gibi koyu çalı siluetleri, köşelerde iri mantar ve çiçekler ----
  let fore = ''
  const fy = secH + 6
  const fgBits: [string, number, number, number, boolean][] = [
    ['cali-04', -30, fy, 0.75, false], ['egrelti', 20, fy, 1.4, false], ['cali-02', 70, fy + 4, 0.6, false],
    ['cali-04', W + 30, fy, 0.75, true], ['egrelti', W - 20, fy, 1.4, true], ['cali-02', W - 70, fy + 4, 0.6, true],
  ]
  for (const [n0, x, y, s, fl] of fgBits) fore += use(n0, 'fg', x, y, s * u, fl)
  if (!winter) {
    fore += `<g class="fm-t" data-k="mushroom" style="transform-origin:${f1(80 * u)}px ${f1(fy)}px">${use('mantar-02', 0, 80 * u, fy - 4 * u, 0.55 * u)}${use('mantar-01', 0, 126 * u, fy, 0.3 * u, true)}</g>`
    fore += `<g class="fm-t" data-k="flower" style="transform-origin:${f1(W - 90 * u)}px ${f1(fy)}px">${use(autumn ? 'yapraklar-01' : 'cicekler-02', 0, W - 110 * u, fy - 10 * u, 0.75 * u, true)}</g>`
    if (!narrow) fore += `<g class="fm-t" data-k="mushroom" style="transform-origin:${f1(W - 190 * u)}px ${f1(fy)}px">${use('mantar-03', 0, W - 190 * u, fy, 0.42 * u)}</g>`
  } else {
    fore += P_('#ffffff', ell(40 * u, fy - 40 * u, 110 * u, 26 * u) + ell(W - 40 * u, fy - 40 * u, 110 * u, 26 * u), ' opacity=".9"')
  }
  void last

  // derinliğe göre sırala (uzaktan öne)
  objs.sort((p, q) => p.y - q.y)
  const svg = back + ground + water + path + objs.map(o => o.svg).join('') + flies + fore + '<g class="fm-fx"></g>'
  return { svg }
}

// ── Hareket ve dokunma ─────────────────────────────────────────────────────
function useVisible(ref: RefObject<HTMLElement | null>): boolean {
  const [v, setV] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || typeof IntersectionObserver === 'undefined') { setV(true); return undefined }
    const io = new IntersectionObserver(es => setV(es.some(e => e.isIntersecting)), { rootMargin: '200px 0px' })
    io.observe(el)
    return () => io.disconnect()
  }, [ref])
  return v
}
const reduceMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

// Dokununca tepki — prototipteki (orman-haritasi.html) tepkilerin aynısı;
// konuşma balonları yok. Renkler serinin.
const LEAF_C: Record<FSeason, string[]> = {
  yaz: ['#65904d', '#82a568', '#456c34'], ilkbahar: ['#f69471', '#ffffff', '#b1d397'],
  sonbahar: ['#f26438', '#f89b2c', '#fec031'], kis: ['#ffffff', '#dfeccd'],
}
function react(g: SVGGElement, svg: SVGSVGElement, season: FSeason) {
  const k = g.dataset.k ?? ''
  const fx = svg.querySelector('.fm-fx')
  const x = +(g.dataset.x ?? 0), y = +(g.dataset.y ?? 0), top = +(g.dataset.top ?? 0), w = +(g.dataset.w ?? 80)
  const R = (a: number, b: number) => a + Math.random() * (b - a)
  const shake = (a = 2.2) => g.animate([0, a, -a * 0.8, a * 0.6, -a * 0.4, 0].map(v => ({ transform: `rotate(${v}deg)` })), { duration: 800, easing: 'ease-out' })
  const squash = () => g.animate([{ transform: 'scale(1,1)' }, { transform: 'scale(1.12,.86)' }, { transform: 'scale(.94,1.1)' }, { transform: 'scale(1,1)' }], { duration: 520, easing: 'ease-out' })
  const hop = (h: number, n = 1) => g.animate(Array.from({ length: n * 2 + 1 }, (_, i) => ({ transform: `translateY(${i % 2 ? -h : 0}px)`, easing: i % 2 ? 'ease-in' : 'ease-out' })), { duration: n * 420 })
  const mk = (tag: string, a: Record<string, string>, style = '') => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const kk in a) e.setAttribute(kk, a[kk]); if (style) e.setAttribute('style', style); fx?.appendChild(e); return e }
  const leaves = (n: number) => {
    const cols = LEAF_C[season]
    for (let i = 0; i < n; i++) {
      const ex = x + R(-0.4, 0.4) * w, ey = top + R(0.05, 0.35) * (y - top)
      const e = mk('ellipse', { cx: f1(ex), cy: f1(ey), rx: '7', ry: '4.5', fill: cols[i % cols.length] }, 'transform-box:fill-box;transform-origin:center')
      e.animate([{ transform: 'translate(0,0) rotate(0)', opacity: 1 }, { transform: `translate(${f1(R(-60, 60))}px,${f1((y - ey) * 0.55)}px) rotate(170deg)`, opacity: 1, offset: 0.6 },
        { transform: `translate(${f1(R(-90, 90))}px,${f1((y - ey) * 0.95)}px) rotate(320deg)`, opacity: 0 }], { duration: R(1200, 1900), delay: i * 45, easing: 'ease-in', fill: 'backwards' }).onfinish = () => e.remove()
    }
  }
  const sparks = () => {
    for (let i = 0; i < 12; i++) {
      const e = mk('circle', { cx: f1(x), cy: f1(y - (y - top) * 0.6), r: f1(R(2, 3.6)), fill: '#fec031' })
      e.animate([{ transform: 'translate(0,0)', opacity: 1 }, { transform: `translate(${f1(R(-30, 30))}px,${f1(R(-110, -60))}px)`, opacity: 0 }], { duration: R(700, 1200), delay: i * 30, easing: 'ease-out', fill: 'backwards' }).onfinish = () => e.remove()
    }
  }
  if (k === 'tree') { shake(); leaves(12) }
  else if (k === 'treehouse') { shake(1.4); leaves(14) }
  else if (k === 'fire') { squash(); sparks() }
  else if (k === 'cabin' || k === 'mushroom' || k === 'log' || k === 'flower' || k === 'fox' || k === 'owl') squash()
  else if (k === 'lantern') shake(8)
  else if (k === 'sign') shake(6)
  else if (k === 'bridge') hop(14 * 0.5)
  else if (k === 'deer') hop(40 * 0.5)
  else if (k === 'squirrel') hop(55 * 0.4, 2)
  else if (k === 'rabbit') hop(60 * 0.4, 3)
  else if (k === 'bear') shake(4)
  else if (k === 'birds') g.animate([{ transform: 'translateY(0)' }, { transform: 'translateY(-50px)' }, { transform: 'translateY(0)' }], { duration: 900, easing: 'ease-in-out' })
}

function Section({ L, k, last, name, season, night, T, defsReady }: { L: MapLayout; k: number; last: boolean; name: string; season: FSeason; night: boolean; T: Theme; defsReady: boolean }) {
  const b = useMemo(() => buildSection(L, k, last, season, night, T, name), [L, k, last, season, night, T, name])
  const ref = useRef<HTMLDivElement>(null)
  const svgRef = useRef<SVGSVGElement>(null)
  const run = useVisible(ref)
  const { W, secH } = L
  const onTap = (e: RMouseEvent) => {
    const g = (e.target as Element).closest?.('.fm-t') as SVGGElement | null
    if (g && svgRef.current && !reduceMotion()) react(g, svgRef.current, season)
  }
  return (
    <div ref={ref} className={'fm-sec' + (run ? ' run' : '') + (season === 'kis' ? ' kis' : '')} style={{ top: k * secH, height: secH, width: W }} onClick={onTap}>
      {defsReady && <svg ref={svgRef} className="fm-svg" width={W} height={secH} viewBox={`0 0 ${W} ${secH}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: b.svg }} />}
    </div>
  )
}

// Ekranda düşen mevsim parçacıkları (prototipteki gibi): ilkbahar çiçek yaprağı,
// sonbahar yaprak, kış kar; yazın yok. Gece de devam eder. Tablodan kar gelirse
// kışın kendi karı kapanır. Renkler serinin.
export function Drift({ season, weather }: { season: FSeason; weather: string }) {
  const cv = useRef<HTMLCanvasElement | null>(null)
  useEffect(() => {
    const c = cv.current; if (!c || reduceMotion()) return undefined
    const ctx = c.getContext('2d'); if (!ctx) return undefined
    const winter = season === 'kis'
    if (winter && weather === 'kar') return undefined
    const kind = winter ? 'snow' : season === 'sonbahar' ? 'leaf' : season === 'ilkbahar' ? 'petal' : ''
    if (!kind) return undefined
    const n = kind === 'snow' ? 46 : 24
    let W = 0, H = 0, raf = 0
    const dpr = Math.min(2, devicePixelRatio || 1)
    const size = () => { W = c.clientWidth; H = c.clientHeight; c.width = W * dpr; c.height = H * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0) }
    size(); addEventListener('resize', size)
    const R = Math.random, cols = ['#ca4929', '#f26438', '#f89b2c', '#fec031']
    const P = Array.from({ length: n }, () => ({ x: R() * W, y: R() * H, s: R(), a: R() * 6.28, c: cols[Math.floor(R() * 4)] }))
    const draw = () => {
      ctx.clearRect(0, 0, W, H)
      for (const p of P) {
        if (kind === 'snow') { p.y += 0.3 + p.s * 0.9; p.x += Math.sin((p.a += 0.01)) * 0.45; ctx.globalAlpha = 0.5 + p.s * 0.5; ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(p.x, p.y, 1.6 + p.s * 2.8, 0, 6.29); ctx.fill() }
        else {
          p.y += 0.4 + p.s * 0.6; p.x += Math.sin((p.a += 0.014)) * 0.9 + 0.3
          ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.a * 1.6); ctx.globalAlpha = 0.95; ctx.fillStyle = kind === 'leaf' ? p.c : (p.s > 0.5 ? '#f69471' : '#ffffff')
          const Ls = kind === 'leaf' ? 7 + p.s * 5 : 4 + p.s * 3
          ctx.beginPath(); ctx.moveTo(-Ls, 0); ctx.quadraticCurveTo(0, -Ls * 0.6, Ls, 0); ctx.quadraticCurveTo(0, Ls * 0.6, -Ls, 0); ctx.fill(); ctx.restore()
        }
        if (p.y > H + 20) { p.y = -20; p.x = R() * W }
        if (p.x > W + 20) p.x = -20
        if (p.x < -20) p.x = W + 20
      }
      ctx.globalAlpha = 1
      raf = requestAnimationFrame(draw)
    }
    raf = requestAnimationFrame(draw)
    return () => { cancelAnimationFrame(raf); removeEventListener('resize', size); ctx.clearRect(0, 0, W, H) }
  }, [season, weather])
  return <canvas ref={cv} className="fm-drift" aria-hidden="true" />
}

export function ForestMap({ L, name }: { L: MapLayout; name: (k: number) => string }) {
  const s = useScene()
  const season = (s?.season ?? 'yaz') as FSeason
  const night = !!s?.night
  const weather = s?.weather ?? ''
  const T = useMemo(() => themeOf(season, night), [season, night])
  const defs = useMemo(() => partDefs(season, night, night ? nightOf(T.fg) : T.fg, T), [season, night, T])
  const { yh } = L
  return (
    <div className="fm" style={{ width: L.W, height: L.sections * L.secH } as CSSProperties} aria-hidden="true">
      <style>{FM_CSS + TH_CSS}</style>
      <svg width="0" height="0" style={{ position: 'absolute' }} aria-hidden="true">
        <defs>
          <linearGradient id="fmSky" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="0" y2={yh}>
            <stop offset="0" stopColor={T.sky[0]} /><stop offset="1" stopColor={T.sky[1]} />
          </linearGradient>
          <radialGradient id="fmGlow"><stop offset="0" stopColor="#fec031" stopOpacity=".55" /><stop offset=".5" stopColor="#fec031" stopOpacity=".16" /><stop offset="1" stopColor="#fec031" stopOpacity="0" /></radialGradient>
          <radialGradient id="fmSmoke"><stop offset="0" stopColor="#ffffff" stopOpacity=".85" /><stop offset="1" stopColor="#ffffff" stopOpacity="0" /></radialGradient>
          <radialGradient id="fmLamp"><stop offset="0" stopColor="#fec031" stopOpacity=".42" /><stop offset=".6" stopColor="#fec031" stopOpacity=".1" /><stop offset="1" stopColor="#fec031" stopOpacity="0" /></radialGradient>
        </defs>
        <defs dangerouslySetInnerHTML={{ __html: defs }} />
      </svg>
      {Array.from({ length: L.sections }, (_, k) => (
        <Section key={k} L={L} k={k} last={k === L.sections - 1} name={name(k + 1)} season={season} night={night} T={T} defsReady />
      ))}
      <Drift season={season} weather={weather} />
    </div>
  )
}

const FM_CSS = `
.fm{position:absolute;left:0;top:0;z-index:1;pointer-events:none;overflow:hidden}
.fm-sec{position:absolute;left:0}
.fm-svg{position:absolute;left:0;top:0;overflow:visible;display:block}
.fm-t{pointer-events:auto;cursor:pointer}
.fm-sign{font:600 15px 'Fredoka','Nunito',sans-serif}
.fm-drift{position:fixed;inset:0;width:100%;height:100%;z-index:3;pointer-events:none}
.fm-sec *{animation-play-state:paused}
.fm-sec.run *{animation-play-state:running}
/* Prototipteki (orman-haritasi.html) sürekli hareketler */
@keyframes fmSway{from{transform:rotate(-.7deg)}to{transform:rotate(.7deg)}}
.fm-sw{animation:fmSway 5s ease-in-out infinite alternate}
.fm-sw:nth-of-type(3n){animation-delay:-2.9s}
.fm-sw:nth-of-type(3n+1){animation-delay:-1.4s}
.fm-sw.fm-slow,.fm-sw2{animation:fmSway 7s ease-in-out infinite alternate}
.fm-sw2{animation-delay:-2s}
@keyframes fmFlk{0%{transform:scale(1,1)}50%{transform:scale(1.03,.96)}100%{transform:scale(.98,1.04)}}
.fm-fire{transform-box:fill-box;transform-origin:50% 100%;animation:fmFlk .9s ease-in-out infinite alternate}
@keyframes fmGlowF{from{opacity:.85}to{opacity:1}}
.fm-flk{animation:fmGlowF .9s ease-in-out infinite alternate}
@keyframes fmPuff{0%{transform:translate(0,0) scale(.5);opacity:0}20%{opacity:.75}100%{transform:translate(-20px,-85px) scale(2);opacity:0}}
.fm-puff{transform-box:fill-box;transform-origin:center;animation:fmPuff 4.5s ease-out infinite;opacity:0}
@keyframes fmRip{0%{transform:translateX(0);opacity:0}30%{opacity:.8}100%{transform:translateX(var(--dx));opacity:0}}
.fm-rip{animation:fmRip 3s linear infinite;opacity:0}
/* şelale: düşen su çizgileri aşağı akar (iki kopya, yarım tur kaydırılmış); kışın yok */
@keyframes faFall{0%{transform:translateY(-6px);opacity:0}25%{opacity:1}75%{opacity:1}100%{transform:translateY(14px);opacity:0}}
.fa-su-cizgiler{animation:faFall 1.1s linear infinite}
.fa-su2{animation-delay:-.55s}
.kis .fa-su-cizgiler,.kis .fm-rip{display:none}
/* ayı aralıklarla el sallar (kol omuzdan döner) */
@keyframes faArm{0%,50%,100%{transform:rotate(0)}60%{transform:rotate(-9deg)}70%{transform:rotate(11deg)}80%{transform:rotate(-7deg)}90%{transform:rotate(9deg)}}
.fa-ayi .fa-kol{transform-box:fill-box;transform-origin:23.8% 83%;animation:faArm 3.2s ease-in-out infinite}
@keyframes fmGlide{from{transform:translate(calc(-1 * var(--gx)),var(--gy))}to{transform:translate(var(--gx),calc(-1 * var(--gy)))}}
.fm-glide{animation:fmGlide 26s linear infinite}
@keyframes fmFlapB{0%,100%{transform:scaleY(1)}50%{transform:scaleY(.55)}}
.fm-flapb{animation:fmFlapB .5s ease-in-out infinite}
@keyframes fmTw{from{opacity:.25}to{opacity:1}}
.fm-tw{animation:fmTw 3.4s ease-in-out infinite alternate}
@keyframes fmFF{0%,100%{transform:translate(0,0);opacity:.1}25%{transform:translate(16px,-20px);opacity:1}50%{transform:translate(-12px,-36px);opacity:.3}75%{transform:translate(-24px,-8px);opacity:1}}
.fm-ff{animation:fmFF 7s ease-in-out infinite}
@keyframes fmPad{0%,100%{transform:translateY(0)}50%{transform:translateY(1.5px)}}
.fm-pad{animation:fmPad 3s ease-in-out infinite}
/* ağaç evlerin tacı ve asılı fener (dönme noktaları parçanın açıklamasından) */
.fa-agac-ev-1 .fa-tac{transform-box:fill-box;transform-origin:49.7% 73.7%;animation:fmSway 7s ease-in-out infinite alternate}
.fa-agac-ev-2 .fa-tac{transform-box:fill-box;transform-origin:49.4% 87.6%;animation:fmSway 7s ease-in-out -3s infinite alternate}
@keyframes faLamp{from{transform:rotate(-6deg)}to{transform:rotate(6deg)}}
.fa-agac-ev-2 .fa-fener{transform-box:fill-box;transform-origin:50% 1.2%;animation:faLamp 3.4s ease-in-out infinite alternate}
/* yapılardaki kar yalnız kışın; baykuş ağaç evin kovuğundayken kendi kovuğu gizli */
.fa-kar{display:none}.kis .fa-kar{display:inline}
.fm-owl-in .fa-kovuk,.fm-owl-in .fa-kovuk-dudak{display:none}
@media (prefers-reduced-motion: reduce){.fm *{animation:none!important}}
`
