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
import { FK } from './forestSnow'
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

// Katların sırası (geniş ekranda yanlar araya girer): gök → şeritler, pus → uzak orman, çayır →
// sahnenin orta ağaçları ve zemini → yanların ağaçları → sahnenin kenar ağaçları … → yanların ön çalıları
function buildScene(season: FSeason, night: boolean, sides?: Sides): string {
  const r = rng(557)
  const open: Record<number, string> = {}, close: Record<number, number> = {}
  for (const [k, [a, b, ox, oy]] of Object.entries(G)) {
    if (k === 'kelebek' && season === 'kis') continue
    open[a] = `<g class="${SWAY[k]}" style="transform-origin:${ox}px ${oy}px">`
    close[b] = (close[b] ?? 0) + 1
  }
  let s = sides?.sky ?? ''
  US.forEach(([ci, d, clip], i) => {
    if (sides && i === 7) s += sides.band
    if (sides && i === 13) s += sides.far
    if (sides && i === 108) s += sides.trees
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
  return s + (sides?.front ?? '')
}

// ── Geniş ekran (yuva sayfası, 18 Ara gece, Hatice): sahnenin iki yanı serinin parçalarıyla ──
// Sahnenin kendi katları yanlara uzatılır (gök, gök şeritleri, pus, çayır, yolun ucu, açık çayır)
// ve önüne serinin ağaçları, çalıları, mantar ve çiçekleri elle seçilmiş sırayla ama rastgele
// (tohumlu) yerleşir; aynalanmış kopya YOK. Sahnenin kenar ağaçları bunların önünde kalır.
const SIDE = 720                                   // sahnenin her yanında doldurulan genişlik (birim)
function fpTree(name: string, x: number, base: number, sc: number, v: number, season: FSeason, night: boolean): string {
  const P = FP[name]
  let g = ''
  for (const [ci, d] of P.p) { let c = leafColor(FP_PAL[ci], season, v); if (night) c = nightOf(c); g += `<path fill="${c}" d="${d}"/>` }
  const K = season === 'kis' ? FK[name] : undefined
  if (K) { const k1 = night ? nightOf('#cdebec') : '#cdebec', k2 = night ? nightOf('#ffffff') : '#ffffff'; g += `<path fill="${k1}" fill-rule="evenodd" d="${K[0]}"/><path fill="${k2}" fill-rule="evenodd" d="${K[1]}"/>` }
  return `<g transform="translate(${f1(x)} ${f1(base)}) scale(${sc.toFixed(3)})">${g}</g>`
}
const fpFlat = (name: string, x: number, base: number, sc: number, fill: string) =>
  `<g transform="translate(${f1(x)} ${f1(base)}) scale(${sc.toFixed(3)})" fill="${fill}">${FP[name].p.map(([, d]) => `<path d="${d}"/>`).join('')}</g>`
interface Sides { sky: string; band: string; far: string; trees: string; front: string }
function buildSides(season: FSeason, night: boolean): Sides {
  const r = rng(9157)
  const ground = (c: string) => colorOf(GROUND[0], c, season, night) ?? c
  const skyC = (c: string) => colorOf(0, c, season, night) ?? c
  const leaf = (c: string, v = 0) => { const k = leafColor(c, season, v); return night ? nightOf(k) : k }
  // gök (sahnenin gök dikdörtgeni yanlara), gök şeritleri (sahnenin 2–6. şekilleri, yalnız şerit), pus
  let s = `<rect x="${-SIDE - 50}" y="-50" width="${500 + 2 * SIDE + 100}" height="600" fill="${skyC(US_PAL[0])}"/>`
  const out: Sides = { sky: '', band: '', far: '', trees: '', front: '' }
  if (night) for (let q = 0; q < 40; q++) {
    const x = r() < 0.5 ? -SIDE + r() * SIDE : 500 + r() * SIDE
    s += `<circle cx="${f1(x)}" cy="${f1(4 + r() * 130)}" r="${f1(0.5 + r() * 0.9)}" fill="#fff8dc"${r() < 0.4 ? ` class="us-tw" style="animation-delay:-${(r() * 4).toFixed(1)}s"` : ''}/>`
  }
  out.sky = s; s = ''
  let stripes = ''
  for (let i = 2; i <= 6; i++) { const [ci, d] = US[i]; const c = colorOf(i, US_PAL[ci], season, night); if (c) stripes += `<path fill="${c}" d="${d}"/>` }
  s += `<g transform="scale(-1 1)">${stripes}</g><g transform="translate(1000 0) scale(-1 1)">${stripes}</g>`
  s += `<rect x="${-SIDE - 50}" y="144" width="${SIDE + 4}" height="212" fill="${skyC('#cdebec')}"/><rect x="546" y="144" width="${SIDE + 4}" height="212" fill="${skyC('#cdebec')}"/>`
  out.band = s; s = ''
  // uzak orman: serinin ağaçları sahnenin uzak turkuaz tonlarında (iki kat)
  const farA = skyC('#87d0cc'), farB = skyC('#6abcb1')
  const TR = ['agac-01', 'agac-02', 'agac-03', 'agac-05', 'agac-09', 'uzak-agac-01', 'uzak-agac-02']
  for (const side of [-1, 1]) {
    for (let d = 10 + r() * 30; d < SIDE; d += 38 + r() * 34) {
      const x = side < 0 ? -d : 500 + d
      s += fpFlat(TR[Math.floor(r() * TR.length)], x, 352, 0.55 + r() * 0.35, r() < 0.5 ? farA : farB)
    }
  }
  // çayır, yolun ucu (solda), açık çayırın ucu (sağda), en önde koyu zemin
  s += `<rect x="${-SIDE - 50}" y="337" width="${SIDE + 6}" height="170" fill="${ground('#456c34')}"/><rect x="544" y="341" width="${SIDE + 6}" height="166" fill="${ground('#456c34')}"/>`
  s += `<path fill="${ground('#ab6a47')}" d="M-44 364C-110 362-190 370-250 377C-190 383-110 388-44 388Z"/>`
  s += `<path fill="${ground('#b1d397')}" d="M544 372C600 374 655 392 660 401C655 411 600 428 544 430Z"/>`
  s += `<rect x="${-SIDE - 50}" y="470" width="${2 * SIDE + 600}" height="40" fill="${ground('#436230')}"/>`
  out.far = s; s = ''
  // ağaçlar: arkada orta boy (açık ton), önde iri (yandaki ağaçlar kadar)
  const MID = ['agac-01', 'agac-05', 'agac-09', 'agac-03', 'agac-02']
  const BIG = ['agac-04', 'agac-06', 'agac-07', 'agac-08', 'agac-02', 'agac-03']
  for (const side of [-1, 1]) {
    const X = (d: number) => (side < 0 ? -d : 500 + d)
    for (let d = 40 + r() * 40; d < SIDE + 60; d += 95 + r() * 60) s += fpTree(MID[Math.floor(r() * MID.length)], X(d), 350 + r() * 14, 0.8 + r() * 0.35, 1, season, night)
    let last = ''
    for (let d = 120 + r() * 50; d < SIDE + 120; d += 150 + r() * 70) {
      let n = BIG[Math.floor(r() * BIG.length)]
      if (n === last) n = BIG[(BIG.indexOf(n) + 1) % BIG.length]
      last = n
      const h = FP[n].b[3]
      s += fpTree(n, X(d), 425 + r() * 22, (430 + r() * 50) / h, r() < 0.5 ? 0 : 2, season, night)
    }
    // çayırda mantar ve çiçek öbekleri (kışın yok)
    if (season !== 'kis') {
      const SM = ['mantar-01', 'mantar-02', 'mantar-03', 'mantar-04', 'cicekler-01', 'cicekler-02', 'cicekler-05']
      for (let d = 60 + r() * 60; d < SIDE; d += 120 + r() * 90) s += fpTree(SM[Math.floor(r() * SM.length)], X(d), 392 + r() * 30, 0.32 + r() * 0.2, 0, season, night)
    }
    // en önde koyu çalı siluetleri (sahnenin ön çalıları gibi)
    const FG = ['cali-04', 'cali-02', 'egrelti', 'cali-01', 'ot']
    const fg = leaf('#052413')
    for (let d = -10 + r() * 30; d < SIDE + 60; d += 70 + r() * 55) out.front += fpFlat(FG[Math.floor(r() * FG.length)], X(d), 486 + r() * 22, 0.7 + r() * 0.55, fg)
  }
  out.trees = s
  return out
}

// Ekran oranına göre görünen kısım: dikeyde yol ve fener ortada; yatayda gök biraz kırpılır.
// wide (yuva sayfası, 18 Ara gece): yatay ekranda sahnenin TAMAMI yükseklikçe sığar (kırpılmaz);
// iki yandaki boşluk serinin parçalarıyla doldurulur (buildSides).
function useView(wide: boolean): [string, boolean] {
  const get = () => (typeof window === 'undefined' ? 1 : window.innerWidth / Math.max(1, window.innerHeight))
  const [a, setA] = useState(get)
  useEffect(() => { const on = () => setA(get()); addEventListener('resize', on); return () => removeEventListener('resize', on) }, [])
  if (wide && a >= 1) { const vw = 500 * a; return [`${f1(250 - vw / 2)} 0 ${f1(vw)} 500`, true] }
  if (a < 1) { const vw = 500 * a, vx = clamp(285 - vw / 2, 0, 500 - vw); return [`${f1(vx)} 0 ${f1(vw)} 500`, false] }
  const vh = 500 / a, vy = clamp(285 - vh * 0.55, 0, 500 - vh)
  return [`0 ${f1(vy)} 500 ${f1(vh)}`, false]
}

export function UnitScene({ season, time, weather = '', cls = 'kf-bg', wide = false }: { season: FSeason; time: FTime; weather?: string; cls?: string; wide?: boolean }) {
  const night = time === 'gece'
  const [vb, sidesOn] = useView(wide)                  // yanlar yalnız yatay ekranda çizilir
  const svg = useMemo(() => buildScene(season, night, sidesOn ? buildSides(season, night) : undefined), [season, night, sidesOn])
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
