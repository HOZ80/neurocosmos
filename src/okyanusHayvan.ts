// Su yüzeyi, denizatı ve mor denizanası (kodla hareket)
import { smooth } from './deniz'
import type { Ink } from './deniz'
type P2 = [number, number]
const goz = (c: Ink) => c('#ffffff') === '#ffffff' ? '#ffffff' : '#a5c0dc'   // gece göz akı parlamasın
const n1 = (v: number) => v.toFixed(1), S = Math.sin, PI = Math.PI

// ── SU YÜZEYİ: 750 birimde bir kendini tekrarlayan yumuşak dalga kuşakları + incelen ışık çizgileri ──
const dalga = (x: number, h: number[][]) => h.reduce((a, [k, g, f]) => a + S(x / 750 * 2 * PI * k + f) * g, 0)
const K1 = [[2, 6, 0.4], [3, 5, 2.1], [7, 1.8, 1]], K2 = [[2, 7, 3.3], [5, 4, 0.7], [8, 1.5, 4]], K3 = [[1, 7, 1.2], [4, 5, 5], [7, 2, 2.2]]
const kusak = (taban: number, h: number[][]) => { let d = 'M0 0'; for (let x = 0; x <= 1500; x += 10) d += `L${x} ${n1(taban + dalga(x, h))}`; return d + 'L1500 0Z' }
const isik = (x0: number, L: number, y: number, th: number, h: number[][]) => { const a: string[] = [], b: string[] = []; for (let i = 0; i <= 24; i++) { const u = i / 24, x = x0 + L * u, m = y + dalga(x, h), w = th * Math.pow(S(u * PI), 0.8); a.push(`${n1(x)} ${n1(m - w * 0.4)}`); b.unshift(`${n1(x)} ${n1(m + w * 0.6)}`) } return 'M' + [...a, ...b].join('L') + 'Z' }
const iki = (L: number[][], y: number, h: number[][]) => L.map(([x, w, dy, t]) => isik(x, w, y + dy, t, h) + isik(x + 750, w, y + dy, t, h)).join('')
export const YUZEY = (c: Ink) => {
  const p = (d: string, f: string) => `<path d="${d}" fill="${c(f)}"/>`
  return [
    p(kusak(66, K3), '#3f9caf') + p(iki([[20, 150, 13, 4], [235, 95, 16, 3], [390, 170, 12, 4.4], [620, 105, 15, 3.2]], 66, K3), '#3f9caf') + p(iki([[90, 110, -13, 3], [330, 140, -11, 3.4], [560, 90, -14, 2.8]], 66, K3), '#6bb5c3'),
    p(kusak(41, K2), '#6fb8c5') + p(iki([[60, 120, 9, 3.2], [270, 160, 8, 3.6], [520, 130, 9, 3.4]], 41, K2), '#6fb8c5') + p(iki([[150, 120, -10, 3], [430, 100, -9, 2.8], [640, 90, -10, 3]], 41, K2), '#9bd0d8'),
    p(kusak(19, K1), '#a9d7de') + p(iki([[10, 130, 7, 2.8], [220, 90, 7, 2.4], [380, 150, 7, 3], [610, 100, 7, 2.6]], 19, K1), '#a9d7de') + p(iki([[80, 140, -8, 3], [320, 110, -7, 2.6], [520, 140, -8, 3]], 19, K1), '#d6eef1'),
  ]
}

// ── orta çizgi + kalınlıktan gövde ──
const serit = (p: P2[], w: number[]) => { const a: P2[] = [], b: P2[] = []; p.forEach((q, i) => { const A = p[Math.max(0, i - 1)], B = p[Math.min(p.length - 1, i + 1)], dx = B[0] - A[0], dy = B[1] - A[1], L = Math.hypot(dx, dy) || 1; a.push([q[0] - dy / L * w[i], q[1] + dx / L * w[i]]); b.unshift([q[0] + dy / L * w[i], q[1] - dx / L * w[i]]) }); return smooth([...a, ...b], true) }

