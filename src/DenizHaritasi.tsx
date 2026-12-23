// ═══════════════════════════════════════════════════════════════════════════
// ÖZTUĞ'UN OKYANUS HARİTASI: çalışma şekli ormandaki haritayla aynı (yukarıdan aşağı kıvrılan yol,
// ünite yerleri hesapla). En üstte onaylı okyanus sahnesinin kendisi ve deniz kabuğu ev durur; aşağıda
// aynı deniz iki yanda kesintisiz resifle sürer, yol ortadaki kumdan iner. Mercan, yosun, kaya ve hayvanlar
// okyanus sahnesinin Freepik parçaları (Designed by Freepik). Yalnız ekrandaki bölüm hareket eder.
// ═══════════════════════════════════════════════════════════════════════════
import { useEffect, useMemo, useRef, useState } from 'react'
import type { MouseEvent as RMouseEvent } from 'react'
import { rng, f1 } from './sceneKit'
import { useScene } from './KidsSky'
import type { MapLayout, Pt } from './ForestMap'
import { ANA } from './okyanusData'
import { dayInk, nightInk } from './deniz'
import type { Ink } from './deniz'
import { evDis, parca, DIS, KE_CSS } from './kabukEv'
import { OkyanusSahnesi, yakin, serit, gecis } from './OkyanusSahnesi'
import { yengec2 } from './okyanusYeni'
import { denizati, morJel } from './okyanusHayvan'

const SAY = 8, DILIM = 900
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
export interface DenizLayout extends MapLayout { n: number; toplam: number; basik: boolean; Hs: number; so: number; kx: (y: number) => number; hw: (y: number) => number; sag: (y: number) => number; ev: { x: number; y: number; w: number; h: number } }

