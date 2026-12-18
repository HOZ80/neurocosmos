// ═══════════════════════════════════════════════════════════════════════════
// Çocuk paneli: KART EKRANLARI ARKA PLANI — mantarlı Freepik serisinin 6998549
// sahnesi (ağaçlı açıklık, önde devrik kütük) olduğu gibi; harita ve ünite sayfasıyla
// aynı tema (Hatice 18 Ara: "drill ve gramer kart ekranına bu görsel gelsin", Luna kütüğün üstünde).
// DURGUN ("donma, yavaşlama istemiyorum" → arkada hiçbir şey kıpırdamaz):
// - Mevsim (tarihe göre) ve gece = haritadaki renk kurallarıyla yeniden boyama:
//   gök ve uzak tepeler mevsimin serideki karşılığına döner, yapraklar mevsime göre;
//   kışın zemin karlı, taçlarda, çalılarda ve kütükte kar, mantar/çiçek/sarı yaprak yok;
//   gece prototipteki çarpan + lacivert gök.
// - Görünen kısım: geniş ekranda alt kenara yaslı (kütük hep görünür), Luna kütüğün
//   üstüne oturur (useCardView koltuğun ekrandaki yerini verir). Telefonda kütüğün küçük
//   kopyası (LunaLog) Luna'nın altında durur.
// Designed by Freepik (freepik.com)
// ═══════════════════════════════════════════════════════════════════════════
import { useEffect, useMemo, useState } from 'react'
import { f1 } from './sceneKit'
import type { FSeason, FTime } from './sceneKit'
import { leafColor, nightOf } from './ForestMap'
import { KS, KS_PAL, KS_CLIP, KS_G, KS_KAR } from './cardSceneData'
import { FP, FP_PAL } from './forestParts'

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const h2r = (h: string) => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16))
const lum = (h: string) => { const [r, g, b] = h2r(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b }

// Gök ve uzak tepeler (sahnenin yaz renkleri) → mevsimin serideki karşılığı
// (haritadaki themeOf gök/tepe renkleriyle aynı)
const SKY: Record<string, Record<FSeason, string>> = {
  '#aadee3': { yaz: '#aadee3', ilkbahar: '#d5e5be', sonbahar: '#ffdea1', kis: '#b6e2e6' },
  '#b2e0e5': { yaz: '#b2e0e5', ilkbahar: '#dfeccd', sonbahar: '#ffe5b4', kis: '#cdebec' },
  '#67c2c8': { yaz: '#67c2c8', ilkbahar: '#bdce96', sonbahar: '#eec17f', kis: '#c6e8ea' },
  '#2da59b': { yaz: '#2da59b', ilkbahar: '#a7b480', sonbahar: '#d2a56c', kis: '#87d0cc' },
  '#078472': { yaz: '#078472', ilkbahar: '#7b8052', sonbahar: '#b78b57', kis: '#6abcb1' },
}
const NIGHT_SKY: Record<string, string> = { '#aadee3': '#0f1b40', '#b2e0e5': '#1d2a5a' }
const inR = (i: number, a: number, b: number) => i >= a && i <= b
const G = KS_G
const GROUND: [number, number][] = [[160, 171], [267, 279]]      // çayır (orta ve ön)
// kışın gizlenen mantarlar, çiçekler ve sarı/turuncu yapraklar
const WARM: [number, number][] = [[68, 69], [172, 182], [190, 200], [245, 260], [280, 283]]
// sonbaharda ağaçlar farklı tonlarda kalsın (haritadaki gibi): 0 turuncu, 1 zeytin, 2 yeşil
const AUTUMN_V: [string, number][] = [['agacSag', 0], ['agacSol', 2], ['agacSolOrta', 1], ['agacSagOrta', 0]]
const LOG: [number, number] = [295, 309]                         // devrik kütük
// Luna'nın oturduğu yer: kütüğün üst kenarı, dal çıkıntısının sağı (sahne birimi)
const SEAT = { x: 92, y: 449 }

function colorOf(i: number, base: string, season: FSeason, night: boolean): string | null {
  let c = base
  const sky = SKY[base]
  if (sky) {
    if (night && NIGHT_SKY[base]) return NIGHT_SKY[base]
    c = sky[season]
  } else if (GROUND.some(([a, b]) => inR(i, a, b))) {
    if (season === 'kis') c = lum(c) < 70 ? '#cdebec' : lum(c) < 130 ? '#e6f5f5' : '#ffffff'
    else if (season !== 'sonbahar') c = leafColor(c, season, 0)
  } else {
    if (season === 'kis' && WARM.some(([a, b]) => inR(i, a, b))) return null
    const av = AUTUMN_V.find(([k]) => inR(i, G[k][0], G[k][1]))
    c = leafColor(c, season, av ? av[1] : 0)
  }
  return night ? nightOf(c) : c
}


function karOf(season: FSeason, night: boolean): Record<number, string> {
  const kar: Record<number, string> = {}
  if (season === 'kis') {
    const k1 = night ? nightOf('#cdebec') : '#cdebec', k2 = night ? nightOf('#ffffff') : '#ffffff'
    for (const [after, g, w] of KS_KAR) kar[after] = (kar[after] ?? '') + `<path fill="${k1}" fill-rule="evenodd" d="${g}"/><path fill="${k2}" fill-rule="evenodd" d="${w}"/>`
  }
  return kar
}
function buildScene(season: FSeason, night: boolean, from = 0, to = KS.length - 1): string {
  const kar = karOf(season, night)
  let s = ''
  KS.forEach(([ci, d, clip], i) => {
    if (i < from || i > to) return
    const c = colorOf(i, KS_PAL[ci], season, night)
    if (c) {
      let el = d ? `<path fill="${c}" d="${d}"/>` : `<rect x="-80" y="-80" width="700" height="700" fill="${c}"/>`
      if (clip) for (const id of clip.split(',').reverse()) el = `<g clip-path="url(#${id})">${el}</g>`
      s += el
    }
    if (kar[i]) s += kar[i]                                     // kar, taçtan hemen sonra
  })
  return s
}

// Ekran oranına göre görünen kısım + Luna'nın koltuğunun ekrandaki yeri.
// Yatay ekranda tam genişlik, alt kenara yaslı (kütük hep görünür); dikeyde ağaçlar ortada.
export interface CardView { vb: string; lx: number; ly: number; s: number }
export function useCardView(): CardView {
  const get = () => (typeof window === 'undefined' ? [1280, 800] : [window.innerWidth, Math.max(1, window.innerHeight)])
  const [[W, H], setWH] = useState(get)
  useEffect(() => { const on = () => setWH(get()); addEventListener('resize', on); return () => removeEventListener('resize', on) }, [])
  const a = W / H
  let vx = 0, vy = 0, vw = 500, vh = 500
  if (a < 1) { vw = 500 * a; vx = clamp(250 - vw / 2, 0, 500 - vw) }
  else { vh = 500 / a; vy = 500 - vh }
  const s = W / vw
  return { vb: `${f1(vx)} ${f1(vy)} ${f1(vw)} ${f1(vh)}`, lx: Math.round((SEAT.x - vx) * s), ly: Math.round((SEAT.y - vy) * s), s: +s.toFixed(3) }
}

export function CardScene({ season, time, view, cls = 'ks-bg' }: { season: FSeason; time: FTime; view: CardView; cls?: string }) {
  const night = time === 'gece'
  const svg = useMemo(() => buildScene(season, night), [season, night])
  const vb = view.vb
  return (
    <div className={cls + ' cs'} aria-hidden="true">
      <style>{CS_CSS}</style>
      <svg className="cs-svg" viewBox={vb} preserveAspectRatio="xMidYMid slice">
        <defs dangerouslySetInnerHTML={{ __html: KS_CLIP }} />
        <g dangerouslySetInnerHTML={{ __html: svg }} />
      </svg>
    </div>
  )
}

const CS_CSS = `
.cs{overflow:hidden}
.cs-svg{position:absolute;inset:0;width:100%;height:100%;display:block}
`

// ═══════════════════════════════════════════════════════════════════════════
// LUNA'NIN KÜTÜĞÜ (telefon): sahnedeki devrik kütüğün aynısı, aynı mevsim/gece
// boyamasıyla (kışın üstünde kar); düz kesik sol ucu bir tutam otun arkasında kalır.
// ═══════════════════════════════════════════════════════════════════════════
function part(name: string, x: number, y: number, h: number, flip: boolean, col: (c: string) => string): string {
  const P = FP[name]; if (!P) return ''
  const sc = h / P.b[3]
  return `<g transform="translate(${f1(x)} ${f1(y)}) scale(${(flip ? -sc : sc).toFixed(3)} ${sc.toFixed(3)})">${P.p.map(([ci, d]) => `<path fill="${col(FP_PAL[ci])}" d="${d}"/>`).join('')}</g>`
}
export function LunaLog({ season, night }: { season: FSeason; night: boolean }) {
  const svg = useMemo(() => {
    const kis = season === 'kis'
    const col = (c: string) => { const c2 = leafColor(c, season, 0); return night ? nightOf(c2) : c2 }
    const tone = (c: string, w: string) => { const c2 = kis ? w : leafColor(c, season, 0); return night ? nightOf(c2) : c2 }
    // kütüğün altında küçük çimenli tümsek (serinin çayır renkleri; kışın karlı) — gökte asılı kalmasın
    let g = `<path fill="${tone('#567e40', '#cdebec')}" d="M-26 524 C -12 500, 38 488, 66 488 C 102 488, 142 498, 158 524 Z"/>`
    g += `<path fill="${tone('#82a568', '#ffffff')}" d="M-16 524 C 2 507, 50 499, 74 499 C 106 499, 138 507, 150 524 Z"/>`
    return g + buildScene(season, night, LOG[0], LOG[1]) + part('ot', -24, 474, 42, false, col)
  }, [season, night])
  return <svg className="ks-log" viewBox="-28 428 188 96" aria-hidden="true" dangerouslySetInnerHTML={{ __html: svg }} />
}