// ── DENİZATI (sola bakar, ~70x150): kuyruk kıvrılıp açılır, sırt yüzgeci titrer ──
export interface Renk { ana: string; koyu: string; acik: string; yuzgec: string }
export function denizati(c: Ink, r: Renk, t: number, ph: number) {
  const s = S(t * 1.1 + ph), q = (x: number, y: number, k: number): P2 => [x + s * 3.4 * k, y + Math.cos(t * 1.1 + ph) * 1.2 * k]
  const orta: P2[] = [[6, -42], [8, -27], [2, -9], [1, 10], [6, 28], q(9, 44, 0.3), q(7, 58, 0.7), q(-2, 68, 1.1), q(-13, 66, 1.5), q(-17, 56, 1.8), q(-10, 49, 1.9), q(-4, 54, 1.9), q(-7, 58, 1.9)], w = [10, 9.5, 15.5, 16.5, 12, 8.6, 7, 5.8, 4.8, 3.9, 3, 2.2, 1.2]
  const f = S(t * 9 + ph) * 2.4, P = (d: string, k: string, x = '') => `<path d="${d}" fill="${c(k)}"${x}/>`
  let cizgi = ''; for (const [i, k] of [[2, 0], [2, 0.5], [3, 0], [3, 0.5], [4, 0], [4, 0.5], [5, 0], [5, 0.5], [6, 0]] as P2[]) { const a = orta[i], b = orta[i + 1], x = a[0] + (b[0] - a[0]) * k, y = a[1] + (b[1] - a[1]) * k, W = (w[i] + (w[i + 1] - w[i]) * k) * 0.8; cizgi += `M${n1(x - W)} ${n1(y - 1)}Q${n1(x)} ${n1(y + 4)} ${n1(x + W * 0.5)} ${n1(y + 1)}` }
  return P(`M14 -10C${n1(27 + f)} -17 ${n1(35 + f)} -8 ${n1(33 - f)} 2C${n1(33 + f)} 12 ${n1(26 - f)} 19 15 18Z`, r.yuzgec) + `<path d="M18 -5L${n1(29 + f)} -8M18 4L${n1(31 - f)} 4M17 12L${n1(27 + f)} 13" stroke="${c(r.koyu)}" stroke-width="1.6" stroke-linecap="round" opacity=".55"/>`
    + P('M17 -62C22 -66 25 -62 22 -57C28 -58 29 -52 24 -49C29 -47 28 -41 22 -41C25 -37 22 -32 17 -34L8 -48Z', r.koyu) + P('M-2 -63C-4 -71 1 -74 4 -69C6 -76 12 -76 12 -69C17 -73 21 -68 16 -62Z', r.koyu)
    + P(serit(orta, w), r.ana) + P(serit([[1, -20], [-6, -7], [-8, 8], [-2, 25], [3, 38]], [2, 6, 7.5, 5, 1.5]), r.acik) + `<path d="${cizgi}" fill="none" stroke="${c(r.koyu)}" stroke-width="1.7" stroke-linecap="round" opacity=".5"/>`
    + P('M-37 -46C-39 -40 -36 -36 -31 -37C-23 -38 -15 -37 -9 -34C1 -28 16 -31 20 -43C24 -57 14 -67 3 -66C-6 -65 -12 -59 -15 -52C-21 -48 -29 -47 -37 -46Z', r.ana) + P('M-30 -37C-22 -38 -15 -37 -9 -34C-2 -30 7 -30 13 -35C3 -34 -4 -38 -11 -41C-18 -43 -25 -41 -30 -37Z', r.acik)
    + P('M4 -39C9 -38 9 -33 4 -33C0 -33 -1 -39 4 -39Z', '#ef8f8a', ' opacity=".7"') + (S(t * 0.9 + ph * 3) > 0.985 ? `<path d="M-6 -51Q-1 -47 4 -51" fill="none" stroke="#1c2b3f" stroke-width="2" stroke-linecap="round"/>` : `<circle cx="-1" cy="-51" r="6.2" fill="${goz(c)}"/><circle cx="-2" cy="-51" r="4" fill="#1c2b3f"/><circle cx="-3.4" cy="-52.6" r="1.4" fill="${goz(c)}"/>`)
}

