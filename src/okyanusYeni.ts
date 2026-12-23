// 5. tur: renkli büyük hayvanların hareketi (Freepik) + ayrıntılı yengeç ve deniz kaplumbağası (elle)
import type { Ink } from './deniz'
import { BUYUK } from './okyanusData2'
const S = Math.sin, n1 = (v: number) => v.toFixed(1)
type P2 = [number, number]
export type Ad = 'yunus' | 'balina' | 'manta' | 'orkinos'
const HAZIR = Object.fromEntries(Object.entries(BUYUK).filter(([k]) => k !== 'inciSet').map(([k, p]) => [k, p.s.map(([f, d]) => [f, (d.match(/[MLCZ]|-?[\d.]+/g) || []).map(v => /[MLCZ]/.test(v) ? v : +v)] as [string, (string | number)[]])]))
// her noktayı yerine göre kaydırır; parçalar aynı alanda aynı kaydığı için gövde hiç ayrılmaz
const KAYDIR: Record<Ad, (x: number, y: number, t: number) => P2> = {
  yunus: (x, y, t) => { const u = Math.max(0, (x - 90) / 196); return [x, y + S(t * 3.4 - u * 1.7) * 20 * u * u + S(t * 3.4 + 1.2) * 1.6 * (1 - Math.min(1, u))] },
  balina: (x, y, t) => { const u = Math.max(0, (x - 110) / 200); const yz = x > 60 && x < 118 && y > 96 ? (y - 96) / 46 : 0; return [x + S(t * 0.9) * 9 * yz * yz, y + S(t * 1.15 - u * 1.5) * 17 * u * u + S(t * 1.15 + 1) * 1.6 * (1 - Math.min(1, u))] },
  manta: (x, y, t) => { const d = ((x - 175) * 0.70 + (y - 125) * -0.71) / 120, q = Math.min(1.5, Math.abs(d)); return [x + S(t * 1.25 - q) * -5 * q * q, y + S(t * 1.25 - q * 0.9) * 17 * q * q] },
  orkinos: (x, y, t) => { const u = Math.max(0, (120 - x) / 120), k = 0.5 + 0.5 * S(t * 5 - u * 1.2); return [120 - (120 - x) * (1 - 0.15 * k * u) * (x < 120 ? 1 : 1), y + S(t * 5 - u * 1.4) * 1.8 * u] },
}
export const buyukRenk = (ad: Ad) => HAZIR[ad].map(p => p[0])
export function buyukYol(ad: Ad, t: number): string[] {
  const K = KAYDIR[ad]
  return HAZIR[ad].map(([, L]) => { let o = ''; for (let i = 0; i < L.length; i++) { const v = L[i]; if (typeof v === 'string') { o += v; continue } const [x, y] = K(v, L[i + 1] as number, t); o += n1(x) + ' ' + n1(y) + ' '; i++ } return o })
}

