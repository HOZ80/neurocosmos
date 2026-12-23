// ═══════════════════════════════════════════════════════════════════════════
// Çocuk paneli: LUNA'NIN AĞAÇ EVİ, DIŞTAN (18 Aralık gece) — çizim sohbetinin agac-ev-dis.svg
// parçası (6. metin), oranları hiç değiştirilmeden. Yuva sayfası bununla açılır; kapıya (evin
// herhangi bir yerine) dokununca kapı açılır, içeri girilir (oda: NestRoom). Veri:
// treeHouseData.ts (uretim/yuva/dis_ts.py).
// - Mevsim ve gece haritayla aynı kurallarla: taç, kulecik çatısı, sarmaşıklar ve otlar mevsime
//   göre boyanır; kışın taçta ve çatıda kar, köklerdeki mantarlar yok. Gece her şey haritanın gece
//   çarpanıyla kararır; pencere camları ve iki fenerin camı sarı yanar, fenerlerin çevresinde ışık.
// - Hareket: taç dibinden çok hafif, sarmaşıklar asıldıkları düğümden, iki fener askısından
//   sallanır (her biri kendi temposunda). Hareketi azalt ayarında hepsi durur.
// Designed by Freepik (freepik.com) serisinin tarzında.
// ═══════════════════════════════════════════════════════════════════════════
import { useMemo } from 'react'
import type { FSeason } from './sceneKit'
import { leafColor, nightOf } from './ForestMap'
import { TH, TH_PAL, TH_G, TH_KAR, TH_PIV } from './treeHouseData'

const h2r = (h: string) => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16))
const isGreen = (h: string) => { const [r, g, b] = h2r(h); return g > r + 6 && g >= b - 4 && !(b > g + 10) && Math.max(r, g, b) - Math.min(r, g, b) > 14 }

// sallanan / açılan birimler: grup → [birim, sınıf, dönme noktasının grubu]
const UNIT: Record<string, [string, string, string]> = {
  tac: ['tac', 'th-t', 'tac'],
  'sarmasik-1': ['s1', 'th-v', 'sarmasik-1'], 'sarmasik-2': ['s2', 'th-v', 'sarmasik-2'],
  'sarmasik-3': ['s3', 'th-v3', 'sarmasik-3'], 'sarmasik-4': ['s4', 'th-v', 'sarmasik-4'],
  fener: ['f1', 'th-f', 'fener'], 'fener-cam': ['f1', 'th-f', 'fener'],
  'fener-2': ['f2', 'th-f', 'fener-2'], 'fener-cam-2': ['f2', 'th-f', 'fener-2'],
  kapi: ['kapi', 'th-kapi', 'kapi'],
}
const DUR: Record<string, number> = { tac: 7, s1: 4.6, s2: 5.3, s3: 6.1, s4: 4.9, f1: 3.6, f2: 4.2, kapi: 1 }
// fenerlerin camının ortası (gece ışığı için)
const glassAt = (name: string): [number, number] => {
  const n = TH.filter(([g]) => TH_G[g] === name).flatMap(([, , d]) => (d.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number))
  const xs = n.filter((_, i) => i % 2 === 0), ys = n.filter((_, i) => i % 2 === 1)
  return [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2]
}
const GLASS: Record<string, [number, number]> = { f1: glassAt('fener-cam'), f2: glassAt('fener-cam-2') }

function colorOf(g: string, base: string, season: FSeason, night: boolean): string | null {
  if (g === 'pencere' || g === 'fener-cam' || g === 'fener-cam-2') return night ? '#fec031' : base
  let c = base
  if (g === 'mantarlar') {
    if (!isGreen(c)) { if (season === 'kis') return null }          // kışın mantar yok
    else c = season === 'kis' ? '#e6f5f5' : leafColor(c, season, 2)
  } else if (g === 'tac' || g === 'cati') c = leafColor(c, season, 0)
  else if (g.startsWith('sarmasik')) c = leafColor(c, season, 2)
  return night ? nightOf(c) : c
}

// Evin çizimi (yerel ölçü: 616 × 903, taban y 903, orta x 308) — yuva sayfası ve orman haritası kullanır
export const TH_W = 616, TH_H = 903, TH_VB = '-40 -20 696 923'
export function treeHouseSvg(season: FSeason, night: boolean): string {
  const kar: Record<number, string> = {}
  if (season === 'kis') {
    const k1 = night ? nightOf('#cdebec') : '#cdebec', k2 = night ? nightOf('#ffffff') : '#ffffff'
    for (const [after, gp, wp] of TH_KAR) kar[after] = `<path fill="${k1}" fill-rule="evenodd" d="${gp}"/><path fill="${k2}" fill-rule="evenodd" d="${wp}"/>`
  }
  let s = '', cur: string | null = null, k = 0
  TH.forEach(([g, ci, d], i) => {
    const name = TH_G[g], u = UNIT[name]
    const key = u ? u[0] : null
    if (key !== cur) {
      if (cur) s += '</g>'
      if (u) {
        const [ox, oy] = TH_PIV[u[2]] ?? [0, 0], dur = DUR[u[0]]
        s += `<g class="${u[1]}" style="transform-origin:${ox}px ${oy}px;animation-duration:${dur}s;animation-delay:${(-(k++ * 1.37) % dur).toFixed(2)}s">`
        const gl = GLASS[u[0]]
        if (night && gl) s += `<circle cx="${gl[0].toFixed(1)}" cy="${gl[1].toFixed(1)}" r="46" fill="#fec031" opacity=".12"/><circle cx="${gl[0].toFixed(1)}" cy="${gl[1].toFixed(1)}" r="24" fill="#fec031" opacity=".18"/>`
      }
      cur = key
    }
    const c = colorOf(name, TH_PAL[ci], season, night)
    if (c) s += `<path fill="${c}" d="${d}"/>`
    if (kar[i]) s += kar[i]
  })
  return s + (cur ? '</g>' : '')
}

export function TreeHouseOutside({ season, night, opening = false, cls = 'th' }: { season: FSeason; night: boolean; opening?: boolean; cls?: string }) {
  const svg = useMemo(() => treeHouseSvg(season, night), [season, night])
  return (
    <svg className={cls + (opening ? ' th-open' : '')} viewBox={TH_VB} preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <style>{TH_CSS}</style>
      <g dangerouslySetInnerHTML={{ __html: svg }} />
    </svg>
  )
}

export const TH_CSS = `
.th{overflow:visible}
.th-t,.th-v,.th-v3,.th-f{transform-box:view-box;animation:thTac 7s ease-in-out infinite alternate}
.th-v{animation-name:thVine}.th-v3{animation-name:thVine3}.th-f{animation-name:thLamp}
@keyframes thTac{from{transform:rotate(-1.6deg)}to{transform:rotate(1.6deg)}}
@keyframes thVine{from{transform:rotate(-4deg)}to{transform:rotate(4deg)}}
@keyframes thVine3{from{transform:rotate(-2deg)}to{transform:rotate(2deg)}}
@keyframes thLamp{from{transform:rotate(-8deg)}to{transform:rotate(8deg)}}
/* içeri girerken kapı menteşesinden açılır */
.th-kapi{transform-box:view-box;transition:transform .35s ease-in}
.th-open .th-kapi{transform:scaleX(.15)}
@media (prefers-reduced-motion:reduce){.th-t,.th-v,.th-v3,.th-f{animation:none}.th-kapi{transition:none}}
`