// ── MOR DENİZANASI (~130x210): geniş, yassı çan; fırfırlı kısa kollar; çan açılıp kapanarak yüzer ──
export function morJel(c: Ink, t: number) {
  const k = S(t * 1.5), g = 1 + 0.07 * k, y = 1 - 0.08 * k, X = (v: number) => n1(v * g), Y = (v: number) => n1(v * y), P = (d: string, f: string, x = '') => `<path d="${d}" fill="${c(f)}"${x}/>`
  let o = ''
  for (let i = 0; i < 7; i++) { const x0 = (-45 + i * 15) * g, L = 95 + S(i * 2.3) * 26; let d = `M${n1(x0)} 4`; for (let j = 1; j <= 12; j++) { const u = j / 12; d += `L${n1(x0 * (1 - u * 0.25) + S(t * 1.5 - u * 4.6 + i * 0.5) * 9 * u)} ${n1(4 + L * u)}` } o += `<path d="${d}" fill="none" stroke="${c(i % 2 ? '#a48ad2' : '#cdbbea')}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` }
  for (const [x0, L, ph] of [[-20, 78, 0], [20, 70, 1.7], [0, 92, 3]]) { const a: P2[] = [], b: P2[] = []; for (let j = 0; j <= 14; j++) { const u = j / 14, m = x0 * g * (1 - u * 0.3) + S(t * 1.5 - u * 3.6 + ph) * 8 * u, w = (10 - 8 * u), f = S(j * 1.9 + ph) * 3.4 * (1 - u); a.push([m - w - f, 2 + L * u]); b.unshift([m + w - f, 2 + L * u]) } o += P(smooth([...a, ...b], true), x0 ? '#c9b3e8' : '#e3d5f5') }
  o += P(`M${X(-60)} 2C${X(-64)} ${Y(-32)} ${X(-34)} ${Y(-58)} 0 ${Y(-58)}C${X(34)} ${Y(-58)} ${X(64)} ${Y(-32)} ${X(60)} 2C${X(56)} 11 ${X(46)} 11 ${X(42)} 4C${X(37)} 13 ${X(25)} 13 ${X(21)} 5C${X(16)} 14 ${X(5)} 14 0 6C${X(-5)} 14 ${X(-16)} 14 ${X(-21)} 5C${X(-25)} 13 ${X(-37)} 13 ${X(-42)} 4C${X(-46)} 11 ${X(-56)} 11 ${X(-60)} 2Z`, '#a68ad6')
  o += P(`M${X(-51)} ${Y(-9)}C${X(-51)} ${Y(-35)} ${X(-28)} ${Y(-52)} 0 ${Y(-52)}C${X(28)} ${Y(-52)} ${X(51)} ${Y(-35)} ${X(51)} ${Y(-9)}C${X(30)} ${Y(-1)} ${X(-30)} ${Y(-1)} ${X(-51)} ${Y(-9)}Z`, '#bfa6e4') + P(`M${X(-40)} ${Y(-27)}C${X(-34)} ${Y(-40)} ${X(-20)} ${Y(-47)} ${X(-8)} ${Y(-48)}C${X(-18)} ${Y(-42)} ${X(-28)} ${Y(-34)} ${X(-33)} ${Y(-23)}C${X(-37)} ${Y(-20)} ${X(-42)} ${Y(-22)} ${X(-40)} ${Y(-27)}Z`, '#e3d5f5')
  for (const [a, b, r] of [[14, -40, 4], [30, -32, 3], [26, -42, 2.2], [40, -22, 2.4]]) o += `<circle cx="${X(a)}" cy="${Y(b)}" r="${r}" fill="${c('#e3d5f5')}"/>`
  return o + `<path d="M${X(-18)} ${Y(-19)}q5 5 10 0M${X(8)} ${Y(-19)}q5 5 10 0M-4 ${Y(-12)}q4 4 8 0" fill="none" stroke="${c('#4b3577')}" stroke-width="2.6" stroke-linecap="round"/>`
}
