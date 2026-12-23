// OKYANUS SAHNESİ (Öztuğ; 23 Aralık onaylandı): Freepik sualtı vektörleri + kodla hareket. Designed by Freepik
import { useEffect, useMemo, useRef } from 'react'
import { rng, dayInk, nightInk, farPath, fishD } from './deniz'
import type { Ink, Far } from './deniz'
import { ANA, PARCA } from './okyanusData'
import { YUZEY, denizati, morJel } from './okyanusHayvan'
import { BUYUK } from './okyanusData2'
import { buyukYol, buyukRenk, kaplumbaga, yengec2 } from './okyanusYeni'
import type { Ad } from './okyanusYeni'
type S1 = [string, string]
const R = (a: number, b: number) => ANA.slice(a, b + 1)
// sudaki açık kuşak: düzgün kıvrımlı, yarım yuvarlaksız
const KUSAK = 'M0 118C70 122 110 165 160 172C220 178 250 148 300 146C370 144 400 176 470 186C560 198 620 150 680 142C710 138 735 144 750 148L750 205C700 190 660 178 610 188C550 200 520 268 440 270C370 270 350 205 300 202C240 200 225 245 170 245C110 245 70 190 0 186Z'
const cizim = (s: S1[], c: Ink) => s.map(([f, d]) => `<path fill="${c(f)}" d="${d}"/>`).join('')
// parçayı zemine oturt: x orta, y taban, h yükseklik
const koy = (ad: string, c: Ink, x: number, y: number, h: number, ayna = false, don = 0) => { const p = PARCA[ad] || BUYUK[ad], k = h / p.h; return `<g transform="translate(${x} ${y}) rotate(${don}) scale(${ayna ? -k : k} ${k}) translate(${-p.w / 2} ${-p.h})">${cizim(p.s, c)}</g>` }
const golge = (c: Ink, L: number[][]) => L.map(([x, y, w]) => `<ellipse cx="${x}" cy="${y}" rx="${w}" ry="${w * 0.2}" fill="${c('#e39a56')}"/>`).join('')
const Raw = ({ h }: { h: string }) => <g dangerouslySetInnerHTML={{ __html: h }} />

// ── SALINAN BİTKİ: her şeklin noktaları tabandan uzaklaştıkça yana kayar (taban sabit) ──
interface Bitki { s: S1[]; y: number; h: number; amp: number; sp: number; ph: number; dal: number; t?: string }
interface Canli { el: SVGPathElement; seg: (string | number)[]; b: Bitki; ph: number; ters: boolean }
const coz = (d: string): (string | number)[] => (d.match(/[MLCZ]|-?[\d.]+/g) || []).map(v => /[MLCZ]/.test(v) ? v : +v)
function eg(L: Canli, t: number) {
  const { b, seg } = L; let o = '', ix = true
  for (let i = 0; i < seg.length; i++) {
    const v = seg[i]; if (typeof v === 'string') { o += v; ix = true; continue }
    if (ix) { const yy = seg[i + 1] as number, u = Math.max(0, Math.min(1.15, L.ters ? (yy - b.y) / b.h : (b.y - yy) / b.h)); o += (v + (Math.sin(t * b.sp + L.ph - u * (L.ters ? 5 : 1.9)) + 0.4 * Math.sin(t * b.sp * 0.47 + L.ph * 1.7)) * b.amp * (L.ters ? u * (1.2 - u * 0.3) : u * u)).toFixed(1) + ' ' } else o += v + ' '
    ix = !ix
  }
  return o
}
function Bitkiler({ list, c, canli }: { list: Bitki[]; c: Ink; canli: React.MutableRefObject<Set<Canli>> }) {
  return <>{list.map((b, i) => <g key={i} transform={b.t}>{b.s.map(([f, d], k) => <path key={k} fill={c(f)} d={d} ref={el => { if (el && !(el as any).__k) { (el as any).__k = 1; canli.current.add({ el, seg: coz(d), b, ph: b.ph + Math.floor(k / b.dal) * 0.7, ters: false }) } }} />)}</g>)}</>
}
const S0 = Math.sin
const uzun = (x: number, y: number, h: number, ph: number, ayna = false): Bitki => { const p = PARCA.uzun, k = h / p.h; return { s: p.s, y: p.h, h: p.h, amp: 34, sp: 0.62, ph, dal: 99, t: `translate(${x} ${y}) scale(${ayna ? -k : k} ${k}) translate(${-p.w / 2} ${-p.h})` } }
const ARKA = (night: boolean): Far[] => { const a = night ? '#1b3f70' : '#1a7f94'; return [
  { x: 470, y: 900, h: 350, s: 0.9, col: a, ph: 0.6, tip: 0, amp: 36, n: 11 }, { x: 610, y: 905, h: 250, s: 0.7, col: a, ph: 4.1, tip: 2, amp: 26, n: 9 }, { x: 830, y: 905, h: 400, s: 0.95, col: a, ph: 2.4, tip: 1, amp: 40, n: 12 },
  { x: 1010, y: 905, h: 280, s: 0.75, col: a, ph: 5.3, tip: 0, amp: 28, n: 9 }, { x: 1180, y: 900, h: 380, s: 0.95, col: a, ph: 1.3, tip: 2, amp: 38, n: 12 }] }