// ── DENİZ KAPLUMBAĞASI (sağa bakar; -105..110 × -55..95) ──
export function kaplumbaga(c: Ink, t: number) {
  const P = (d: string, f: string) => `<path d="${d}" fill="${c(f)}"/>`, a = S(t * 1.25) * 24, b = S(t * 1.25 + 0.9) * 11
  const on = (k: number, f: string, l: string, x: string) => `<g transform="translate(${k} 6) rotate(${n1(a * (k > 40 ? 0.8 : 1) - (k > 40 ? 16 : 0))})">${P('M-10 -8C4 -14 17 -8 15 6C12 32 -8 58 -36 74C-42 77 -45 73 -42 68C-34 50 -24 26 -14 10Z', f)}${P('M4 -8C15 -6 16 2 14 10C10 34 -10 58 -36 73C-20 52 0 30 4 -8Z', l)}${x}</g>`
  const benek = [[-2, 6, 4], [-8, 20, 3.4], [-15, 34, 3], [-1, 18, 2.4], [-24, 48, 2.6], [-9, 32, 2]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.3}" transform="rotate(35 ${x} ${y})" fill="${c('#3f6b52')}"/>`).join('')
  return on(48, '#3f6b52', '#355c48', '') + `<g transform="translate(-46 6) rotate(${n1(-b)})">${P('M10 -8C-8 -6 -36 8 -52 28C-54 32 -50 34 -46 33C-24 32 -2 22 12 8Z', '#5b8f66')}${P('M12 8C-2 22 -24 32 -46 33C-26 26 -8 14 4 0Z', '#3f6b52')}<ellipse cx="-10" cy="7" rx="4" ry="2.6" transform="rotate(-38 -10 7)" fill="${c('#3f6b52')}"/><ellipse cx="-22" cy="15" rx="3" ry="2" transform="rotate(-38 -22 15)" fill="${c('#3f6b52')}"/></g>` + P('M-56 0C-66 2 -73 7 -76 12C-68 13 -60 12 -52 9Z', '#5b8f66')
    + P('M46 -6C56 -21 72 -31 88 -26C101 -22 108 -11 103 -3C99 4 88 6 78 7C66 10 54 12 44 10Z', '#7fb07c') + P('M44 10C54 12 66 10 78 7C88 6 99 4 103 -3C92 0 82 0 72 1C62 2 52 4 45 4Z', '#cfdc9f') + P('M66 -21C74 -27 86 -27 92 -21C84 -21 78 -18 74 -13C70 -13 66 -16 66 -21Z', '#5b8f66') + P('M54 -10C58 -14 63 -13 63 -9C63 -5 57 -3 54 -5Z', '#5b8f66') + P('M64 -4C67 -7 71 -6 71 -3C70 0 65 0 64 -4Z', '#5b8f66')
    + `<path d="M103 -5C97 -3 91 -3 86 -6" fill="none" stroke="${c('#2f5140')}" stroke-width="1.8" stroke-linecap="round"/><ellipse cx="87" cy="-14" rx="5.6" ry="5.2" fill="${c('#cfdc9f')}"/><ellipse cx="88" cy="-14" rx="4.2" ry="4.4" fill="${c('#0b182a')}"/><circle cx="89.4" cy="-15.6" r="1.5" fill="${c('#f9d7a5')}"/><circle cx="86.6" cy="-12.4" r=".9" fill="${c('#739cb8')}"/>`
    + P('M-60 6C-34 24 34 24 56 6C40 2 -40 2 -60 6Z', '#f1d6a0') + P('M-60 6C-34 24 34 24 56 6C32 16 -34 18 -60 6Z', '#d9b27a')
    + P('M-66 6C-62 -26 -30 -50 6 -47C38 -44 58 -20 62 4C62 8 58 10 54 10C20 15 -28 15 -60 11C-64 10 -66 9 -66 6Z', '#7a4f36')
    + P('M-58 2C-54 -22 -28 -42 4 -40C32 -38 50 -18 54 1C20 7 -26 8 -58 2Z', '#a86d42')
    + P('M-52 -1C-50 -12 -43 -22 -34 -28L-24 -14L-30 2C-38 2 -46 1 -52 -1ZM-29 -31C-21 -36 -12 -38 -4 -38L-2 -20L-19 -15ZM2 -38C12 -38 21 -34 28 -29L19 -15L4 -20ZM33 -25C41 -18 46 -9 48 -1C42 1 34 2 27 2L23 -12ZM-19 -10L-2 -15L4 -15L17 -10L21 3C6 5 -10 5 -25 3Z', '#cf9455')
    + P('M-47 -5C-45 -13 -40 -20 -34 -24L-30 -17C-36 -14 -41 -10 -47 -5ZM-24 -30C-18 -33 -12 -35 -7 -35L-6 -29C-12 -28 -17 -27 -22 -24ZM5 -35C12 -34 18 -32 23 -28L20 -23C15 -26 10 -28 6 -29ZM-15 -8L-2 -12L4 -12L9 -10C1 -8 -8 -6 -17 -2Z', '#ecc07f')
    + on(30, '#7fb07c', '#5b8f66', benek)
}