// EN ÜST = onaylı okyanus sahnesinin kendisi (Hs yüksekliğinde, alta yaslı), ev içinde. Altında aynı kum
// ortada devam eder, iki yanda kesintisiz resif; yol kapıdan başlar, üniteler eşit aralıkla iner.
export function denizLayout(W: number, count: number, vh = 800): DenizLayout {
  const dar = W < vh, basik = W / vh > 2, Hs = Math.round(clamp(vh * (basik ? 0.67 : 0.6), 380, 640)), so = Math.max(W / 750, Hs / 500)
  // P0: ilk aralık ekrana göre (açılışta ev ve iki ünite görünsün), sonrakiler P
  const u = clamp(W / 900, 0.72, 1.25), S = Math.round(clamp(W * 0.16, 170, 230)), P = Math.round(S * 0.92), P0 = Math.round(Math.min(P, Math.max(140, vh * (basik ? 0.2 : 0.235)))), T = Hs + Math.round(vh * 0.04)
  const n = Math.max(1, count), secH = SAY * P, sections = Math.max(1, Math.ceil(count / SAY)), toplam = T + P0 + (n - 1) * P + Math.round(vh * 0.6) + 200
  const A = clamp(Math.min(W * 0.17, W / 2 - 140), 40, 290), pw = Math.round(clamp(W * 0.075, 50, 104)), spotW = Math.round(clamp(W * 0.12, 100, 150)), jit = rng(5), J = Array.from({ length: n + SAY }, () => 0.85 + jit() * 0.15)
  const yer = (i: number): Pt => ({ x: W / 2 + (i % 2 ? A : -A) * (0.62 + 0.38 * Math.min(1, i / 3)) * J[i], y: T + (i ? P0 + (i - 1) * P : 0) })
  const slot = (i: number) => { const p = yer(i), w = Math.round(spotW * (0.9 + 0.14 * Math.min(1, i / 3))); return { ...p, w, h: Math.round(w * 0.5) } }
  const taban = Hs - 36 * so, evH = Math.round(Math.min(taban * 0.96 * DIS.h / DIS.zemin, W * 0.98)), ev = { w: evH, h: evH, x: W / 2 - evH * DIS.kapiX / DIS.w, y: taban - evH * DIS.zemin / DIS.h }
  const pts: Pt[] = [{ x: W / 2, y: taban + 6 }]; for (let i = 0; i < n + SAY; i++) pts.push(yer(i))
  const poly: Pt[] = []
  for (let q = 1; q < pts.length; q++) { const a = pts[q - 1], b = pts[q], d = (b.y - a.y) / 2; for (let s = 0; s < 30; s++) { const t = s / 30, m = 1 - t; poly.push({ x: (m ** 3 + 3 * m * m * t) * a.x + (3 * m * t * t + t ** 3) * b.x, y: m ** 3 * a.y + 3 * m * m * t * (a.y + d) + 3 * m * t * t * (b.y - d) + t ** 3 * b.y }) } }
  // kum vadisinin ortası yavaşça kıvrılır, eni sahnedeki iki kayanın arası kadar
  const g = (y: number) => clamp((y - Hs) / 500, 0, 1), kx = (y: number) => W / 2 + g(y) * W * 0.035 * Math.sin((y - Hs) * 0.0034 + 0.6), hw = (y: number) => W * ((dar ? 0.46 : 0.268) + g(y) * 0.012 * Math.sin((y - Hs) * 0.0071))
  const sag = (y: number) => { const q = clamp((y - Hs) / 210, 0, 1), e = q * q * (3 - 2 * q); return dar ? hw(y) : (basik ? W * 0.235 : W * 0.182) * (1 - e) + hw(y) * e }
  return { W, u, S: P, yh: taban, T, secH, sections, creekY: toplam, creekH: 0, pw, slot, depth: () => 0.6, paths: [{ poly, bridgeX: W / 2, outline: '' }], n: count, toplam, basik, Hs, so, kx, hw, sag, ev }
}
// yolun kenarı: elle çizilmiş gibi hafif dalgalı
function serbest(poly: Pt[], h0: number, dal = 1): string {
  const L: string[] = [], R: string[] = []
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], n = poly[Math.min(poly.length - 1, i + 4)], o = poly[Math.max(0, i - 4)]; let dx = n.x - o.x, dy = n.y - o.y; const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len
    const h = h0 * (0.72 + 0.28 * Math.min(1, i / 40)), a = h * (1 + dal * (Math.sin(i * 0.21) * 0.07 + Math.sin(i * 0.09 + 2) * 0.08)), b = h * (1 + dal * (Math.sin(i * 0.19 + 4) * 0.07 + Math.sin(i * 0.08) * 0.08))
    L.push(`${f1(p.x - dy * a)} ${f1(p.y + dx * a)}`); R.push(`${f1(p.x + dy * b)} ${f1(p.y - dx * b)}`)
  }
  return 'M' + L.join('L') + 'L' + R.reverse().join('L') + 'Z'
}
const leke = (x: number, y: number, rx: number, ry: number, ph: number) => { const P: string[] = []; for (let i = 0; i < 28; i++) { const t = i / 28 * Math.PI * 2, q = 1 + 0.09 * Math.sin(t * 2 + ph) + 0.07 * Math.sin(t * 3 + ph * 2); P.push(`${f1(x + Math.cos(t) * rx * q)} ${f1(y + Math.sin(t) * ry * q)}`) } return 'M' + P.join('L') + 'Z' }

// ── Parçalar bir kez tanımlanır (<defs>), haritada <use> ile çoğaltılır ──
const grup = (a: number, b: number) => { const s = ANA.slice(a, b + 1); let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const [, d] of s) { const v = d.match(/-?[\d.]+/g)!.map(Number); for (let i = 0; i + 1 < v.length; i += 2) { x0 = Math.min(x0, v[i]); x1 = Math.max(x1, v[i]); y0 = Math.min(y0, v[i + 1]); y1 = Math.max(y1, v[i + 1]) } } return { s, x0, y0, w: x1 - x0, h: y1 - y0 } }
const G = { kayaL: grup(17, 36), kayaR: grup(37, 51), bordo: grup(92, 98), bordo2: grup(99, 106), yesil: grup(136, 147), yesil2: grup(148, 159), tasL: grup(160, 165), tasR: grup(166, 178) }
const HAZIR = ['pembe', 'mor', 'uzun', 'turkuaz', 'yildiz', 'beyin', 'boru', 'mavi', 'dal', 'inciSet']
const tanim = (c: Ink): string => HAZIR.map(a => `<g id="dh-${a}">${parca(a, c, 0, 0, 100)}</g>`).join('')
  + Object.entries(G).map(([a, g]) => `<g id="dh-${a}"><g transform="scale(${(100 / g.h).toFixed(3)}) translate(${f1(-g.x0 - g.w / 2)} ${f1(-g.y0 - g.h)})">${g.s.map(([f, d]) => `<path fill="${c(f)}" d="${d}"/>`).join('')}</g></g>`).join('')
