// OKYANUS ÇİZİM ARAÇLARI: gündüz/gece rengi, yumuşak eğri, uzaktaki balık ve yosun
export type P2 = [number, number]
export const rng = (s: number) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646
const f = (n: number) => (Math.round(n * 10) / 10).toString()
const hx = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
const toH = (a: number[]) => '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')
export type Ink = (c: string) => string
export const dayInk: Ink = c => c
// gece: ormandaki gece çarpanının su altı hâli (kırmızı en çok söner)
const NIGHT_FIX: Record<string, string> = { '#fcdbe1': '#8fd9e0', '#cdeee9': '#4f93b4' }   // mercan uçları gece hafifçe parlar
export const nightInk: Ink = c => {
  if (NIGHT_FIX[c]) return NIGHT_FIX[c]
  const [r, g, b] = hx(c), warm = Math.max(0, Math.min(1, (r - b - 60) / 90)), k = Math.max(0, Math.min(1, (Math.max(r, g, b) - Math.min(r, g, b)) / 120)) * warm
  return toH([r * (0.3 + 0.2 * k) + 6, g * (0.4 + 0.03 * k) + 12, b * 0.5 + 48 - 6 * k])
}

export function smooth(p: P2[], closed = true, k = 6) {
  const n = p.length, g = (i: number) => closed ? p[(i + n) % n] : p[Math.max(0, Math.min(n - 1, i))]
  let d = `M${f(p[0][0])} ${f(p[0][1])}`
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = g(i - 1), b = g(i), c = g(i + 1), e = g(i + 2)
    d += `C${f(b[0] + (c[0] - a[0]) / k)} ${f(b[1] + (c[1] - a[1]) / k)} ${f(c[0] - (e[0] - b[0]) / k)} ${f(c[1] - (e[1] - b[1]) / k)} ${f(c[0])} ${f(c[1])}`
  }
  return d + (closed ? 'Z' : '')
}
// loplu öbek (ormandaki yaprak kümelerinin su altı akrabası: yumuşak mercan)
export function fishD(x: number, y: number, k: number, kind: number) {
  if (kind === 1) return `M${f(x + 17 * k)} ${f(y)}C${f(x + 10 * k)} ${f(y - 13 * k)} ${f(x - 5 * k)} ${f(y - 15 * k)} ${f(x - 11 * k)} ${f(y - 3 * k)}L${f(x - 21 * k)} ${f(y - 10 * k)}Q${f(x - 17 * k)} ${f(y)} ${f(x - 21 * k)} ${f(y + 10 * k)}L${f(x - 11 * k)} ${f(y + 3 * k)}C${f(x - 5 * k)} ${f(y + 15 * k)} ${f(x + 10 * k)} ${f(y + 13 * k)} ${f(x + 17 * k)} ${f(y)}Z`
  const L = kind === 2 ? 34 : 20, H = kind === 2 ? 7 : 6.5
  return `M${f(x + L * k / 2)} ${f(y)}Q${f(x)} ${f(y - H * k)} ${f(x - L * k / 2)} ${f(y)}Q${f(x)} ${f(y + H * k)} ${f(x + L * k / 2)} ${f(y)}ZM${f(x - L * k * 0.42)} ${f(y)}L${f(x - L * k / 2 - 8 * k)} ${f(y - 6 * k)}Q${f(x - L * k / 2 - 4 * k)} ${f(y)} ${f(x - L * k / 2 - 8 * k)} ${f(y + 6 * k)}Z`
}
// uzak dev yosun: tek renk; gövde ve yapraklar birlikte salınır. tip 0 geniş yaprak, 1 uzun şerit yaprak, 2 yapraklı + hava kesecikli
export interface Far { x: number; y: number; h: number; s: number; col: string; ph: number; tip: number; amp: number; n: number }
export function farPath(F: Far, t: number): string {
  const X: P2[] = [], N = 14
  for (let i = 0; i <= N; i++) { const u = i / N, e = u * u * (1.5 - 0.5 * u); X.push([F.x + Math.sin(u * 4.4 + F.ph) * 13 * F.s * u + (Math.sin(t * 0.52 + F.ph - u * 2) + 0.45 * Math.sin(t * 0.23 + F.ph * 2.1)) * F.amp * e, F.y - F.h * u]) }
  const at = (u: number): P2 => { const v = Math.min(N - 0.001, u * N), i = Math.floor(v), q = v - i; return [X[i][0] + (X[i + 1][0] - X[i][0]) * q, X[i][1] + (X[i + 1][1] - X[i][1]) * q] }
  const A: P2[] = [], B: P2[] = []
  X.forEach((p, i) => { const w = (12 - 8.5 * i / N) * F.s; A.push([p[0] - w, p[1]]); B.unshift([p[0] + w, p[1]]) })
  let d = smooth([...A, ...B], true, 7)
  for (let i = 0; i < F.n; i++) {
    const u = 0.14 + i / F.n * 0.84, sd = (i + (F.ph > 3 ? 1 : 0)) % 2 ? 1 : -1, [bx, by] = at(u), w = 1 - u * 0.45, vr = 0.8 + 0.4 * Math.abs(Math.sin(i * 3.1 + F.ph * 5))
    const L = (F.tip === 1 ? 128 : 88) * F.s * w * vr, W = (F.tip === 1 ? 13 : 25) * F.s * w, a = (F.tip === 1 ? 0.88 : 0.72) + Math.sin(i * 1.9 + F.ph) * 0.14 + Math.sin(t * 0.6 + F.ph - i * 0.45) * 0.09
    const ca = Math.cos(a) * sd, sa = -Math.sin(a), q = (p: number, v: number) => `${f(bx + ca * p - sa * v * sd)} ${f(by + sa * p + ca * v * sd)}`
    d += F.tip === 1 ? `M${q(0, -4)}C${q(L * 0.3, -W * 1.4)} ${q(L * 0.7, -W * 0.2)} ${q(L, -W * 1.5)}C${q(L * 0.74, W * 0.9)} ${q(L * 0.34, W * 0.5)} ${q(0, 5)}Z` : `M${q(0, 0)}C${q(L * 0.2, -W * 1.25)} ${q(L * 0.72, -W * 1.1)} ${q(L, 0)}C${q(L * 0.7, W * 0.85)} ${q(L * 0.24, W * 0.8)} ${q(0, 0)}Z`
    if (F.tip === 2) { const rr = 7.5 * F.s * w; d += `M${f(bx - rr)} ${f(by)}a${f(rr)} ${f(rr * 1.3)} 0 1 0 ${f(2 * rr)} 0a${f(rr)} ${f(rr * 1.3)} 0 1 0 ${f(-2 * rr)} 0Z` }
  }
  const [tx, ty] = X[N], lean = X[N][0] - X[N - 2][0], TL = 78 * F.s
  return d + `M${f(tx - 6 * F.s)} ${f(ty + 6)}C${f(tx - 24 * F.s + lean)} ${f(ty - TL * 0.5)} ${f(tx - 6 * F.s + lean * 2)} ${f(ty - TL * 0.9)} ${f(tx + lean * 3)} ${f(ty - TL)}C${f(tx + 20 * F.s + lean * 2)} ${f(ty - TL * 0.6)} ${f(tx + 18 * F.s + lean)} ${f(ty - TL * 0.2)} ${f(tx + 6 * F.s)} ${f(ty + 6)}Z`
}
