// ═══════════════════════════════════════════════════════════════════════════
// Çocuk paneli: YUVA ODASI (18 Aralık) — çizim sohbetinin yuva-oda.svg parçası
// (ağaç gövdesinin kesiti: kovuk oda, yuvarlak pencere, asma kat, raflar, kilim,
// mantar şapkalı asılı fener). Veri: nestRoomData.ts (uretim/yuva/yuva_ts.py).
// - Odanın dışındaki orman çizimden atıldı (18 Ara): gövde sayfanın kendi sahnesinin
//   (kart ekranlarının sahnesi) üstünde durur, pencerelerden o görünür. Üstteki taç
//   gövdenin üstünde rastgele kümeler (yuva_ts.py), birkaç sarmaşık.
// - Mevsim (tarihe göre) ve gece haritayla aynı kurallarla: taç, sarmaşık ve kökteki
//   otlar mevsime göre boyanır; kışın taçta lapa lapa kar, köklerdeki mantarlar yok.
//   Gece dışarısı prototipin gece çarpanıyla + lacivert gök; içerisi fenerle aydınlık
//   kaldığı için daha az kararır; fenerin camı sarı yanar, çevresinde hafif ışık.
// - Hareket: fener askısından yavaşça sallanır (±8°); taç kümeleri dibinden çok hafif salınır
//   (haritadaki ağaçlar gibi, her küme kendi temposunda); sarmaşıklar bir kümeden sarkar, kümeyle
//   birlikte ve asıldıkları noktadan kendileri de salınır (18 Ara, Hatice). Kart ekranlarındaki
//   "durgun" kuralı yuvaya uygulanmaz. Hareketi azalt ayarında hepsi durur.
// - Eşyalar ve maskot bu çizimin üstüne KidsTopics'teki yuva sayfası koyar (NEST_ROOM_SLOTS).
// Designed by Freepik (freepik.com) serisinin tarzında.
// ═══════════════════════════════════════════════════════════════════════════
import { useEffect, useMemo, useState } from 'react'
import type { FSeason } from './sceneKit'
import { leafColor, nightOf } from './ForestMap'
import { NR, NR_PAL, NR_G, NR_KAR, NR_SW } from './nestRoomData'

