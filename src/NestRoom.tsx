// ═══════════════════════════════════════════════════════════════════════════
// Çocuk paneli: YUVA ODASI (18 Aralık) — çizim sohbetinin yuva-oda.svg parçası
// (ağaç gövdesinin kesiti: kovuk oda, yuvarlak pencere, asma kat, raflar, kilim,
// mantar şapkalı asılı fener). Veri: nestRoomData.ts (uretim/yuva/yuva_ts.py → oda_ic.py).
// - 18 Ara gece (Hatice'nin örnek görseli): yalnız odanın kesiti ve içi çizilir. Oda, ağaç evin
//   dış çiziminin (TreeHouseOutside) ÜSTÜNDE, tacın altından balkona kadar durur; dış gövde, taç,
//   sarmaşıklar ve kökler dış çizimden gelir.
// - Gece içerisi fenerle aydınlık kaldığı için az ve sıcak kararır; pencere camı haritanın gece
//   çarpanıyla; fenerin camı sarı yanar, çevresinde hafif ışık.
// - Hareket: fener askısından yavaşça sallanır (±8°). Hareketi azalt ayarında durur.
// - Eşyalar ve maskot bu çizimin üstüne KidsTopics'teki yuva sayfası koyar (NEST_ROOM_SLOTS).
// Designed by Freepik (freepik.com) serisinin tarzında.
// ═══════════════════════════════════════════════════════════════════════════
import { useMemo } from 'react'
import type { FSeason } from './sceneKit'
import { leafColor, nightOf } from './ForestMap'
import { NR, NR_PAL, NR_G } from './nestRoomData'

const h2r = (h: string) => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16))
// içerisi fenerle aydınlık: dışarıdan az ve sıcak kararır (sarımsı loşluk)
const IN_NIGHT = [0.8, 0.7, 0.6]
const inNight = (c: string) => '#' + h2r(c).map((v, i) => Math.round(v * IN_NIGHT[i]).toString(16).padStart(2, '0')).join('')

function colorOf(g: string, base: string, season: FSeason, night: boolean): string {
  if (g === 'fener-cam') return night ? '#fec031' : base
  if (g === 'cam') { const c = leafColor(base, season, 0); return night ? nightOf(c) : c }   // pencere camı: dışarısı
  return night ? inNight(base) : base
}

function buildRoom(season: FSeason, night: boolean): string {
  let s = '', inLamp = false
  NR.forEach(([g, ci, d]) => {
    const name = NR_G[g]
    if ((name === 'fener' || name === 'fener-cam') && !inLamp) {
      inLamp = true
      // gece: fenerin çevresinde hafif ışık (fenerle birlikte sallanır)
      s += '<g class="nr-fener">' + (night ? '<circle cx="735" cy="222" r="150" fill="#fec031" opacity=".10"/><circle cx="735" cy="222" r="78" fill="#fec031" opacity=".16"/>' : '')
    }
    s += `<path fill="${colorOf(name, NR_PAL[ci], season, night)}" d="${d}"/>`
  })
  return s + (inLamp ? '</g>' : '')
}

// Görünen kısım: odanın kesiti (açık renkli kenarıyla birlikte), çizim birimiyle.
export interface RoomView { x: number; y: number; w: number; h: number }
export const ROOM_VIEW: RoomView = { x: 218, y: 87, w: 1064, h: 837 }
// Çizimin % konumunu (1500 birimlik genişliğe göre) görünen kısma çevirir
export const roomX = (pct: number, v: RoomView) => ((pct * 15 - v.x) / v.w) * 100
export const roomW = (pct: number, v: RoomView) => (pct * 15 / v.w) * 100
// Çizimin % yüksekliğini (1000 birime göre) görünen kısma çevirir
export const roomY = (pct: number, v: RoomView) => ((pct * 10 - v.y) / v.h) * 100

export function NestRoom({ season, night, view = ROOM_VIEW, cls = 'nr' }: { season: FSeason; night: boolean; view?: RoomView; cls?: string }) {
  const svg = useMemo(() => buildRoom(season, night), [season, night])
  return (
    <svg className={cls} viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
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
@media (prefers-reduced-motion:reduce){.nr-fener{animation:none}}
`