// ── YENGEÇ (±95 × -72..30): boğumlu bacaklar, dişli kıskaçlar, dikenli kabuk, üç ton gölge ──
export function yengec2(c: Ink, t: number, adim: number, yuru: number) {
  const A = '#d9553f', K = '#a53a37', D = '#763051', L = '#ee8662', X = '#f7bd95', P = (d: string, f: string, x = '') => `<path d="${d}" fill="${c(f)}"${x}/>`
  const bog = (p: P2, q: P2, a: number, b: number, f: string) => { const dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy) || 1, nx = -dy / l, ny = dx / l, mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2, m = (a + b) / 2 * 1.18; return P(`M${n1(p[0] + nx * a)} ${n1(p[1] + ny * a)}Q${n1(mx + nx * m)} ${n1(my + ny * m)} ${n1(q[0] + nx * b)} ${n1(q[1] + ny * b)}L${n1(q[0] - nx * b)} ${n1(q[1] - ny * b)}Q${n1(mx - nx * m)} ${n1(my - ny * m)} ${n1(p[0] - nx * a)} ${n1(p[1] - ny * a)}Z`, f) }
  const top = (p: P2, r: number, f: string) => `<circle cx="${n1(p[0])}" cy="${n1(p[1])}" r="${r}" fill="${c(f)}"/>`
  let o = ''
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
    const f = adim + i * 1.75 + (s > 0 ? 0.9 : 0), dx = S(f) * 5 * yuru, up = Math.max(0, Math.cos(f)) * 7 * yuru
    const k: P2 = [s * (30 - i * 3), 0 + i * 3], d: P2 = [s * (64 - i * 9) + dx * 0.5, -13 + i * 6 - up * 0.5], e: P2 = [s * (79 - i * 12) + dx * 0.9, 9 + i * 3 - up * 0.9], u: P2 = [s * (76 - i * 13) + dx, 28 - up]
    const ana = i % 2 ? K : A; o += bog(e, u, 3.4, 0.7, D) + bog(d, e, 4.4, 3.2, ana) + bog(k, d, 6, 4.4, i % 2 ? '#8f3239' : K) + bog([d[0] + s * 0.6, d[1] - 1], [e[0] + s * 0.8, e[1]], 1.3, 0.6, L) + bog([k[0] + s * 8, k[1] - 3.4], [d[0] - s * 3, d[1] - 1.8], 1.3, 1, L) + top(d, 4.3, ana)
  }
  const kis = (s: number) => {
    const by = s < 0 ? 1.12 : 0.94, w = S(t * (1.3 + yuru * 0.8) + s) * 5, g = 4 + Math.max(0, S(t * 4 + s * 2)) * (1 - yuru * 0.8) * 16, om: P2 = [s * 36, -12], dr: P2 = [s * 64, -19 + w * 0.3], bi: P2 = [s * 65, -34 + w * 0.5]
    return bog(om, dr, 6.4, 5.6, K) + bog([om[0], om[1] - 3], [dr[0] - s * 3, dr[1] - 2.6], 1.5, 1.4, L) + top(dr, 6, A) + bog(dr, bi, 5.6, 5, A) + `<g transform="translate(${n1(bi[0])} ${n1(bi[1])}) scale(${s * -by} ${by}) rotate(${n1(-8 + w)})">`
      + `<g transform="rotate(${n1(g)} 9 -10)">${P('M3 -14C9 -19 15 -27 14 -42C13 -45 16 -46 18 -44C28 -34 28 -14 15 -3C9 0 3 -6 3 -14Z', K)}${P('M14 -42C13 -45 16 -46 18 -44C24 -38 26 -30 25 -22C22 -30 19 -36 14 -42Z', L)}${P('M13 -30L9 -28L12 -25ZM11 -24L7 -22L10 -19Z', X)}</g>`
      + P('M-9 6C-22 -2 -25 -20 -16 -34C-10 -43 0 -49 10 -49C13 -49 13 -46 11 -44C5 -39 1 -33 2 -25C10 -21 14 -10 10 0C6 9 -2 11 -9 6Z', A) + P('M-9 6C-16 2 -20 -4 -21 -11C-14 -4 -2 -2 11 -6C11 -4 11 -2 10 0C6 9 -2 11 -9 6Z', K) + P('M-15 -30C-10 -39 -2 -45 6 -47C0 -42 -6 -35 -9 -27C-11 -22 -13 -17 -16 -17C-19 -18 -18 -25 -15 -30Z', L) + P('M-13 -30C-10 -35 -6 -39 -2 -41C-5 -37 -8 -32 -10 -27C-12 -25 -14 -27 -13 -30Z', X)
      + P('M4 -38L8 -37L5 -33ZM2 -31L6 -30L3 -26Z', X) + `<circle cx="-3" cy="-13" r="2.2" fill="${c(K)}"/><circle cx="3" cy="-17" r="1.5" fill="${c(K)}"/><circle cx="-8" cy="-9" r="1.4" fill="${c(K)}"/></g>`
  }
  o += kis(-1) + kis(1)
  for (const s of [-1, 1]) o += bog([s * 11, -30], [s * 14, -44], 3.4, 2.6, K)
  // kabuk: kenar dikenleri, alt gölge, sırt desenleri
  o += P('M-50 -8L-57 -12L-50 -15L-55 -21L-47 -21L-48 -28L-39 -26C-26 -39 26 -39 39 -26L48 -28L47 -21L55 -21L50 -15L57 -12L50 -8C47 8 28 20 0 20C-28 20 -47 8 -50 -8Z', A)
  o += P('M-50 -8C-47 8 -28 20 0 20C28 20 47 8 50 -8C38 2 20 7 0 7C-20 7 -38 2 -50 -8Z', K) + P('M-30 11C-20 17 -10 20 0 20C10 20 20 17 30 11C20 11 12 13 0 13C-12 13 -20 11 -30 11Z', D)
  o += P('M-40 -19C-30 -33 -8 -36 4 -34C-10 -31 -24 -25 -30 -15C-34 -11 -42 -13 -40 -19Z', L) + P('M-35 -20C-29 -28 -18 -31 -10 -32C-18 -28 -26 -24 -30 -18C-32 -16 -36 -17 -35 -20Z', X)
  o += P('M24 -27C29 -29 34 -25 33 -21C31 -17 25 -18 23 -21C21 -23 21 -26 24 -27ZM10 -27C13 -29 17 -27 16 -24C15 -21 10 -22 9 -24ZM35 -14C38 -15 41 -13 40 -10C38 -8 34 -9 34 -11ZM-8 -26C-5 -28 -2 -26 -3 -24C-4 -22 -9 -22 -9 -24ZM21 -12C23 -13 26 -12 25 -10C24 -8 20 -9 20 -10Z', K, ' opacity=".55"')
  o += `<ellipse cx="-23" cy="-3" rx="6" ry="3.6" fill="${c(L)}"/><ellipse cx="23" cy="-3" rx="6" ry="3.6" fill="${c(L)}"/>` + P('M-13 -7C-8 -4 8 -4 13 -7C11 4 6 8 0 8C-6 8 -11 4 -13 -7Z', D) + P('M-7 3C-4 0 4 0 7 3C5 6.5 3 8 0 8C-3 8 -5 6.5 -7 3Z', L)
  const kirp = S(t * 1.3) > 0.985
  for (const s of [-1, 1]) o += kirp ? `<circle cx="${s * 14}" cy="-48" r="8.4" fill="${c(A)}"/><path d="M${s * 14 - 5} -47Q${s * 14} -43 ${s * 14 + 5} -47" fill="none" stroke="${c(D)}" stroke-width="2" stroke-linecap="round"/>` : `<circle cx="${s * 14}" cy="-48" r="8.8" fill="${c(K)}"/><circle cx="${s * 14}" cy="-48.6" r="7.6" fill="${c('#ffffff') === '#ffffff' ? '#ffffff' : '#a5c0dc'}"/><ellipse cx="${n1(s * 14 + S(t * 0.6) * 1.8)}" cy="-48" rx="4.9" ry="5.4" fill="${c('#0b182a')}"/><circle cx="${n1(s * 14 - 1.6 + S(t * 0.6) * 1.8)}" cy="-50.4" r="1.9" fill="${c('#ffffff')}"/><circle cx="${n1(s * 14 + 1.8 + S(t * 0.6) * 1.8)}" cy="-46" r="1" fill="${c('#739cb8')}"/>`
  return o
}