const h2r = (h: string) => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16))
const lum = (h: string) => { const [r, g, b] = h2r(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const isGreen = (h: string) => { const [r, g, b] = h2r(h); return g > r + 6 && g >= b - 4 && !(b > g + 10) && Math.max(r, g, b) - Math.min(r, g, b) > 14 }

// Gök: mevsimin serideki karşılığı (harita ve kart ekranlarıyla aynı)
const SKY: Record<FSeason, string> = { yaz: '#aadee3', ilkbahar: '#d5e5be', sonbahar: '#ffdea1', kis: '#b6e2e6' }
// Uzaktaki zeytin ağaçlar: sonbaharda bal-kahve, kışın karlı turkuaz (haritanın uzak tepeleri gibi)
const FAR: Record<string, Partial<Record<FSeason, string>>> = {
  '#bdce96': { sonbahar: '#eec17f', kis: '#dff3f3' },
  '#a7b480': { sonbahar: '#d2a56c', kis: '#c6e8ea' },
  '#7b8052': { sonbahar: '#b78b57', kis: '#87d0cc' },
}
const OUTSIDE = new Set(['kabuk', 'tac', 'sarmasik', 'mantarlar', 'cam'])                  // gövdenin dışı: gece haritayla aynı kararır
// sonbaharda dış bitkiler farklı tonlarda kalsın: 0 turuncu, 1 zeytin, 2 yeşil
const AUTUMN_V: Record<string, number> = { tac: 0, 'manzara-yakin': 1, sarmasik: 2, mantarlar: 2 }
// içerisi fenerle aydınlık: dışarıdan az ve sıcak kararır (sarımsı loşluk)
const IN_NIGHT = [0.8, 0.7, 0.6]
const inNight = (c: string) => '#' + h2r(c).map((v, i) => Math.round(v * IN_NIGHT[i]).toString(16).padStart(2, '0')).join('')

function colorOf(g: string, base: string, season: FSeason, night: boolean): string | null {
  let c = base
  if (g === 'manzara-gok') return night ? '#0f1b40' : SKY[season]
  if (g === 'fener-cam') return night ? '#fec031' : base
  if (g === 'manzara-uzak') c = FAR[base]?.[season] ?? base
  else if (g === 'manzara-tepe') {
    if (season === 'kis') c = lum(c) < 70 ? '#cdebec' : lum(c) < 130 ? '#e6f5f5' : '#ffffff'
    else if (season !== 'sonbahar') c = leafColor(c, season, 0)
  } else if (g === 'mantarlar') {
    if (!isGreen(c)) { if (season === 'kis') return null }          // kışın mantar yok
    else c = season === 'kis' ? '#e6f5f5' : leafColor(c, season, 2)
  } else if (OUTSIDE.has(g)) c = leafColor(c, season, AUTUMN_V[g] ?? 0)
  if (!night) return c
  return OUTSIDE.has(g) ? nightOf(c) : inNight(c)
}

function buildRoom(season: FSeason, night: boolean): string {
  const kar: Record<number, string> = {}
  if (season === 'kis') {
    const k1 = night ? nightOf('#cdebec') : '#cdebec', k2 = night ? nightOf('#ffffff') : '#ffffff'
    for (const [after, gp, wp] of NR_KAR) kar[after] = `<path fill="${k1}" fill-rule="evenodd" d="${gp}"/><path fill="${k2}" fill-rule="evenodd" d="${wp}"/>`
  }
  const isLamp = (g: number) => NR_G[g] === 'fener' || NR_G[g] === 'fener-cam'
  // sallanan birimler: şekil sırasına göre aç/kapa (sarmaşık, asıldığı kümenin grubunun içinde)
  const open: Record<number, string> = {}, close: Record<number, number> = {}
  ;[...NR_SW].map((u, k) => [u, k] as const).sort((a, b) => a[0][0] - b[0][0] || b[0][1] - a[0][1]).forEach(([[a, b, ox, oy, t], k]) => {
    const dur = t ? 4.2 + (k % 4) * 0.45 : 5.4 + (k % 5) * 0.5
    open[a] = (open[a] ?? '') + `<g class="${t ? 'nr-v' : 'nr-t'}" style="transform-origin:${ox}px ${oy}px;animation-duration:${dur.toFixed(2)}s;animation-delay:${(-(k * 1.37) % dur).toFixed(2)}s">`
    close[b] = (close[b] ?? 0) + 1
  })
  let s = '', inLamp = false
  NR.forEach(([g, ci, d], i) => {
    if (close[i]) s += '</g>'.repeat(close[i])
    if (open[i]) s += open[i]
    if (isLamp(g) && !inLamp) {
      inLamp = true
      // gece: fenerin çevresinde hafif ışık (fenerle birlikte sallanır)
      s += '<g class="nr-fener">' + (night ? '<circle cx="735" cy="222" r="150" fill="#fec031" opacity=".10"/><circle cx="735" cy="222" r="78" fill="#fec031" opacity=".16"/>' : '')
    }
    const c = colorOf(NR_G[g], NR_PAL[ci], season, night)
    if (c) s += `<path fill="${c}" d="${d}"/>`
    if (kar[i]) s += kar[i]
  })
  return s + '</g>'.repeat(close[NR.length] ?? 0) + (inLamp ? '</g>' : '')
}

// Görünen kısım: dik telefonda yanlardaki dış manzara kırpılır (oda büyür), başka her yerde tamamı.
export interface RoomView { x: number; w: number }
export function useRoomView(): RoomView {
  const get = () => (typeof window !== 'undefined' && window.innerWidth < 640 && window.innerHeight > window.innerWidth ? { x: 230, w: 1040 } : { x: 0, w: 1500 })
  const [v, setV] = useState<RoomView>(get)
  useEffect(() => { const on = () => setV(get()); addEventListener('resize', on); return () => removeEventListener('resize', on) }, [])
  return v
}
// Çizimin % konumunu (1500 birimlik genişliğe göre) görünen kısma çevirir
export const roomX = (pct: number, v: RoomView) => ((pct * 15 - v.x) / v.w) * 100
export const roomW = (pct: number, v: RoomView) => (pct * 15 / v.w) * 100

export function NestRoom({ season, night, view, cls = 'nr' }: { season: FSeason; night: boolean; view: RoomView; cls?: string }) {
  const svg = useMemo(() => buildRoom(season, night), [season, night])
  return (
    <svg className={cls} viewBox={`${view.x} 0 ${view.w} 1000`} preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <style>{NR_CSS}</style>
      <g dangerouslySetInnerHTML={{ __html: svg }} />
    </svg>
  )
}

// Eşya yerleri (çizimin açıklamasındaki 13 nokta): [% x (orta), % y (eşyanın oturduğu çizgi), % genişlik, öndeyse 1]
// 12 ve 13 kilimin ve maskotun önünde kalır.
export const NEST_ROOM_SLOTS: [number, number, number, number?][] = [
  [42.7, 46.2, 5.8], [49.0, 46.2, 5.8], [55.3, 46.2, 5.8],   // orta raf: sol, orta, sağ
  [74.5, 34.5, 6.5],                                          // sağ üst raf
  [75.0, 61.8, 5.5],                                          // sağ alt raf (asma katın altı)
  [29.7, 52.8, 6.5],                                          // pencere pervazı
  [70.7, 48.6, 6], [77.3, 48.6, 6],                           // asma kat: sol, sağ
  [26.3, 80.0, 7.5], [71.7, 80.6, 7.5], [76.7, 75.2, 6.5],    // zemin: kilimin solu, sağı, sağ arka
  [40.0, 86.8, 8, 1], [58.0, 86.8, 8, 1],                     // zemin: kilimin önü (öndeki katman)
]
// Maskotun oturduğu yer: kilimin ortası (x 735 y 792). y = maskotun AYAK çizgisi; ad etiketi
// bunun altına taşar (KidsTopics, .kn-room.orman .kn-cname)
export const NEST_ROOM_SEAT = { x: 49, y: 79.2 }

const NR_CSS = `
.nr{overflow:visible}
.nr-fener{transform-box:view-box;transform-origin:735px 124px;animation:nrLamp 5.6s ease-in-out infinite alternate}
@keyframes nrLamp{from{transform:rotate(-8deg)}to{transform:rotate(8deg)}}
/* taç kümeleri dibinden, sarmaşıklar asıldıkları noktadan (süre ve gecikme her birimde ayrı) */
.nr-t,.nr-v{transform-box:view-box;animation:nrSway 6s ease-in-out infinite alternate}
.nr-v{animation-name:nrVine}
@keyframes nrSway{from{transform:rotate(-1.1deg)}to{transform:rotate(1.1deg)}}
@keyframes nrVine{from{transform:rotate(-2.6deg)}to{transform:rotate(2.6deg)}}
@media (prefers-reduced-motion:reduce){.nr-fener,.nr-t,.nr-v{animation:none}}
`