const kul = (a: string, x: number, y: number, h: number, ayna = false, cls = '') => `<g transform="translate(${f1(x)} ${f1(y)}) scale(${(ayna ? -h / 100 : h / 100).toFixed(3)} ${(h / 100).toFixed(3)})"><use href="#dh-${a}"${cls ? ` class="${cls}"` : ''}/></g>`

// RESİF PARÇALARI: sahnenin sol ve sağ köşesi gibi kurulmuş bütün takımlar. [parça, kenardan x, taban y, boy, ayna]
// arkadan öne; hepsi geniş bir ön kayaya oturur, alttaki takım üsttekinin kayasını örter → kesintisiz resif.
type Oge = [string, number, number, number, boolean?]
const TAKIM: Oge[][] = [
  [['uzun', 60, -20, 224, true], ['bordo', 104, -20, 136], ['dal', 18, -40, 96], ['turkuaz', 40, 2, 116], ['tasL', 58, 50, 92], ['mavi', 142, 4, 92], ['beyin', 184, 10, 42], ['yildiz', 92, 4, 24]],
  [['uzun', 14, -10, 244], ['boru', 66, -16, 146, true], ['pembe', 142, -26, 112], ['yesil', 122, -2, 100], ['tasR', 60, 46, 90, true], ['mor', 176, 8, 76], ['beyin', 104, 12, 34]],
  [['uzun', 24, -8, 236], ['pembe', 92, -28, 122], ['dal', 26, -58, 92], ['yesil', 55, -13, 118], ['tasL', 66, 48, 90], ['mor', 172, 10, 86, true], ['yildiz', 118, -6, 24]],
  [['uzun', 20, -12, 250], ['boru', 84, -22, 130], ['pembe', 164, -30, 104], ['turkuaz', 196, -8, 70, true], ['yesil2', 24, -5, 118], ['inciSet', 150, 8, 78], ['tasR', 52, 44, 88, true], ['mor', 104, 0, 62]],
  [['pembe', 46, -24, 156], ['uzun', 112, -26, 190], ['bordo2', 22, -12, 126], ['mavi', 160, -8, 104, true], ['yesil2', 92, -4, 96, true], ['tasL', 70, 48, 94], ['turkuaz', 138, 8, 62], ['beyin', 190, 14, 36], ['yildiz', 44, 2, 24]],
]
const SOL = [0, 3, 4, 1, 2], SAG = [1, 4, 2, 0, 3]

