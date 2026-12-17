// ═══════════════════════════════════════════════════════════════════════════
// Çocuk paneli: ÜNİTE SAYFASI ARKA PLANI — mantarlı Freepik serisinin 6998557
// sahnesi (fenerli, yollu orman) olduğu gibi; haritayla aynı tema.
// - Mevsim (tarihe göre) ve gece = haritadaki renk kurallarıyla yeniden boyama:
//   yapraklar mevsime göre, gök ve uzak orman ilkbaharda 6998555, sonbaharda
//   6998552 renklerine döner; kışın zemin karlı, çiçekler yok; gece prototipteki
//   çarpan + lacivert gök, fenerin camı yanar.
// - Hareket (prototipteki gibi): ağaçlar yavaşça sallanır, asılı fener hafifçe
//   salınır, kelebekler kanat çırpar, gökte kuş sürüsü süzülür, mevsim
//   parçacıkları düşer; gece yıldız ve ateşböceği. Yağmur/kar tablodan (WeatherLayer).
// - Ekran oranına göre sahnenin en anlamlı kısmı görünür (telefonda yol + fener).
// Designed by Freepik (freepik.com)
// ═══════════════════════════════════════════════════════════════════════════
import { useEffect, useMemo, useState } from 'react'
import { rng, f1 } from './sceneKit'
import type { FSeason, FTime } from './sceneKit'
import { leafColor, nightOf, Drift } from './ForestMap'
import { FP, FP_PAL } from './forestParts'
import { US, US_PAL, US_CLIP, US_G } from './unitSceneData'

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))
const h2r = (h: string) => [1, 3, 5].map(i => parseInt(h.substr(i, 2), 16))
const lum = (h: string) => { const [r, g, b] = h2r(h); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const warm = (h: string) => { const [r, g, b] = h2r(h); return r > 150 && r > g + 30 && r > b + 60 }

// Gök ve uzak orman (sahnenin turkuaz ailesi) → mevsimin serideki karşılığı
const SKY: Record<string, Record<FSeason, string>> = {
  '#b6e2e6': { yaz: '#b6e2e6', ilkbahar: '#d5e5be', sonbahar: '#ffdea1', kis: '#c6e8ea' },
  '#c6e8ea': { yaz: '#c6e8ea', ilkbahar: '#dfeccd', sonbahar: '#ffe5b4', kis: '#dff3f3' },
  '#cdebec': { yaz: '#cdebec', ilkbahar: '#e9f2dc', sonbahar: '#fff0d2', kis: '#e6f5f5' },
  '#87d0cc': { yaz: '#87d0cc', ilkbahar: '#bdce96', sonbahar: '#eec17f', kis: '#c6e8ea' },
  '#6abcb1': { yaz: '#6abcb1', ilkbahar: '#a7b480', sonbahar: '#d2a56c', kis: '#87d0cc' },
}
const NIGHT_SKY: Record<string, string> = { '#b6e2e6': '#1d2a5a', '#c6e8ea': '#23336a', '#cdebec': '#23336a' }
const inR = (i: number, a: number, b: number) => i >= a && i <= b
const G = US_G
const GROUND: [number, number] = [91, 107]            // çayır ve yol
const FLOWERS: [number, number][] = [[138, 150], [185, 221]]   // kışın sıcak renkli çiçekler gizlenir
// sonbaharda ağaçlar farklı tonlarda kalsın (haritadaki gibi): 0 turuncu, 1 zeytin, 2 yeşil
const AUTUMN_V: [string, number][] = [['agacSag', 0], ['agacSol', 2], ['agacOrta', 1], ['agacSol2', 0]]

function colorOf(i: number, base: string, season: FSeason, night: boolean): string | null {
  let c = base
  const sky = SKY[base]
  if (sky) {
    if (night && NIGHT_SKY[base]) return NIGHT_SKY[base]
    c = sky[season]
  } else if (inR(i, GROUND[0], GROUND[1])) {
    if (season === 'kis' && c !== '#ab6a47') c = lum(c) < 70 ? '#cdebec' : lum(c) < 130 ? '#e6f5f5' : '#ffffff'
    else if (season !== 'sonbahar') c = leafColor(c, season, 0)
  } else {
    if (season === 'kis' && warm(c) && FLOWERS.some(([a, b]) => inR(i, a, b))) return null
    const av = AUTUMN_V.find(([k]) => inR(i, G[k][0], G[k][1]))
    c = leafColor(c, season, av ? av[1] : 0)
  }
  if (!night) return c
  if (inR(i, G.fener[0], G.fener[1]) && warm(c)) return c      // fenerin camı gece yanar
  return nightOf(c)
}

const SWAY: Record<string, string> = { agacSag: 'us-sw us-s1', agacSol: 'us-sw us-s2', agacOrta: 'us-sw us-s3', agacSol2: 'us-sw us-s4', fener: 'us-lamp', kelebek: 'us-bf' }

function buildScene(season: FSeason, night: boolean): string {
  const r = rng(557)
  const open: Record<number, string> = {}, close: Record<number, number> = {}
  for (const [k, [a, b, ox, oy]] of Object.entries(G)) {
    if (k === 'kelebek' && season === 'kis') continue
    open[a] = `<g class="${SWAY[k]}" style="transform-origin:${ox}px ${oy}px">`
    close[b] = (close[b] ?? 0) + 1
  }
  let s = ''
  US.forEach(([ci, d, clip], i) => {
    if (open[i]) s += open[i]
    const c = colorOf(i, US_PAL[ci], season, night)
    if (c) {
      let el = d ? `<path fill="${c}" d="${d}"/>` : `<rect x="-50" y="-50" width="600" height="600" fill="${c}"/>`
      if (clip) for (const id of clip.split(',').reverse()) el = `<g clip-path="url(#${id})">${el}</g>`
      s += el
      // gece: gök çizildikten hemen sonra yıldızlar (ağaçların arkasında kalır)
      if (i === 0 && night) {
        for (let q = 0; q < 46; q++) s += `<circle cx="${f1(r() * 500)}" cy="${f1(4 + r() * 120)}" r="${f1(0.5 + r() * 0.9)}" fill="#fff8dc"${r() < 0.4 ? ` class="us-tw" style="animation-delay:-${(r() * 4).toFixed(1)}s"` : ''}/>`
      }
      // bulutlardan sonra: süzülen kuş sürüsü (serinin kuşu)
      if (i === 12) {
        const kb = FP['kus']
        let birds = ''
        for (const [dx, dy, sc] of [[0, 0, 0.16], [17, -7, 0.13], [33, 3, 0.11]] as [number, number, number][]) {
          birds += `<g transform="translate(${dx} ${dy}) scale(${sc})"><g class="us-flap">${kb.p.map(([cc, dd]) => `<path fill="${night ? nightOf(FP_PAL[cc]) : FP_PAL[cc]}" d="${dd}"/>`).join('')}</g></g>`
        }
        s += `<g transform="translate(250 70)"><g class="us-glide">${birds}</g></g>`
      }
    }
    for (let q = 0; q < (close[i] ?? 0); q++) s += '</g>'
  })
  if (night) {
    const lx = G.fener[2], ly = G.fener[3]
    s += `<circle cx="${lx}" cy="${f1(ly + 66)}" r="46" fill="url(#usGlow)" class="us-flk"/>`
    if (season !== 'kis') {
      for (let q = 0; q < 18; q++) {
        s += `<g transform="translate(${f1(30 + r() * 440)} ${f1(250 + r() * 210)})"><g class="us-ff" style="animation-duration:${(5 + r() * 4).toFixed(1)}s;animation-delay:-${(r() * 9).toFixed(1)}s"><circle r="4.5" fill="#fff59a" opacity=".25"/><circle r="1.6" fill="#fffbd0"/></g></g>`
      }
    }
  }
  return s
}

// Ekran oranına göre görünen kısım: dikeyde yol ve fener ortada; yatayda gök biraz kırpılır
function useView(): string {
  const get = () => (typeof window === 'undefined' ? 1 : window.innerWidth / Math.max(1, window.innerHeight))
  const [a, setA] = useState(get)
  useEffect(() => { const on = () => setA(get()); addEventListener('resize', on); return () => removeEventListener('resize', on) }, [])
  if (a < 1) { const vw = 500 * a, vx = clamp(285 - vw / 2, 0, 500 - vw); return `${f1(vx)} 0 ${f1(vw)} 500` }
  const vh = 500 / a, vy = clamp(285 - vh * 0.55, 0, 500 - vh)
  return `0 ${f1(vy)} 500 ${f1(vh)}`
}

export function UnitScene({ season, time, weather = '', cls = 'kf-bg' }: { season: FSeason; time: FTime; weather?: string; cls?: string }) {
  const night = time === 'gece'
  const svg = useMemo(() => buildScene(season, night), [season, night])
  const vb = useView()
  return (
    <div className={cls + ' us'} aria-hidden="true">
      <style>{US_CSS}</style>
      <svg className="us-svg" viewBox={vb} preserveAspectRatio="xMidYMid slice">
        <defs>
          <radialGradient id="usGlow"><stop offset="0" stopColor="#fec031" stopOpacity=".55" /><stop offset=".5" stopColor="#fec031" stopOpacity=".16" /><stop offset="1" stopColor="#fec031" stopOpacity="0" /></radialGradient>
        </defs>
        <defs dangerouslySetInnerHTML={{ __html: US_CLIP }} />
        <g dangerouslySetInnerHTML={{ __html: svg }} />
      </svg>
      <Drift season={season} weather={weather} />
    </div>
  )
}

const US_CSS = `
.us{overflow:hidden}
.us-svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.us .fm-drift{position:fixed;inset:0;width:100%;height:100%;pointer-events:none}
@keyframes usSway{from{transform:rotate(-.7deg)}to{transform:rotate(.7deg)}}
.us-sw{animation:usSway 5s ease-in-out infinite alternate}
.us-s1{animation-duration:7s;animation-delay:-2s}
.us-s2{animation-duration:6.4s;animation-delay:-4s}
.us-s3{animation-delay:-1.3s}
.us-s4{animation-duration:5.6s;animation-delay:-3s}
@keyframes usLamp{from{transform:rotate(-2.2deg)}to{transform:rotate(2.2deg)}}
.us-lamp{animation:usLamp 3.2s ease-in-out infinite alternate}
@keyframes usBf{0%,100%{transform:translate(0,0)}50%{transform:translate(3px,-5px)}}
.us-bf{animation:usBf 2.6s ease-in-out infinite}
@keyframes usGlide{from{transform:translate(-330px,18px)}to{transform:translate(330px,-26px)}}
.us-glide{animation:usGlide 26s linear infinite}
@keyframes usFlap{0%,100%{transform:scaleY(1)}50%{transform:scaleY(.55)}}
.us-flap{animation:usFlap .5s ease-in-out infinite}
@keyframes usTw{from{opacity:.25}to{opacity:1}}
.us-tw{animation:usTw 3.4s ease-in-out infinite alternate}
@keyframes usFlk{from{opacity:.85}to{opacity:1}}
.us-flk{animation:usFlk .9s ease-in-out infinite alternate}
@keyframes usFF{0%,100%{transform:translate(0,0);opacity:.1}25%{transform:translate(6px,-8px);opacity:1}50%{transform:translate(-5px,-14px);opacity:.3}75%{transform:translate(-9px,-3px);opacity:1}}
.us-ff{animation:usFF 7s ease-in-out infinite}
@media (prefers-reduced-motion: reduce){.us *{animation:none!important}}
`