function FarWeeds({ list, refs }: { list: Far[]; refs: React.MutableRefObject<Map<string, [SVGPathElement, Far]>> }) {
  return <>{list.map((F, i) => <path key={i} ref={el => { const k = F.x + '-' + F.tip; if (el) refs.current.set(k, [el, F]); else refs.current.delete(k) }} d={farPath(F, 0)} fill={F.col} />)}</>
}
// Uzaktan geçenler: her geçişte yön, yükseklik, hız, dağılım ve bekleme yeniden rastgele
type Tur = 'suru'
export function gecis(host: HTMLDivElement, tur: Tur, night: boolean, ilk: number, live: { on: boolean }) {
  const R = Math.random, NS = 'http://www.w3.org/2000/svg', koyu = night ? '#0e3468' : '#12677f', acik = night ? '#123b72' : '#187689'
  const run = (bas: number) => {
    if (!live.on) return
    const W = host.clientWidth || 1280, H = host.clientHeight || 800, u = Math.max(0.55, Math.min(1.25, W / 1280)), sag = R() < 0.5
    const el = document.createElementNS(NS, 'svg'); let w = 300, h = 160, sure = 60, raf = 0, ust = 0.08 + R() * 0.4
    const P = (d: string, col: string) => { const p = document.createElementNS(NS, 'path'); p.setAttribute('d', d); p.setAttribute('fill', col); el.appendChild(p); return p }
    if (tur === 'suru') {
      const bic = R() < 0.55 ? 0 : R() < 0.6 ? 1 : 2, n = bic === 0 ? 12 + Math.floor(R() * 20) : bic === 1 ? 4 + Math.floor(R() * 6) : 3 + Math.floor(R() * 5), k0 = (bic === 1 ? 0.85 : bic === 2 ? 0.95 : 0.7) * (0.75 + R() * 0.5), sekil = R()
      w = 330; h = 170; sure = 46 + R() * 44; const col = R() < 0.5 ? koyu : acik, yer: number[][] = []
      for (let i = 0, d = 0; i < n && d < 400; d++) {
        let x: number, y: number
        if (sekil < 0.35) { const a = R() * 6.28, q = Math.sqrt(R()); x = 165 + Math.cos(a) * q * 130; y = 85 + Math.sin(a) * q * 58 }            // küme
        else if (sekil < 0.7) { x = 30 + R() * 270; y = 85 + Math.sin(x * 0.022 + sekil * 9) * 38 + (R() - 0.5) * 34 }                             // kıvrılan şerit
        else { x = 300 - R() * 270; y = 85 + (R() - 0.5) * (300 - x) * 0.55 }                                                                       // ok biçimi
        const ar = bic === 0 ? 17 : 34; if (yer.some(p => Math.abs(p[0] - x) < ar * 1.3 && Math.abs(p[1] - y) < ar * 0.62)) continue
        yer.push([x, y]); i++; const p = P(fishD(x, y, k0 * (0.8 + R() * 0.45), bic), col)
        p.animate([{ transform: 'translate(0,0)' }, { transform: `translate(${(R() - 0.5) * 16}px,${(R() - 0.5) * 12}px)` }, { transform: 'translate(0,0)' }], { duration: 3600 + R() * 4200, iterations: Infinity, easing: 'ease-in-out', delay: -R() * 4000 })
      }
    }
    if (!el.getAttribute('viewBox')) el.setAttribute('viewBox', `0 0 ${w} ${h}`)
    w *= u; h *= u; el.setAttribute('style', `position:absolute;left:0;top:${ust * H}px;width:${w}px;height:${h}px;overflow:visible;will-change:transform;opacity:${tur === 'suru' ? 0.7 + R() * 0.25 : 0.78}`); host.appendChild(el)
    const y = () => (R() - 0.5) * H * 0.16, fl = sag ? '' : ' scaleX(-1)', x = (q: number) => sag ? -w + (W + 2 * w) * q - w * 0 : W + (-W - w) * q, e = tur === 'suru' ? 0 : tur === 'yunus' ? 7 : (R() - 0.5) * 12
    const an = el.animate([0, 0.35, 0.7, 1].map((q, i) => ({ transform: `translate(${x(q)}px,${i ? y() : 0}px)${fl} rotate(${i % 2 ? e : -e}deg)`, offset: q })), { duration: sure * 1000, easing: 'linear' })
    if (bas > 0) an.currentTime = sure * 1000 * bas
    an.onfinish = () => { cancelAnimationFrame(raf); el.remove(); setTimeout(() => run(0), (tur === 'suru' ? 1 + R() * 9 : 9 + R() * 22) * 1000) }
  }
  run(ilk)
}