// Bütün haritanın çizimi, dilimlere ayrılmış: zemin (alt kat) + resif (üst kat, aşağıdaki öndekini örter)
interface Cizim { zemin: string; resif: { y: number; s: string }[]; kab: Pt[] }
function ciz(L: DenizLayout, c: Ink): Cizim {
  const { W, Hs, toplam: H, kx, hw, sag } = L, r = rng(77), yol = L.paths[0].poly.filter(p => p.y < H + 60), dar = hw(0) > W * 0.4, sB = dar ? 0.64 : clamp(W * 0.00118, 0.95, 2.2), kab: Pt[] = []
  // zemin kuşakları: ortada kum, iki yana doğru derinleşen su (sert kenarlı dalgalı kuşaklar)
  const kusak = (ek: number, a: number, f: number, ph: number, renk: string, y0 = Hs - 10) => { const A: string[] = [], B: string[] = []; for (let y = y0; y <= H + 40; y += 14) { const d = a * Math.sin(y * f + ph) + a * 0.55 * Math.sin(y * f * 2.7 + ph * 2); A.push(`${f1(kx(y) - hw(y) - ek - d)} ${f1(y)}`); B.push(`${f1(kx(y) + sag(y) + ek + a * Math.sin(y * f * 1.1 + ph + 2) + a * 0.5 * Math.sin(y * f * 2.4 + ph))} ${f1(y)}`) } return `<path fill="${c(renk)}" d="M${A.join('L')}L${B.reverse().join('L')}Z"/>` }
  let z = `<rect x="0" y="${Hs - 10}" width="${W}" height="${H - Hs + 60}" fill="${c('#0d566d')}"/>` + kusak(W * 0.085, W * 0.012, 0.011, 1, '#137489') + kusak(W * 0.045, W * 0.011, 0.013, 3, '#1f8ea4') + kusak(W * 0.018, W * 0.008, 0.016, 0, '#0f667d') + kusak(W * 0.012, W * 0.008, 0.015, 5, '#eaaa71') + kusak(-W * 0.004, W * 0.008, 0.015, 5.2, '#f0c18a')
  // sahnedeki iki ön kayanın altı: düz kesilmez, yuvarlanıp resife iner
  const gen = dar ? 0.56 : L.basik ? 0.8 : 1, etek = (x0: number, x1: number, h: number, renk: string) => `<path fill="${c(renk)}" d="M${f1(x0)} ${Hs - 12}C${f1(x0 + (x1 - x0) * 0.04)} ${f1(Hs + h * 0.8)} ${f1(x0 + (x1 - x0) * 0.24)} ${f1(Hs + h)} ${f1(x0 + (x1 - x0) * 0.5)} ${f1(Hs + h * 1.12)}L${f1(x1)} ${f1(Hs + h * 1.5)}L${f1(x1)} ${Hs - 12}Z"/>`
  const k0 = Math.max(W / 750, Hs / 500) * gen
  z += etek(W - 222 * k0, W, 26 * k0, '#094861') + etek(W - 224 * k0, W, 15 * k0, '#105e76') + etek(180 * k0, 0, 24 * k0, '#094861') + etek(182 * k0, 0, 14 * k0, '#105e76')
  // kumun dokusu: sahnedeki gibi geniş açık-koyu lekeler ve dalga izleri
  for (let y = Hs + 10, i = 0; y < H; i++) { const g = hw(y), x = kx(y) + (i % 2 ? 1 : -1) * g * (0.18 + r() * 0.5), rx = Math.min(g * (0.2 + r() * 0.2), g - Math.abs(x - kx(y)) - 10); if (rx > 20) z += `<path fill="${c(i % 3 === 2 ? '#eaaa71' : '#f9d7a5')}"${i % 3 === 2 ? ' opacity=".75"' : ''} d="${leke(x, y, rx, 9 + r() * 13, i)}"/>`; y += 24 + r() * 22 }
  const yR = (h: number, d = 1) => serbest(yol, h, d)
  z += `<path fill="${c('#d99658')}" opacity=".85" transform="translate(0 5)" d="${yR(L.pw * 0.53)}"/><path fill="${c('#fbe5bf')}" d="${yR(L.pw * 0.5)}"/><path fill="${c('#fff1d8')}" d="${yR(L.pw * 0.27, 2)}"/>`
  for (let i = 16; i < yol.length - 4; i += 8) { const p = yol[i], dx = (r() - 0.5) * L.pw * 0.45, s = 0.9 + r() * 0.4; z += `<path d="M${f1(p.x + dx - 13 * s)} ${f1(p.y)}Q${f1(p.x + dx)} ${f1(p.y + 5 * s)} ${f1(p.x + dx + 13 * s)} ${f1(p.y)}Q${f1(p.x + dx)} ${f1(p.y + 8.5 * s)} ${f1(p.x + dx - 13 * s)} ${f1(p.y)}Z" fill="${c('#eebd85')}"/>` }
  // yolun iki kenarında sıra sıra çakıllar
  let son = [-1e9, -1e9]
  for (let i = 10, m = 0; i < yol.length - 6; i++) { const p = yol[i], n = yol[i + 1], len = Math.hypot(n.x - p.x, n.y - p.y) || 1; if (Math.hypot(p.x - son[0], p.y - son[1]) < 34) continue; son = [p.x, p.y]; m++; for (const yan of [1, -1]) { const s = 0.8 + 0.35 * Math.abs(Math.sin(m * 2.3 + yan)), h = L.pw * 0.56, x = p.x - (n.y - p.y) / len * h * yan, y = p.y + (n.x - p.x) / len * h * yan; z += `<ellipse cx="${f1(x)}" cy="${f1(y + 2.4 * s)}" rx="${f1(8.6 * s)}" ry="${f1(5.8 * s)}" fill="${c('#b98058')}"/><ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(8.2 * s)}" ry="${f1(5.2 * s)}" fill="${c(['#9cc6cc', '#f3c9b0', '#c7dedf', '#e8a9a6'][(m + (yan > 0 ? 0 : 2)) % 4])}"/><ellipse cx="${f1(x - 2.6 * s)}" cy="${f1(y - 1.9 * s)}" rx="${f1(3 * s)}" ry="${f1(1.3 * s)}" fill="${c('#fff4e8')}"/>` } }
  // ÜNİTE YERLERİ: taş halka (yalnız açık üniteler)
  for (let j = 0; j < Math.max(1, L.n); j++) {
    const p = L.slot(j), y = p.y, a = p.w / 2 * 1.13, b = p.h / 2 * 1.17, N = 15
    z += `<ellipse cx="${f1(p.x)}" cy="${f1(y + 8)}" rx="${f1(a * 1.14)}" ry="${f1(b * 1.22)}" fill="${c('#d08c50')}"/><ellipse cx="${f1(p.x)}" cy="${f1(y)}" rx="${f1(a)}" ry="${f1(b)}" fill="${c('#fbe5bf')}"/><ellipse cx="${f1(p.x + a * 0.08)}" cy="${f1(y + b * 0.16)}" rx="${f1(a * 0.74)}" ry="${f1(b * 0.64)}" fill="${c('#f0c18a')}"/>`
    const tas = Array.from({ length: N }, (_, i) => { const t = i / N * Math.PI * 2 + j, s = p.w / 150 * (0.92 + 0.16 * Math.sin(i * 2.4 + j)) * (Math.sin(t) > 0 ? 1.08 : 0.9); return [p.x + Math.cos(t) * a * 1.03, y + Math.sin(t) * b * 1.05, s, i] as const }).sort((q, w) => q[1] - w[1])
    z += tas.map(([x, y2, s, i]) => `<ellipse cx="${f1(x)}" cy="${f1(y2 + 3.4 * s)}" rx="${f1(15.5 * s)}" ry="${f1(9.5 * s)}" fill="${c('#4f828f')}"/><ellipse cx="${f1(x)}" cy="${f1(y2)}" rx="${f1(15 * s)}" ry="${f1(8.8 * s)}" fill="${c(i % 4 === 1 ? '#c3dcdd' : i % 4 === 3 ? '#8fbbc3' : '#aacdd1')}"/><ellipse cx="${f1(x - 4 * s)}" cy="${f1(y2 - 3 * s)}" rx="${f1(6 * s)}" ry="${f1(2.4 * s)}" fill="${c('#e6f2f0')}"/>`).join('')
  }
  // RESİF: iki yanda, arkada koyu kaya duvarı, önünde bütün takımlar; takımın boyu aralığından büyük → üst üste biner
  const resif: Cizim['resif'] = [], ara = (dar ? 140 : 158) * sB
  for (const yan of [0, 1]) for (let i = 0, y = Hs + (yan ? 108 : 84) * sB; y < H + 260 * sB; i++, y += ara) {
    const X = (x: number) => { const k = kx(y) - W / 2 + (dar ? -W * 0.07 : 0) * (yan ? -1 : 1) + W * 0.012 * Math.sin(i * 1.9 + yan) * (yan ? -1 : 1), v = x * sB; return yan ? W - v + Math.max(k, dar ? k : -W) * (dar ? 1 : 0.7) : v + k * (dar ? 1 : 0.7) }, m = !!yan
    let s = kul(yan ? 'kayaR' : 'kayaL', yan ? X(26) : X(-14), y + 14 * sB, (yan ? 186 : 226) * sB)
    s += '<g class="dh-t">' + TAKIM[(yan ? SAG : SOL)[i % 5]].map(([a, x, dy, h, ay]) => (a.startsWith('tas') ? '' : `<ellipse cx="${f1(X(x))}" cy="${f1(y + (dy + 1) * sB)}" rx="${f1(h * 0.24 * sB)}" ry="${f1(h * 0.045 * sB)}" fill="${c('#094861')}" opacity=".5"/>`) + kul(a, X(x), y + dy * sB, h * sB, !!ay !== m, a === 'uzun' || a.startsWith('yesil') ? 'dh-sal' : '')).join('') + '</g>'
    resif.push({ y, s }); kab.push({ x: X(130), y: y - 20 * sB })
  }
  return { zemin: z, resif: resif.sort((a, b) => a.y - b.y), kab }
}

