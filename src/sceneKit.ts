// ═══════════════════════════════════════════════════════════════════════════
// Çocuk paneli sahnelerinin ortak çizim yardımcıları (16 Aralık)
// Orman haritası (ForestMap), ünite sayfasının orman sahnesi (UnitScene) ve
// Öztuğ'un okyanus sahnesi (OceanScene) bunları kullanır.
// ═══════════════════════════════════════════════════════════════════════════

export type FSeason = 'ilkbahar' | 'yaz' | 'sonbahar' | 'kis'
export type FTime = 'gunduz' | 'gece'

const hx = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16))
export const mix = (a: string, b: string, t: number) => {
  const A = hx(a), B = hx(b)
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('')
}

export function rng(seed: number) { let s = seed; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646 }
export const ridge = (base: number, parts: [number, number, number][]) => (x: number) =>
  base + parts.reduce((a, [amp, freq, ph]) => a + amp * Math.sin(x * freq + ph), 0)

export const f1 = (n: number) => n.toFixed(1)
export function areaPath(f: (x: number) => number, x0 = -160, x1 = 1760, step = 16, bottom = 1100) {
  let d = `M${x0} ${bottom} L${x0} ${f1(f(x0))}`
  for (let x = x0 + step; x <= x1; x += step) d += ` L${x} ${f1(f(x))}`
  return d + ` L${x1} ${bottom} Z`
}

// Dönmüş + taşınmış yaprak (tek path içinde birleştirmek için)
export function leafAt(x: number, y: number, a: number, L: number, W: number) {
  const c = Math.cos((a * Math.PI) / 180), s = Math.sin((a * Math.PI) / 180)
  const P = (u: number, v: number) => `${f1(x + u * c - v * s)} ${f1(y + u * s + v * c)}`
  return `M${P(0, 0)} Q${P(L * 0.45, -W)} ${P(L, 0)} Q${P(L * 0.45, W)} ${P(0, 0)} Z `
}

// Çok hafif kâğıt dokusu (bir kez üretilen 160 px PNG)
let GRAIN = ''
export function grain() {
  if (GRAIN) return GRAIN
  try {
    const c = document.createElement('canvas'); c.width = c.height = 160
    const x = c.getContext('2d'); if (!x) return ''
    const im = x.createImageData(160, 160)
    for (let i = 0; i < im.data.length; i += 4) { const v = 110 + Math.random() * 145; im.data[i] = im.data[i + 1] = im.data[i + 2] = v; im.data[i + 3] = 255 }
    x.putImageData(im, 0, 0); GRAIN = c.toDataURL('image/png')
  } catch { GRAIN = '' }
  return GRAIN
}