// Yakından geçen renkli balıklar ve süzülen denizanası (kartların arkasında)
const sagaBakan: Record<string, boolean> = { cizgili: false, cerrah: false, palyaco: true, sari: true }
export function yakin(host: HTMLDivElement, c: Ink, ilk: number, live: { on: boolean }, son: { v: string }) {
  const A = Math.random, run = (bas: number) => {
    if (!live.on) return
    const W = host.clientWidth || 1280, H = host.clientHeight || 800, u = Math.max(0.55, Math.min(1.3, W / 1280)), ad = Object.keys(sagaBakan).filter(k => k !== son.v)[Math.floor(A() * 3)]; son.v = ad
    const p = PARCA[ad], sag = A() < 0.5, n = ad === 'palyaco' ? 1 + Math.floor(A() * 3) : A() < 0.25 ? 2 : 1, w = (ad === 'cizgili' ? 122 : ad === 'cerrah' ? 104 : 92) * u * (0.8 + A() * 0.4), h = w * p.h / p.w
    const el = document.createElement('div'), ust = (0.2 + A() * 0.42) * H, gen = w * (n > 1 ? 2.5 : 1); el.setAttribute('style', `position:absolute;left:0;top:${ust}px;width:${gen}px;height:${h * (n > 1 ? 2 : 1)}px;will-change:transform`)
    for (let i = 0; i < n; i++) { const k = i ? 0.66 + A() * 0.16 : 1, x = i === 0 ? 0 : (i === 1 ? w * 1.15 : w * 0.5), y = i === 0 ? 0 : (i === 1 ? h * (0.3 + A() * 0.4) : h * 1.05)
      el.innerHTML += `<svg viewBox="0 0 ${p.w} ${p.h}" style="position:absolute;left:${x}px;top:${y}px;width:${w * k}px;height:${h * k}px;overflow:visible;transform:scaleX(${sag === sagaBakan[ad] ? 1 : -1})"><g class="ok-yuz" style="transform-origin:${sagaBakan[ad] ? p.w * 0.7 : p.w * 0.3}px ${p.h / 2}px;animation-delay:-${(A() * 2).toFixed(2)}s">${cizim(p.s, c)}</g></svg>` }
    host.appendChild(el); const y = () => (A() - 0.5) * H * 0.13, x = (q: number) => sag ? -gen + (W + gen) * q : W - (W + gen) * q
    const sure = (30 + A() * 22) * 1000, an = el.animate([0, 0.3, 0.55, 0.8, 1].map(q => ({ transform: `translate(${x(q)}px,${q ? y() : 0}px)`, offset: q, easing: 'ease-in-out' })), { duration: sure })
    if (bas) an.currentTime = sure * bas
    an.onfinish = () => { el.remove(); setTimeout(() => run(0), (3 + A() * 12) * 1000) }
  }
  run(ilk)
}
// Renkli büyük hayvanlar: her şeritte aynı anda tek hayvan geçer, sırayla karışık
type Buyuk = Ad | 'kaplumbaga'
const OLCU: Record<Buyuk, { en: number; sag: boolean; don: number; sure: number }> = { yunus: { en: 235, sag: false, don: -13, sure: 30 }, balina: { en: 430, sag: false, don: -7, sure: 62 }, manta: { en: 270, sag: true, don: -24, sure: 46 }, orkinos: { en: 190, sag: true, don: 0, sure: 26 }, kaplumbaga: { en: 185, sag: true, don: -4, sure: 58 } }
export function serit(host: HTMLDivElement, c: Ink, liste: Buyuk[], ust0: number, ust1: number, ilk: number, live: { on: boolean }) {
  const A = Math.random; let sira: Buyuk[] = [...liste], once = ilk
  const run = () => {
    if (!live.on) return
    const ad = sira.shift()!; if (!sira.length) { sira = [...liste].sort(() => A() - 0.5); if (sira[0] === ad) sira.reverse() }
    const W = host.clientWidth || 1280, H = host.clientHeight || 800, u = Math.max(0.5, Math.min(1.2, W / 1280)), o = OLCU[ad], n = ad === 'yunus' || ad === 'orkinos' ? 1 + Math.floor(A() * 3) : 1, sag = A() < 0.5, ayna = sag !== o.sag
    const p = ad === 'kaplumbaga' ? { w: 215, h: 150 } : BUYUK[ad], w = o.en * u * (0.92 + A() * 0.16), h = w * p.h / p.w, gen = w * (n > 2 ? 2.1 : n > 1 ? 1.75 : 1)
    const el = document.createElement('div'); el.setAttribute('style', `position:absolute;left:0;top:${(ust0 + A() * (ust1 - ust0)) * H}px;width:${gen}px;height:${h}px;will-change:transform`)
    // önde giden büyük, arkadakiler biraz küçük
    const G = Array.from({ length: n }, (_, i) => {
      const k = [1, 0.76, 0.6][i], x = [0, 0.92, 0.62][i] * w, y = [0, -0.12, 0.72][i] * h, d = document.createElement('div')
      d.setAttribute('style', `position:absolute;top:${y}px;${sag ? 'right' : 'left'}:${x}px;width:${w * k}px;height:${h * k}px`)
      d.innerHTML = `<svg viewBox="${ad === 'kaplumbaga' ? '-105 -55 215 150' : `0 0 ${p.w} ${p.h}`}" style="width:100%;height:100%;overflow:visible;transform:scaleX(${ayna ? -1 : 1}) rotate(${o.don}deg)">${ad === 'kaplumbaga' ? '' : buyukRenk(ad).map(f => `<path fill="${c(f)}"/>`).join('')}</svg>`
      el.appendChild(d); return { svg: d.firstElementChild!, yol: Array.from(d.querySelectorAll('path')), ph: i * 1.9 }
    })
    host.appendChild(el)
    let raf = 0, last = 0; const t = (now: number) => { raf = requestAnimationFrame(t); if (now - last < 40) return; last = now; for (const g of G) { const q = now / 1000 + g.ph; if (ad === 'kaplumbaga') g.svg.innerHTML = kaplumbaga(c, q); else { const D = buyukYol(ad, q); g.yol.forEach((e, i) => e.setAttribute('d', D[i])) } } }; raf = requestAnimationFrame(t)
    const pay = 60, x = (q: number) => sag ? -gen - pay + (W + gen + 2 * pay) * q : W + pay - (W + gen + 2 * pay) * q, yy = [0, A() - 0.5, A() - 0.5, A() - 0.5, 0].map(v => v * H * 0.09), sure = o.sure * (0.9 + A() * 0.3) * 1000
    const e = yy.map((v, i) => i && i < 4 ? Math.max(-6, Math.min(6, (yy[i + 1] - yy[i - 1]) * 0.12)) * (sag ? 1 : -1) : 0)
    const an = el.animate([0, 0.25, 0.5, 0.75, 1].map((q, i) => ({ transform: `translate(${x(q)}px,${yy[i]}px) rotate(${e[i]}deg)`, offset: q })), { duration: sure })
    if (once) { an.currentTime = sure * once; once = 0 }
    an.onfinish = () => { cancelAnimationFrame(raf); el.remove(); setTimeout(run, (2 + A() * 7) * 1000) }
  }
  run()
}
// calm: kart ekranları. Hiçbir şey kıpırdamaz (buzlu cam kartların arkası), büyük hayvan ve denizanası yok.
export function OkyanusSahnesi({ time, cls = 'kf-bg', calm = false, yer: duzen }: { time: 'gunduz' | 'gece'; cls?: string; calm?: boolean; yer?: 'yuva' | 'harita' }) {
  const night = time === 'gece', c = night ? nightInk : dayInk, yuva = !!duzen, dx = duzen === 'harita' ? 118 : 0   // haritada ev ortada: sarı denizatı ve yengeç sağa kayar
  const S = useMemo(() => ({
    arka: cizim([['#3294a8', KUSAK]], c) + cizim(R(15, 16), c), uzakot: cizim(R(1, 14), c), yuzey: YUZEY(c),
    kayaL: cizim(R(17, 36), c), kayaR: cizim(R(37, 51), c), kum: cizim(R(107, 135), c), tasL: cizim(R(160, 165), c), tasR: cizim(R(166, 178), c),
    orta: golge(c, [[400, 444, 33]]) + koy('beyin', c, 398, 446, 44), // yuvada incili istiridye evin yanında tek başına durmaz: sağdaki mercanların arasına, kayanın dibine sokulur
    inci: yuva ? golge(c, [[598, 470, 46]]) + koy('inciSet', c, 598, 474, 74, false, -5) : '', onde: (yuva ? '' : golge(c, [[480, 468, 52]]) + koy('inciSet', c, 480, 474, 88)) + koy('yildiz', c, 372, 484, 28, false, -8),
    solArka: koy('pembe', c, 92, 440, 118) + koy('dal', c, 26, 408, 92), solOn: golge(c, [[158, 476, 14]]) + koy('mor', c, 172, 480, 84, true) + koy('yildiz', c, 118, 462, 24, false, 14),
    sagArka: (yuva ? koy('turkuaz', c, 556, 452, 66, true) : '') + koy('boru', c, 668, 446, 128) + koy('pembe', c, 590, 436, 104, true), sagOn: (yuva ? '' : golge(c, [[574, 447, 24]]) + koy('turkuaz', c, 574, 450, 72, true)) + koy('mor', c, 640, 462, 62),
    bordoL: [{ s: R(92, 98), y: 452, h: 108, amp: 9, sp: 0.8, ph: 0.4, dal: 1 }] as Bitki[], bordoR: [{ s: R(99, 106), y: 434, h: 110, amp: 9, sp: 0.75, ph: 2, dal: 1 }] as Bitki[],
    yesilL: [{ s: R(136, 147), y: 455, h: 115, amp: 13, sp: 1, ph: 0, dal: 1 }] as Bitki[], yesilR: [{ s: R(148, 159), y: 460, h: 115, amp: 13, sp: 0.95, ph: 3, dal: 1 }] as Bitki[],
    uzunL: [uzun(24, 462, 236, 1.1)], uzunR: [uzun(730, 456, 250, 2.7, true)], far: ARKA(night),
  }), [night, yuva])
  const canli = useRef(new Set<Canli>()), fars = useRef(new Map<string, [SVGPathElement, Far]>()), yol = useRef<HTMLDivElement>(null), on = useRef<HTMLDivElement>(null), jel = useRef<HTMLDivElement>(null), yen = useRef<SVGGElement>(null), at1 = useRef<SVGGElement>(null)
  useEffect(() => {
    const a = yol.current, b = on.current, j = jel.current; if (!a || !b || !j) return
    const dur = matchMedia('(prefers-reduced-motion: reduce)').matches, live = { on: true }, son = { v: '' }, z: number[] = [], P = PARCA.deniz
    // denizanası: çan ve kollar tek çizim; kollar dalgalanır
    j.innerHTML = `<svg class="ok-jel j0" viewBox="0 0 ${P.w} ${P.h}">${cizim(P.s, c)}</svg><svg class="ok-jel j1" viewBox="-70 -64 140 175"></svg><svg class="ok-jel at" viewBox="-42 -78 84 160"></svg>`
    const jl: Canli[] = []; j.querySelectorAll('.j0').forEach((s, i) => s.querySelectorAll('path').forEach((el, k) => { const by = Math.min(...(P.s[k][1].match(/-?[\d.]+/g) || []).filter((_, q) => q % 2).map(Number)); if (by > 44) jl.push({ el, seg: coz(P.s[k][1]), b: { s: [], y: 50, h: P.h - 50, amp: 7, sp: 1.3, ph: i * 2, dal: 1 }, ph: i * 2, ters: true }) }))
    const mor = j.querySelector('.j1')!, pembeAt = j.querySelector('.at')!, SARI = { ana: '#f2b84b', koyu: '#c9772f', acik: '#fbdf95', yuzgec: '#f7cf7a' }, PEMBE = { ana: '#e88aa6', koyu: '#b3527c', acik: '#f8c3cf', yuzgec: '#f3a9bd' }
    let yx = dx ? 520 : 462, yon = 1, hiz = 0, adim = 0, dur2 = 4, eski = 0   // yengeç: konum, yön, hız, bekleme
    const canlilar = (t: number) => {
      const dt = Math.min(0.1, eski ? t - eski : 0); eski = t; dur2 -= dt
      if (dur2 < 0) { if (hiz) { hiz = 0; dur2 = 2 + Math.random() * 4 } else { hiz = 1; dur2 = 4 + Math.random() * 7; if (Math.random() < 0.4) yon = -yon } }
      if (hiz) { yx += yon * 9 * dt; adim += dt * 9 * yon; if (yx > (dx ? 556 : 500)) yon = -1; if (yx < (dx ? 508 : 330)) yon = 1 }
      const y = 489 + S0(yx * 0.03) * 2, g = yen.current; if (g) { g.setAttribute('transform', `translate(${yx.toFixed(1)} ${(y - 11 + (hiz ? Math.abs(S0(adim)) * -0.8 : 0)).toFixed(1)}) scale(.4)`); g.innerHTML = `<ellipse cx="0" cy="27" rx="70" ry="6" fill="${c('#e39a56')}"/>` + yengec2(c, t, adim, hiz) }
      const a1 = at1.current
      if (a1) { const vx = Math.cos(t * 0.09) + 0.5 * Math.cos(t * 0.23); a1.setAttribute('transform', `translate(${(412 + dx + S0(t * 0.09) * (dx ? 24 : 46) + S0(t * 0.23) * 10).toFixed(1)} ${(400 + S0(t * 0.31) * 9 + S0(t * 0.8) * 3).toFixed(1)}) rotate(${(S0(t * 0.5) * 5 + 3).toFixed(1)}) scale(${(-Math.max(-1, Math.min(1, vx * 5)) * 0.37 || 0.01).toFixed(3)} .37)`); a1.innerHTML = denizati(c, SARI, t, 0) }
      pembeAt.innerHTML = denizati(c, PEMBE, t, 2.4)
      mor.innerHTML = morJel(c, t)
    }
    canlilar(1)
    if (calm) { j.innerHTML = ''; return }
    if (dur) return
    // denizanaları ve pembe denizatı denizin içinde sürekli süzülür: hiç durmayan, kendine kapanan geniş bir yol
    const suz = (sec: string, sure: number, cx: number, cy: number, A: number, C: number, f: number, don: (vx: number) => string) => {
      const N = 120, T = Math.PI * 2, K = Array.from({ length: N + 1 }, (_, i) => { const u = i / N * T, x = cx + A * S0(u + f) + A * 0.22 * S0(3 * u + f * 2), y = cy + C * S0(2 * u + f * 1.7) + C * 0.45 * S0(5 * u + f), vx = Math.cos(u + f) + 0.66 * Math.cos(3 * u + f * 2); return { transform: `translate(${x.toFixed(2)}vw,${y.toFixed(2)}vh) ${don(vx)}` } })
      const an = j.querySelector(sec)!.animate(K, { duration: sure * 1000, iterations: Infinity }); an.currentTime = Math.random() * sure * 1000
    }
    const egim = (vx: number) => `rotate(${(Math.max(-1, Math.min(1, vx)) * 20).toFixed(1)}deg)`
    suz('.j0', 170, 68, 20, 22, 9, 0.6, egim); suz('.j1', 190, 34, 24, 26, 11, 3.4, egim)
    suz('.at', 260, 46, 42, 34, 10, 5, vx => `scaleX(${(-Math.max(-1, Math.min(1, vx * 6)) || 0.01).toFixed(2)})`)
    for (const q of [0.45, 0.2]) gecis(a, 'suru', night, q, live)
    yakin(b, c, 0.62, live, son)
    serit(a, c, ['yunus', 'balina', 'manta'], 0.12, 0.26, 0.3, live); serit(a, c, ['kaplumbaga', 'orkinos'], 0.42, 0.56, 0.42, live)
    let raf = 0, last = 0, n = 0
    const tick = (now: number) => {
      raf = requestAnimationFrame(tick); if (now - last < 38) return; last = now; n++; const t = now / 1000
      for (const L of canli.current) { if (!L.el.isConnected) { canli.current.delete(L); continue } L.el.setAttribute('d', eg(L, t)) }
      if (n % 2) for (const [el, F] of fars.current.values()) el.setAttribute('d', farPath(F, t)); else { for (const L of jl) L.el.setAttribute('d', eg(L, t)); canlilar(t) }
    }
    raf = requestAnimationFrame(tick)
    return () => { live.on = false; cancelAnimationFrame(raf); z.forEach(clearTimeout); a.innerHTML = b.innerHTML = '' }
  }, [night, calm, dx])
  const dots = useMemo(() => { const r = rng(5); return Array.from({ length: night ? 32 : 24 }, () => [r(), r(), r(), r()]) }, [night]), yer = [[7, 6], [57, 4], [93, 6], [33, 7], [75, 9]]
  const V = '0 0 750 500', B = (l: Bitki[]) => <Bitkiler list={l} c={c} canli={canli} />
  return <div className={cls + ' ok' + (night ? ' ok-n' : '') + (calm ? ' ok-dur' : '')} aria-hidden="true" style={{ background: c('#1a8a9f') }}><style>{OK_CSS}</style>
    <svg viewBox={V} preserveAspectRatio="xMidYMax slice"><Raw h={S.arka} /></svg>
    {S.yuzey.map((h, i) => <svg key={i} className={"ok-ust u" + (i + 1)} viewBox="0 0 1500 100" preserveAspectRatio="none"><Raw h={h} /></svg>)}
    <div className="ok-gunes" />
    <svg className="ok-ray r1" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMin slice"><path d="M430 -20L560 -20L420 860L120 860ZM820 -20L900 -20L960 860L760 860Z" fill="#dff6f6" /></svg>
    <svg className="ok-ray r2" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMin slice"><path d="M610 -20L760 -20L740 860L460 860ZM1000 -20L1120 -20L1330 860L1090 860Z" fill="#dff6f6" /></svg>
    <svg className="ok-geri" viewBox={V} preserveAspectRatio="xMidYMax slice"><Raw h={S.uzakot} /><g transform="scale(.46875)"><FarWeeds list={S.far} refs={fars} /></g></svg>
    <div className="ok-yol" ref={yol} />
    <div className="ok-baslik" />
    <svg viewBox={V} preserveAspectRatio="xMinYMax slice"><Raw h={S.kayaL} /></svg>
    <svg viewBox={V} preserveAspectRatio="xMaxYMax slice"><Raw h={S.kayaR} /></svg>
    <div className="ok-yol" ref={jel} /><div className="ok-yol" ref={on} />
    <svg viewBox={V} preserveAspectRatio="xMidYMax slice">{B(S.bordoL)}{B(S.bordoR)}<Raw h={S.kum} /><Raw h={S.orta} /><Raw h={S.onde} /><g ref={at1} /><g ref={yen} /></svg>
    <svg className="ok-sol" viewBox={V} preserveAspectRatio="xMinYMax slice">{B(S.uzunL)}<Raw h={S.solArka} />{B(S.yesilL)}<Raw h={S.tasL} /><Raw h={S.solOn} /></svg>
    <svg className="ok-sag" viewBox={V} preserveAspectRatio="xMaxYMax slice">{B(S.uzunR)}<Raw h={S.sagArka} />{B(S.yesilR)}<Raw h={S.inci} /><Raw h={S.tasR} /><Raw h={S.sagOn} /></svg>
    {(!calm || night) && dots.map(([a, b, d, e], i) => night
      ? <i key={'p' + i} className="ok-pl" style={{ left: `${a * 100}%`, top: `${8 + b * 84}%`, width: 4 + d * 5, height: 4 + d * 5, animationDuration: `${6 + e * 7}s`, animationDelay: `${-a * 12}s` }} />
      : <i key={'b' + i} className="ok-bu" style={{ left: `${yer[i % 5][0] + a * yer[i % 5][1]}%`, width: 7 + d * d * 26, height: 7 + d * d * 26, animationDuration: `${15 + e * 9}s`, animationDelay: `${-b * 24}s` }} />)}
  </div>
}
const OK_CSS = `
.ok{overflow:hidden}
.ok>svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.ok-dur *{animation:none!important}.ok-dur>.ok-ray{opacity:.07}.ok-dur>.ok-pl{opacity:.6}
.ok>.ok-ust{inset:auto;left:0;top:-4px;width:200%;height:20%;will-change:transform;animation:okUst 95s linear infinite}.ok>.ok-ust.u2{animation-duration:70s;animation-direction:reverse}.ok>.ok-ust.u3{animation-duration:52s}
@keyframes okUst{to{transform:translateX(-50%)}}
.ok-gunes{position:absolute;left:26%;top:0;width:64%;height:34%;background:radial-gradient(ellipse 50% 100% at 50% 0,rgba(236,252,252,.6),rgba(214,243,245,.22) 45%,rgba(214,243,245,0) 100%)}.ok-n .ok-gunes{opacity:.16}
.ok>.ok-ray{will-change:opacity;animation:okRay 11s ease-in-out infinite alternate}.ok>.ok-ray.r2{animation-duration:14s;animation-delay:-6s}
@keyframes okRay{from{opacity:.03}to{opacity:.09}}.ok-n>.ok-ray{animation-name:okRayN}@keyframes okRayN{from{opacity:.015}to{opacity:.045}}
@media(min-aspect-ratio:2/1){.ok>.ok-geri{transform:scaleY(.72);transform-origin:50% 84%}.ok>.ok-sol{transform:scale(.8);transform-origin:0 100%}.ok>.ok-sag{transform:scale(.8);transform-origin:100% 100%}}
.ok-yol{position:absolute;inset:0;overflow:hidden;pointer-events:none}
.ok-baslik{position:absolute;left:0;top:0;width:min(50%,720px);height:190px;background:radial-gradient(ellipse 62% 98% at 37% 0,rgba(12,92,116,.82),rgba(12,92,116,.56) 50%,rgba(12,92,116,0) 100%)}@media(min-width:1500px){.ok-baslik{left:7%;width:min(56%,1000px);background:radial-gradient(ellipse 49% 98% at 50% 0,rgba(12,92,116,.82),rgba(12,92,116,.56) 50%,rgba(12,92,116,0) 100%)}}
.ok-n .ok-baslik{opacity:.5}
.ok-yuz{animation:okYuz 1.7s ease-in-out infinite}
@keyframes okYuz{0%,100%{transform:scaleX(1) rotate(-1.2deg)}50%{transform:scaleX(.94) rotate(1.2deg)}}
.ok-jel{position:absolute;overflow:visible;will-change:transform}
.ok-jel.j0{left:0;top:0;height:29%;transform:translate(76vw,14vh) rotate(17deg)}
.ok-jel.j1{left:0;top:0;height:25%;transform:translate(24vw,24vh) rotate(-24deg)}
.ok-jel.at{left:0;top:0;height:max(7.2vw,11.5vh);transform:translate(48vw,44vh)}
.ok>i{position:absolute;border-radius:50%;will-change:transform,opacity;pointer-events:none}
.ok-bu{bottom:-40px;background:radial-gradient(ellipse 21% 15% at 35% 28%,rgba(255,255,255,.92) 0 82%,transparent 100%),radial-gradient(circle at 63% 30%,rgba(255,255,255,.7) 0 6%,transparent 9%),radial-gradient(circle at 50% 50%,rgba(168,222,227,.34) 0 60%,rgba(190,234,237,.62) 100%);animation:okBu linear infinite}
@keyframes okBu{0%{transform:translate(0,0);opacity:0}8%{opacity:.95}30%{transform:translate(9px,-32vh)}60%{transform:translate(-8px,-66vh)}90%{opacity:.85}100%{transform:translate(6px,-108vh);opacity:0}}
.ok-pl{background:#b9fff0;box-shadow:0 0 10px 3px rgba(98,236,222,.6);animation:okPl ease-in-out infinite}
@keyframes okPl{0%,100%{transform:translate(0,0);opacity:.12}30%{transform:translate(9px,-14px);opacity:.95}60%{transform:translate(-7px,-24px);opacity:.3}80%{transform:translate(-12px,-8px);opacity:.85}}
@media (prefers-reduced-motion:reduce){.ok *{animation:none!important}}
`