const az = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
function useAcik(ref: React.RefObject<HTMLElement | null>, ilk = false) {
  const [acik, set] = useState(ilk)
  useEffect(() => { const el = ref.current; if (!el) return undefined; const io = new IntersectionObserver(e => set(e[0].isIntersecting), { rootMargin: '60px' }); io.observe(el); return () => io.disconnect() }, [ref])
  return acik
}
// Bir dilim: resif + içinden geçen hayvanlar (yalnız ekrandayken yaşar)
function Dilim({ L, k, y0, D, gece }: { L: DenizLayout; k: number; y0: number; D: Cizim; gece: boolean }) {
  const c = gece ? nightInk : dayInk, ref = useRef<HTMLDivElement>(null), acik = useAcik(ref), hay = useRef<HTMLDivElement>(null), can = useRef<SVGSVGElement>(null)
  const son = y0 + DILIM, s = useMemo(() => D.resif.filter(q => q.y >= y0 && q.y < son).map(q => q.s).join(''), [D, y0, son]), kab = D.kab.filter(q => q.y >= y0 && q.y < son)
  useEffect(() => {
    const b = hay.current, v = can.current; if (!acik || !b || !v) return undefined
    const live = { on: true }, W = L.W, dar = W < 700, renk = k % 2 ? { ana: '#f2b84b', koyu: '#c9772f', acik: '#fbdf95', yuzgec: '#f7cf7a' } : { ana: '#e88aa6', koyu: '#b3527c', acik: '#f8c3cf', yuzgec: '#f3a9bd' }, o = dar ? 0.44 : 0.66
    const cizim = (t: number) => {   // yengeç kumda, denizatı resifin önünde, denizanası karşı yanda gezer
      const [g1, g2, g3] = Array.from(v.children) as SVGGElement[], j = Math.max(0, Math.round((y0 + DILIM * 0.45 - L.T) / L.S)), ky = L.slot(j).y + 22, yan = j % 2 ? -1 : 1, cx = L.kx(ky) + yan * L.hw(ky) * 0.76 + Math.sin(t * 0.12) * L.hw(ky) * 0.09, git = Math.cos(t * 0.12)
      g1.setAttribute('transform', `translate(${f1(cx)} ${f1(ky - y0)}) scale(${o})`); g1.innerHTML = yengec2(c, t, t * 5 * Math.sign(git), Math.abs(git) > 0.25 ? 1 : 0)
      const vx = Math.cos(t * 0.045 + k); g2.setAttribute('transform', `translate(${f1(W * (yan < 0 ? 0.76 : 0.24) + Math.sin(t * 0.045 + k) * W * 0.1)} ${f1(DILIM * 0.3 + Math.sin(t * 0.2) * 40)}) scale(${((-Math.max(-1, Math.min(1, vx * 6)) || 0.01) * o).toFixed(3)} ${o})`); g2.innerHTML = denizati(c, renk, t, 1 + k)
      g3.setAttribute('transform', `translate(${f1(W * (yan < 0 ? 0.2 : 0.8) + Math.sin(t * 0.038 + 2) * W * 0.09)} ${f1(DILIM * 0.72 + Math.sin(t * 0.08) * 90)}) rotate(${f1(Math.cos(t * 0.038 + 2) * 16)}) scale(${dar ? 0.5 : 0.85})`); g3.innerHTML = morJel(c, t)
    }
    cizim(3 + k * 7); if (az()) return undefined
    gecis(b, 'suru', gece, 0.35, live); gecis(b, 'suru', gece, 0.1, live); yakin(b, c, 0.4, live, { v: '' }); yakin(b, c, 0.1, live, { v: 'sari' })
    serit(b, c, k % 2 ? ['kaplumbaga', 'yunus', 'orkinos'] : ['orkinos', 'kaplumbaga', 'manta'], 0.1, 0.7, 0.25, live)
    let raf = 0, last = 0; const tik = (n: number) => { raf = requestAnimationFrame(tik); if (n - last < 55) return; last = n; cizim(n / 1000) }; raf = requestAnimationFrame(tik)
    return () => { live.on = false; cancelAnimationFrame(raf); b.innerHTML = '' }
  }, [acik, L, k, y0, c, gece])
  return (
    <div className={'dh-b' + (acik ? ' ac' : '')} ref={ref} style={{ top: y0, width: L.W, height: DILIM }}>
      <svg width={L.W} height={DILIM} viewBox={`0 ${y0} ${L.W} ${DILIM}`} dangerouslySetInnerHTML={{ __html: s }} />
      <svg ref={can} width={L.W} height={DILIM}><g /><g /><g /></svg>
      <div className="dh-h" ref={hay} />
      {kab.map((p, i) => [0, 1, 2].map(j => <i key={i + '-' + j} className="dh-kab" style={{ left: p.x + (j - 1) * 9, top: p.y - y0, width: 8 + ((i + j * 2) % 4) * 5, height: 8 + ((i + j * 2) % 4) * 5, animationDelay: `${-(i * 1.3 + j * 2.1)}s` }} />))}
    </div>
  )
}
export function DenizHaritasi({ L }: { L: DenizLayout }) {
  const gece = !!useScene()?.night, c = gece ? nightInk : dayInk, defs = useMemo(() => tanim(c), [c]), D = useMemo(() => ciz(L, c), [L, c]), ev = useMemo(() => evDis(c, gece), [c, gece])
  const ust = useRef<HTMLDivElement>(null), ustAcik = useAcik(ust, true), kok = useRef<HTMLDivElement>(null), n = Math.ceil((L.toplam - L.Hs + 40) / DILIM), y0 = L.Hs - 40
  const nok = useMemo(() => { const f = rng(9); return Array.from({ length: 20 }, () => [f(), f(), f(), f()]) }, [])
  // resife dokununca hoplar ve kabarcık çıkarır
  const dokun = (e: RMouseEvent) => {
    const g = (e.target as Element).closest('.dh-t') as SVGGElement | null, el = kok.current; if (!g || !el || az()) return
    g.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.03,.96)' }, { transform: 'scale(.98,1.03)' }, { transform: 'scale(1)' }], { duration: 520, easing: 'ease-out' })
    const q = el.getBoundingClientRect(); for (let i = 0; i < 7; i++) { const b = document.createElement('i'), s = 8 + Math.random() * 16; b.className = 'dh-kab tek'; b.setAttribute('style', `left:${e.clientX - q.left + (Math.random() - 0.5) * 60}px;top:${e.clientY - q.top}px;width:${s}px;height:${s}px;animation-delay:${i * 0.09}s`); el.appendChild(b); setTimeout(() => b.remove(), 2400) }
  }
  return (
    <div className="dh" ref={kok} style={{ width: L.W, height: L.toplam }} aria-hidden="true" onClick={dokun}>
      <style>{KE_CSS + DH_CSS}</style>
      <svg width="0" height="0" style={{ position: 'absolute' }}><defs dangerouslySetInnerHTML={{ __html: defs }} /></svg>
      <div ref={ust} style={{ position: 'absolute', left: 0, top: 0, width: '100%', height: L.Hs }}><OkyanusSahnesi time={gece ? 'gece' : 'gunduz'} cls="dh-sahne" yer="harita" calm={!ustAcik} /></div>
      <svg className="dh-z" width={L.W} height={L.toplam} viewBox={`0 0 ${L.W} ${L.toplam}`} dangerouslySetInnerHTML={{ __html: D.zemin }} />
      <svg className="dh-ev" viewBox={`0 0 ${DIS.w} ${DIS.h}`} style={{ left: L.ev.x, top: L.ev.y, width: L.ev.w, height: L.ev.h }} dangerouslySetInnerHTML={{ __html: ev }} />
      {Array.from({ length: n }, (_, k) => <Dilim key={k} L={L} k={k} y0={y0 + k * DILIM} D={D} gece={gece} />)}
      {/* ekranla birlikte duran su: ışık huzmeleri ve yükselen kabarcıklar (gece planktonlar) */}
      <div className="dh-su">
        {!gece && <svg viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMin slice"><path d="M430 -20L560 -20L420 1000L60 1000ZM820 -20L900 -20L980 1000L740 1000ZM1060 -20L1190 -20L1480 1000L1180 1000Z" fill="#dff6f6" /></svg>}
        {nok.map(([a, b, d, e], i) => gece ? <i key={i} className="dh-pl" style={{ left: `${a * 100}%`, top: `${8 + b * 84}%`, width: 4 + d * 5, height: 4 + d * 5, animationDuration: `${6 + e * 7}s`, animationDelay: `${-a * 12}s` }} /> : i < 14 && <i key={i} className="dh-yu" style={{ left: `${a * 100}%`, width: 7 + d * d * 24, height: 7 + d * d * 24, animationDuration: `${15 + e * 9}s`, animationDelay: `${-b * 24}s` }} />)}
      </div>
    </div>
  )
}
const DH_CSS = `
.dh{position:absolute;left:0;top:0;z-index:1;pointer-events:none;overflow:hidden}
.dh-sahne{position:absolute;inset:0}.dh-sahne>svg{overflow:visible}
/* telefonda yan kayalar evin önüne taşmasın */
@media(max-aspect-ratio:1/1){.dh-sahne>.ok-sol{transform:scale(.56);transform-origin:0 100%}.dh-sahne>.ok-sag{transform:scale(.56);transform-origin:100% 100%}}
.dh-z{position:absolute;left:0;top:0;display:block}.dh-ev{position:absolute;overflow:visible}
.dh-b{position:absolute;left:0}.dh-b>svg{position:absolute;left:0;top:0;display:block;overflow:visible}
.dh-t{pointer-events:auto;cursor:pointer;transform-box:fill-box;transform-origin:50% 100%}
.dh-h{position:absolute;inset:0;overflow:hidden}
.dh-sal{transform-box:fill-box;transform-origin:50% 100%;animation:dhSal 7s steps(9,end) infinite}
@keyframes dhSal{0%,100%{transform:skewX(-2.4deg)}15%{transform:skewX(-1.6deg)}35%{transform:skewX(2deg)}50%{transform:skewX(2.8deg)}65%{transform:skewX(2deg)}85%{transform:skewX(-1.6deg)}}
.dh-kab,.dh-yu{position:absolute;border-radius:50%;background:radial-gradient(ellipse 21% 15% at 35% 28%,rgba(255,255,255,.92) 0 82%,transparent 100%),radial-gradient(circle at 50% 50%,rgba(168,222,227,.34) 0 60%,rgba(190,234,237,.62) 100%);opacity:0}
.dh-kab{animation:dhKab 7s linear infinite}.dh-kab.tek{animation:dhKab 1.8s ease-out both}
@keyframes dhKab{0%{transform:translate(0,0);opacity:0}10%{opacity:.95}50%{transform:translate(9px,-70px)}85%{opacity:.8}100%{transform:translate(-6px,-150px);opacity:0}}
.dh-su{position:fixed;inset:0;overflow:hidden}.dh-su>svg{position:absolute;inset:0;width:100%;height:100%;opacity:.08;will-change:opacity;animation:dhIsik 11s ease-in-out infinite alternate}
@keyframes dhIsik{from{opacity:.05}to{opacity:.13}}
.dh-yu{bottom:-40px;animation:dhYu linear infinite}
@keyframes dhYu{0%{transform:translate(0,0);opacity:0}8%{opacity:.95}30%{transform:translate(9px,-32vh)}60%{transform:translate(-8px,-66vh)}90%{opacity:.85}100%{transform:translate(6px,-108vh);opacity:0}}
.dh-pl{position:absolute;border-radius:50%;background:#b9fff0;box-shadow:0 0 10px 3px rgba(98,236,222,.6);animation:dhPl ease-in-out infinite}
@keyframes dhPl{0%,100%{transform:translate(0,0);opacity:.12}30%{transform:translate(9px,-14px);opacity:.95}60%{transform:translate(-7px,-24px);opacity:.3}80%{transform:translate(-12px,-8px);opacity:.85}}
.dh-b *{animation-play-state:paused}.dh-b.ac *{animation-play-state:running}
@media (prefers-reduced-motion:reduce){.dh *{animation:none!important}}
`
