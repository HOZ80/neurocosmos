// ═══════════════════════════════════════════════════════════════════════════
// Çocuk paneli: GÖKYÜZÜ ve HARİTA CANLILIĞI (P47, 3 Aralık)
// - Gündüz/gece: İstanbul gün doğumu/batımı (NOAA formülü, internetsiz), 3 sn
//   yumuşak geçiş. Harita, ünite sayfası ve durak ekranları birlikte değişir.
// - Mevsim: maskot sayfasındaki "mevsim" sütunu (boşsa tarihe göre). Yalnızca
//   orman resmi değişir; okyanusta yalnızca suyun ışığı.
// - Hava: maskot sayfasındaki "hava" sütunu (boş / yağmur / kar).
// - Ay: gece sağ üstte, o geceki gerçek evresiyle (Meeus); dokununca kart.
// - Haritadaki hareketler (yalnızca orman, yalnızca harita ekranında): baca
//   dumanı, tropik kuşlar, uzak kuşlar, kelebek, papağan kanatları, kurbağa,
//   tavşan, polen, bulutlar, gece ateş böcekleri (güneş efekti 3 Aralık'ta çıkarıldı).
// Hareket azaltma ayarı açıksa hareketler ve hava efekti çalışmaz.
// Resim adları: public/kids/orman-<mevsim>-<gunduz|gece>.webp (mevsim: kis,
// ilkbahar, yaz, sonbahar). Mevsimin resmi yoksa yaz resmi; gece resmi yoksa
// o mevsimin gündüz resmi karartılarak kullanılır.
// ═══════════════════════════════════════════════════════════════════════════
import { createContext, useContext, useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'

export type Season = 'kis' | 'ilkbahar' | 'yaz' | 'sonbahar'
export type Weather = '' | 'yagmur' | 'kar'

const fold = (s: string | undefined) => (s ?? '').trim().toLocaleLowerCase('tr')
  .replace(/ı/g, 'i').replace(/ş/g, 's').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ö/g, 'o').replace(/ç/g, 'c')
export function normSeason(s: string | undefined): Season | null {
  const v = fold(s)
  if (!v) return null
  if (v.startsWith('kis') || v === 'winter') return 'kis'
  if (v.startsWith('ilk') || v === 'spring') return 'ilkbahar'
  if (v.startsWith('yaz') || v === 'summer') return 'yaz'
  if (v.startsWith('son') || v === 'autumn' || v === 'fall') return 'sonbahar'
  return null
}
export function normWeather(s: string | undefined): Weather {
  const v = fold(s)
  if (v.startsWith('yag') || v === 'rain') return 'yagmur'
  if (v.startsWith('kar') || v === 'snow') return 'kar'
  return ''
}
export function seasonByDate(d: Date): Season {
  const m = d.getMonth()
  return m === 11 || m <= 1 ? 'kis' : m <= 4 ? 'ilkbahar' : m <= 7 ? 'yaz' : 'sonbahar'
}

// ── Gün doğumu / batımı (İstanbul, NOAA) – saat cinsinden, cihazın saatiyle ──
export function sunTimes(d: Date): { rise: number; set: number } {
  const lat = 41.01, lon = 28.98, r = Math.PI / 180
  const start = Date.UTC(d.getFullYear(), 0, 0)
  const doy = Math.floor((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - start) / 864e5)
  const g = 2 * Math.PI / 365 * (doy - 1)
  const eq = 229.18 * (0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g) - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g))
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g) - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g) - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g)
  const ha = Math.acos(Math.cos(90.833 * r) / (Math.cos(lat * r) * Math.cos(decl)) - Math.tan(lat * r) * Math.tan(decl)) / r
  const mid = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())
  const rise = new Date(mid + (720 - 4 * (lon + ha) - eq) * 6e4), set = new Date(mid + (720 - 4 * (lon - ha) - eq) * 6e4)
  return { rise: rise.getHours() + rise.getMinutes() / 60, set: set.getHours() + set.getMinutes() / 60 }
}
interface Daylight { hour: number; rise: number; set: number; night: boolean }
function daylightNow(): Daylight {
  const n = new Date(), { rise, set } = sunTimes(n), hour = n.getHours() + n.getMinutes() / 60
  return { hour, rise, set, night: hour >= set || hour < rise }
}
function useDaylight(): Daylight {
  const [d, setD] = useState(daylightNow)
  useEffect(() => {
    const t = window.setInterval(() => setD(p => { const q = daylightNow(); return q.night === p.night && Math.abs(q.hour - p.hour) < 0.05 ? p : q }), 30000)
    return () => window.clearInterval(t)
  }, [])
  return d
}

// ── Resim bulunamazsa sıradakine geç (yüklenmemiş mevsim resmi gibi) ─────────
const imgOk = new Map<string, Promise<boolean>>()
function probe(url: string): Promise<boolean> {
  let p = imgOk.get(url)
  if (!p) {
    p = new Promise(res => { const i = new Image(); i.onload = () => res(true); i.onerror = () => res(false); i.src = url })
    imgOk.set(url, p)
  }
  return p
}
// İlk aday hemen kullanılır (çoğu zaman vardır); yoksa sıradaki, o da yoksa null
function useFirstImage(cands: string[]): string | null {
  const key = cands.join('|')
  const [url, setUrl] = useState<string | null>(cands[0] ?? null)
  useEffect(() => {
    let alive = true
    setUrl(cands[0] ?? null)
    void (async () => {
      for (const c of cands) { if (await probe(c)) { if (alive) setUrl(c); return } }
      if (alive) setUrl(null)
    })()
    return () => { alive = false }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return url
}

// ── Sahne bilgisi (KidsArea'da kurulur) ──────────────────────────────────────
// Orman ve okyanus resimlerinin ölçüsü: ünite yerleri bu piksellere göre
export const FOREST_W = 1035, FOREST_H = 2576
export const OCEAN_W = 1274, OCEAN_H = 2576
const OCEAN_DAY = '/kids/map-ocean.webp'
const OCEAN_NIGHT = '/kids/okyanus-gece.webp'

export interface Scene {
  ocean: boolean; season: Season; weather: Weather
  night: boolean; hour: number; rise: number; set: number
  day: string            // gündüz resmi
  nightImg: string       // gece resmi (yoksa gündüz resmi)
  nightTint: boolean     // gece resmi yok: gündüz resmi karartılır
  imgW: number; imgH: number
}
const SceneCtx = createContext<Scene | null>(null)
export const useScene = () => useContext(SceneCtx)

export function SceneProvider({ ocean, seasonCell, weatherCell, children }: { ocean: boolean; seasonCell?: string; weatherCell?: string; children: ReactNode }) {
  const dl = useDaylight()
  const season = normSeason(seasonCell) ?? seasonByDate(new Date())
  const weather = normWeather(weatherCell)
  const f = (s: Season, t: 'gunduz' | 'gece') => `/kids/orman-${s}-${t}.webp`
  const dayForest = useFirstImage([f(season, 'gunduz'), f('yaz', 'gunduz'), '/kids/map-forest.webp'])
  const nightForest = useFirstImage([f(season, 'gece')])
  const nightOcean = useFirstImage([OCEAN_NIGHT])
  const day = ocean ? OCEAN_DAY : (dayForest ?? f('yaz', 'gunduz'))
  const nightReal = ocean ? nightOcean : nightForest
  const scene: Scene = {
    ocean, season, weather, ...dl,
    day, nightImg: nightReal ?? day, nightTint: !nightReal,
    imgW: ocean ? OCEAN_W : FOREST_W, imgH: ocean ? OCEAN_H : FOREST_H,
  }
  return <SceneCtx.Provider value={scene}>{children}</SceneCtx.Provider>
}

// Okyanus: mevsime göre suyun ışığı (resim değişmez)
const OCEAN_LIGHT: Record<Season, { bg: string; op: number }> = {
  yaz: { bg: 'radial-gradient(ellipse at 50% 0%,rgba(255,226,150,.9),rgba(255,214,140,.35) 60%,rgba(255,214,140,.15))', op: 0.32 },
  ilkbahar: { bg: 'linear-gradient(180deg,rgba(190,240,215,.8),rgba(160,220,210,.4))', op: 0.18 },
  sonbahar: { bg: 'linear-gradient(180deg,rgba(150,180,200,.7),rgba(60,100,140,.5))', op: 0.22 },
  kis: { bg: 'linear-gradient(180deg,rgba(120,160,215,.95),rgba(30,70,140,.85))', op: 0.38 },
}
const NIGHT_TINT = 'linear-gradient(180deg,rgba(10,20,60,.82),rgba(8,22,40,.76))'
const FADE = 'opacity 3s ease'

// Bir zemin kutusunun katmanları: gündüz + gece (+ okyanus ışığı). Kutunun
// kendisi (konum, boy, background-size) çağıranın sınıfından gelir.
function Layers({ s, forceDay, pos }: { s: Scene; forceDay?: boolean; pos?: string }) {
  const night = s.night && !forceDay
  const fill: CSSProperties = { position: 'absolute', inset: 0, backgroundSize: 'inherit', backgroundPosition: pos ?? 'inherit', backgroundRepeat: 'no-repeat', pointerEvents: 'none' }
  const light = s.ocean ? OCEAN_LIGHT[s.season] : null
  return (
    <>
      {light && <i style={{ ...fill, background: light.bg, opacity: light.op, mixBlendMode: 'soft-light' }} />}
      {s.nightTint
        ? <i style={{ ...fill, background: NIGHT_TINT, mixBlendMode: 'multiply', opacity: night ? 1 : 0, transition: FADE }} />
        : <i style={{ ...fill, backgroundImage: `url(${s.nightImg})`, opacity: night ? 1 : 0, transition: FADE }} />}
    </>
  )
}
// Ekranı kaplayan zemin (ünite sayfası kf-bg, durak ekranları ks-bg, yuva)
export function SceneBg({ cls, forceDay }: { cls: string; forceDay?: boolean }) {
  const s = useScene()
  if (!s) return <div className={cls} aria-hidden="true" />
  return (
    <div className={cls} aria-hidden="true" style={{ backgroundImage: `url(${s.day})` }}>
      <Layers s={s} forceDay={forceDay} />
    </div>
  )
}
// Haritanın bir parçası (resim boyunda kutu; tek sayılı bölümler aynalı)
export function SceneTile({ className, style }: { className: string; style: CSSProperties }) {
  const s = useScene()
  if (!s) return <div aria-hidden="true" className={className} style={style} />
  return (
    <div aria-hidden="true" className={className} style={{ ...style, backgroundImage: `url(${s.day})`, backgroundSize: '100% 100%' }}>
      <Layers s={s} pos="0 0" />
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// AY: gece sağ üstte sabit, gerçek evre; dokununca kart (İngilizce + Türkçe ad,
// "Tonight it's a ___." sesli). Hatice'nin onayladığı görünüm (ay önizlemesi).
// ═══════════════════════════════════════════════════════════════════════════
const MOON_NAMES: [string, string, string][] = [
  ['New Moon', 'Yeni Ay', 'new moon'],
  ['Waxing Crescent', 'Büyüyen Hilal', 'waxing crescent'],
  ['First Quarter', 'İlk Dördün', 'first quarter moon'],
  ['Waxing Gibbous', 'Büyüyen Şişkin Ay', 'waxing gibbous'],
  ['Full Moon', 'Dolunay', 'full moon'],
  ['Waning Gibbous', 'Küçülen Şişkin Ay', 'waning gibbous'],
  ['Third Quarter', 'Son Dördün', 'third quarter moon'],   // Hatice 2 Aralık: "third quarter olsun"
  ['Waning Crescent', 'Küçülen Hilal', 'waning crescent'],
]
// Meeus (kısaltılmış): ay ile güneş arasındaki açı, 0–360°
export function moonElongation(date: Date): number {
  const jd = date.getTime() / 86400000 + 2440587.5, T = (jd - 2451545) / 36525, r = Math.PI / 180
  const D = 297.8501921 + 445267.1114034 * T, M = 357.5291092 + 35999.0502909 * T, Mp = 134.9633964 + 477198.8675055 * T
  const i = 180 - D - 6.289 * Math.sin(Mp * r) + 2.100 * Math.sin(M * r) - 1.274 * Math.sin((2 * D - Mp) * r) - 0.658 * Math.sin(2 * D * r) - 0.214 * Math.sin(2 * Mp * r) - 0.110 * Math.sin(D * r)
  return (((180 - i) % 360) + 360) % 360
}
export const moonPhase = (E: number) => MOON_NAMES[Math.round(E / 45) % 8]
let moonUid = 0
function moonSvg(E: number): string {
  const id = 'ncm' + (moonUid++), waning = E > 180, e = waning ? 360 - E : E
  const rx = 92 * Math.abs(Math.cos(e * Math.PI / 180))
  const d = `M100 8 A92 92 0 0 1 100 192 A${rx.toFixed(2)} 92 0 0 ${e < 90 ? 0 : 1} 100 8 Z`
  const k = (1 - Math.cos(E * Math.PI / 180)) / 2, g = 0.35 + 0.65 * k
  const sp = [[-6, 30, 9, 0], [196, 40, 7, 0.8], [18, 196, 6, 1.6], [190, 170, 9, 0.4], [100, -14, 6, 1.2], [-14, 128, 5, 2]]
  return `<svg viewBox="-55 -55 310 310" style="width:100%;height:100%;overflow:visible"><g class="ncm-wrap">
    <defs><mask id="${id}"><path d="${d}" fill="#fff" filter="url(#ncm-edge)" ${waning ? 'transform="translate(200 0) scale(-1 1)"' : ''}/></mask></defs>
    <circle class="ncm-halo2" cx="100" cy="100" r="150" fill="url(#ncm-glow2)" filter="url(#ncm-haze)"/>
    <circle class="ncm-halo" cx="100" cy="100" r="${(128 + 10 * k).toFixed(1)}" fill="url(#ncm-glow)" filter="url(#ncm-haze)" opacity="${g.toFixed(2)}"/>
    <use href="#ncm-dark"/><use href="#ncm-face" mask="url(#${id})"/>
    ${sp.map(([x, y, r, dl]) => `<use class="ncm-spk" href="#ncm-spark" x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" style="animation-delay:${dl}s"/>`).join('')}
  </g></svg>`
}
const MOON_DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<radialGradient id="ncm-surf" cx="38%" cy="34%" r="75%"><stop offset="0" stop-color="#fffdf0"/><stop offset=".45" stop-color="#fff1b8"/><stop offset=".85" stop-color="#ffd970"/><stop offset="1" stop-color="#f6c24f"/></radialGradient>
<radialGradient id="ncm-crater" cx="40%" cy="38%" r="60%"><stop offset="0" stop-color="#f7d77c"/><stop offset=".75" stop-color="#f3cf6c"/><stop offset="1" stop-color="#fff4c8"/></radialGradient>
<radialGradient id="ncm-glow" cx="50%" cy="50%" r="50%"><stop offset=".3" stop-color="#ffeaa6" stop-opacity=".85"/><stop offset=".45" stop-color="#ffe08a" stop-opacity=".55"/><stop offset=".62" stop-color="#ffd76a" stop-opacity=".25"/><stop offset=".8" stop-color="#ffd76a" stop-opacity=".08"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></radialGradient>
<radialGradient id="ncm-glow2" cx="50%" cy="50%" r="50%"><stop offset=".3" stop-color="#bcd2ff" stop-opacity=".22"/><stop offset=".65" stop-color="#bcd2ff" stop-opacity=".08"/><stop offset="1" stop-color="#bcd2ff" stop-opacity="0"/></radialGradient>
<radialGradient id="ncm-night" cx="38%" cy="34%" r="75%"><stop offset="0" stop-color="#3a4f99"/><stop offset="1" stop-color="#1e2b63"/></radialGradient>
<symbol id="ncm-spark" viewBox="-10 -10 20 20"><path d="M0 -10 C1 -2 2 -1 10 0 C2 1 1 2 0 10 C-1 2 -2 1 -10 0 C-2 -1 -1 -2 0 -10Z" fill="#fff6cf"/></symbol>
<filter id="ncm-haze" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="8"/></filter>
<filter id="ncm-edge" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="1.3"/></filter>
<filter id="ncm-water" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="0.018 0.045" numOctaves="2" seed="3" result="n"><animate attributeName="baseFrequency" dur="7s" values="0.018 0.045;0.022 0.06;0.018 0.045" repeatCount="indefinite"/></feTurbulence><feDisplacementMap in="SourceGraphic" in2="n" scale="5"/></filter>
<g id="ncm-craters"><circle cx="70" cy="62" r="15"/><circle cx="128" cy="78" r="10"/><circle cx="96" cy="128" r="18"/><circle cx="146" cy="128" r="8"/><circle cx="52" cy="118" r="9"/><circle cx="112" cy="40" r="6"/><circle cx="140" cy="50" r="4.5"/><circle cx="62" cy="158" r="6"/><circle cx="128" cy="164" r="5"/><circle cx="36" cy="88" r="5"/></g>
<g id="ncm-face"><circle cx="100" cy="100" r="90" fill="url(#ncm-surf)"/><use href="#ncm-craters" fill="url(#ncm-crater)"/><circle cx="100" cy="100" r="88" fill="none" stroke="#fffbe6" stroke-width="3" opacity=".45" filter="url(#ncm-edge)"/><ellipse cx="70" cy="52" rx="26" ry="14" fill="#fff" opacity=".35" transform="rotate(-30 70 52)"/></g>
<g id="ncm-dark"><circle cx="100" cy="100" r="90" fill="url(#ncm-night)"/><use href="#ncm-craters" fill="#2a3a78" opacity=".8"/><circle cx="100" cy="100" r="89" fill="none" stroke="#8fa6ff" stroke-width="2" opacity=".35" filter="url(#ncm-edge)"/></g>
</defs></svg>`
const MOON_CSS = `
.ncm{position:fixed;z-index:19;top:66px;right:8px;width:92px;height:92px;padding:0;border:0;background:none;cursor:pointer;transition:opacity 3s ease,transform .2s}
.ncm.off{opacity:0;pointer-events:none}
@media (hover:hover){.ncm:hover{transform:scale(1.07)}}
.ncm.sea .ncm-wrap{filter:url(#ncm-water)}
.ncm.sea:not(.off){opacity:.92}
.ncm-halo{transform-origin:100px 100px;animation:ncmbr 3.2s ease-in-out infinite}
.ncm-halo2{transform-origin:100px 100px;animation:ncmbr 4.4s ease-in-out infinite reverse}
@keyframes ncmbr{0%,100%{transform:scale(.96)}50%{transform:scale(1.05)}}
.ncm-spk{transform-box:fill-box;transform-origin:center;animation:ncmspk 2.4s ease-in-out infinite}
@keyframes ncmspk{0%,100%{opacity:0;transform:scale(.4) rotate(0)}50%{opacity:1;transform:scale(1) rotate(45deg)}}
.ncm-ov{position:fixed;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(3,7,20,.62);backdrop-filter:blur(3px)}
.ncm-card{position:relative;width:min(340px,92vw);padding:26px 22px 22px;border-radius:28px;text-align:center;color:#fff;background:linear-gradient(180deg,#1c2b5c,#101a3d);border:2px solid rgba(255,233,168,.45);box-shadow:0 20px 60px rgba(0,0,0,.5);font-family:'Nunito',system-ui,sans-serif;animation:ncmpop .35s cubic-bezier(.2,1.4,.4,1)}
@keyframes ncmpop{from{transform:scale(.7);opacity:0}to{transform:scale(1);opacity:1}}
.ncm-big{width:min(250px,60vw);height:min(250px,60vw);margin:0 auto 10px}
.ncm-en{font:600 30px/1.1 'Fredoka',sans-serif;color:#ffe9a8}
.ncm-tr{margin-top:3px;font-size:15px;font-weight:700;color:#b9c3e6}
.ncm-sent{margin-top:14px;font-size:18px;font-weight:700}
.ncm-say{margin-top:14px;border:0;border-radius:999px;padding:10px 18px;font:800 16px 'Nunito',sans-serif;background:#ffe9a8;color:#1b2440;cursor:pointer}
.ncm-x{position:absolute;top:12px;right:14px;width:40px;height:40px;border:0;background:none;color:#fff;font-size:26px;cursor:pointer}
@media (prefers-reduced-motion:reduce){.ncm-halo,.ncm-halo2,.ncm-spk,.ncm-card{animation:none}.ncm-spk{opacity:.8}}
`
export function MoonCorner({ say }: { say: (text: string) => void }) {
  const s = useScene()
  const [open, setOpen] = useState(false)
  const [E, setE] = useState(() => moonElongation(new Date()))
  useEffect(() => { const t = window.setInterval(() => setE(moonElongation(new Date())), 600000); return () => window.clearInterval(t) }, [])
  if (!s) return null
  const n = moonPhase(E)
  const speak = () => say(`${n[0]}. Tonight it's a ${n[2]}.`)
  return (
    <>
      <style>{MOON_CSS}</style>
      <span dangerouslySetInnerHTML={{ __html: MOON_DEFS }} />
      <button type="button" className={'ncm' + (s.ocean ? ' sea' : '') + (s.night ? '' : ' off')} aria-label={`Ay: ${n[0]}`} tabIndex={s.night ? 0 : -1}
        onClick={() => { setOpen(true); speak() }} dangerouslySetInnerHTML={{ __html: moonSvg(E) }} />
      {open && (
        <div className="ncm-ov" onClick={e => { if (e.target === e.currentTarget) setOpen(false) }}>
          <div className="ncm-card" role="dialog" aria-label={n[0]}>
            <button type="button" className="ncm-x" onClick={() => setOpen(false)} aria-label="Kapat">×</button>
            <div className="ncm-big" dangerouslySetInnerHTML={{ __html: moonSvg(E) }} />
            <div className="ncm-en">{n[0]}</div>
            <div className="ncm-tr">{n[1]}</div>
            <div className="ncm-sent">Tonight it's a {n[2]}.</div>
            <button type="button" className="ncm-say" onClick={speak}>🔊 Tekrar dinle</button>
          </div>
        </div>
      )}
    </>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// HAVA: yağmur / kar (ekranı kaplayan, dokunmayı engellemeyen katman)
// ═══════════════════════════════════════════════════════════════════════════
const reduceMotion = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
export function WeatherLayer() {
  const s = useScene()
  const ref = useRef<HTMLCanvasElement>(null)
  const kind = s && !s.ocean ? s.weather : ''
  useEffect(() => {
    const cv = ref.current
    if (!cv || !kind || reduceMotion()) return undefined
    const ctx = cv.getContext('2d')
    if (!ctx) return undefined
    let w = 0, h = 0, raf = 0, last = performance.now()
    const dpr = Math.min(2, window.devicePixelRatio || 1)
    const size = () => { w = window.innerWidth; h = window.innerHeight; cv.width = w * dpr; cv.height = h * dpr; ctx.setTransform(dpr, 0, 0, dpr, 0, 0) }
    size()
    window.addEventListener('resize', size)
    const rain = kind === 'yagmur'
    const N = rain ? Math.round(Math.min(220, w * h / 5000)) : Math.round(Math.min(150, w * h / 8000))
    const P = Array.from({ length: N }, () => ({ x: Math.random() * w, y: Math.random() * h, v: rain ? 900 + Math.random() * 450 : 35 + Math.random() * 55, z: rain ? 12 + Math.random() * 12 : 1.4 + Math.random() * 2.8, p: Math.random() * 6.28 }))
    const frame = (t: number) => {
      const dt = Math.min(0.05, (t - last) / 1000); last = t
      ctx.clearRect(0, 0, w, h)
      if (rain) {
        ctx.strokeStyle = 'rgba(225,236,255,.7)'; ctx.lineWidth = 1.6; ctx.lineCap = 'round'
        ctx.beginPath()
        for (const d of P) {
          d.y += d.v * dt; d.x -= d.v * dt * 0.12
          if (d.y > h + 20) { d.y = -20 - Math.random() * 40; d.x = Math.random() * (w + 60) }
          ctx.moveTo(d.x, d.y); ctx.lineTo(d.x + d.z * 0.12, d.y - d.z)
        }
        ctx.stroke()
      } else {
        ctx.fillStyle = 'rgba(255,255,255,.9)'
        for (const d of P) {
          d.p += dt * 1.2; d.y += d.v * dt; d.x += Math.sin(d.p) * 18 * dt
          if (d.y > h + 8) { d.y = -8; d.x = Math.random() * w }
          ctx.beginPath(); ctx.arc(d.x, d.y, d.z, 0, 6.283); ctx.fill()
        }
      }
      raf = requestAnimationFrame(frame)
    }
    raf = requestAnimationFrame(frame)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', size) }
  }, [kind])
  if (!kind) return null
  return (
    <>
      {kind === 'yagmur' && <div aria-hidden="true" style={{ position: 'fixed', inset: 0, zIndex: 14, pointerEvents: 'none', background: 'rgba(40,60,85,.18)' }} />}
      <canvas ref={ref} aria-hidden="true" style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', zIndex: 15, pointerEvents: 'none' }} />
    </>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// HARİTA CANLILIĞI – resmin piksel koordinatlarıyla (1035×2576) çalışan bir
// sahne; harita genişliğine ölçeklenir. Yalnızca ilk bölümün resminde.
// Koordinatlar yeni orman resmine göre (devir notu 45, DA).
// ═══════════════════════════════════════════════════════════════════════════
const LIFE_CSS = `
.nl-stage{position:absolute;left:0;top:0;transform-origin:0 0;pointer-events:none;overflow:hidden}
.nl-stage .sp{position:absolute;left:0;top:0;pointer-events:none;will-change:transform}
.nl-cloud{position:absolute;left:0;pointer-events:none;animation:nlcloud var(--d,120s) linear infinite;animation-delay:var(--dl,0s);transition:opacity 3s}
@keyframes nlcloud{from{transform:translateX(-360px)}to{transform:translateX(1100px)}}
.nl-night .nl-cloud{opacity:0}
.nl-puff{position:absolute;width:34px;height:34px;margin:-17px 0 0 -17px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.75) 0,rgba(240,240,236,.45) 45%,rgba(240,240,236,0) 70%);animation:nlpuff var(--d,5s) ease-out infinite;animation-delay:var(--dl,0s);opacity:0}
@keyframes nlpuff{0%{opacity:0;transform:translate(0,0) scale(.5)}12%{opacity:.85}100%{opacity:0;transform:translate(var(--dx,34px),-150px) scale(2.6)}}
.nl-pol{position:absolute;border-radius:50%;background:radial-gradient(circle,#fffbd0 0,#ffe98a 40%,rgba(255,233,138,0) 70%);animation:nlpol 8s ease-in-out infinite}
@keyframes nlpol{0%{opacity:0;transform:translate(0,0)}20%{opacity:1}80%{opacity:.8}100%{opacity:0;transform:translate(18px,-70px)}}
.nl-stage .vflap{transform-box:fill-box;transform-origin:50% 100%;animation:nlvflap .32s ease-in-out infinite alternate}
@keyframes nlvflap{from{transform:scaleY(1)}to{transform:scaleY(.25)}}
.nl-stage .pw{transform-box:view-box;transform-origin:60px 25px;animation:nlpflap .26s ease-in-out infinite alternate}
.nl-stage .glide .pw{animation:none;transform:scaleY(.45) rotate(-6deg)}
@keyframes nlpflap{from{transform:scaleY(1) rotate(-8deg)}to{transform:scaleY(-.7) rotate(2deg)}}
.nl-stage .bfw{transform-box:view-box;transform-origin:0 0;animation:nlbfw .16s ease-in-out infinite alternate}
@keyframes nlbfw{from{transform:scaleX(1)}to{transform:scaleX(.15)}}
.nl-stage .bob{animation:nlbob .5s ease-in-out infinite alternate}
@keyframes nlbob{from{transform:translateY(-3px)}to{transform:translateY(3px)}}
.nl-stage .wf{transform-box:view-box;transform-origin:0 0;transform:scale(0)}
.nl-stage .flapping .wf{animation:nlwf .22s ease-in-out 8 alternate}
@keyframes nlwf{from{transform:scale(.35,.2) rotate(0)}to{transform:scale(1,1) rotate(-10deg)}}
.nl-stage .ear{transform-box:fill-box;transform-origin:50% 100%}
.nl-stage .twitch .ear{animation:nltw .5s ease-in-out 2}
@keyframes nltw{0%,100%{transform:rotate(0)}50%{transform:rotate(-14deg)}}
.nl-stage .throat{transform-box:fill-box;transform-origin:50% 0;animation:nlthroat .6s ease-in-out infinite alternate}
@keyframes nlthroat{from{transform:scale(1)}to{transform:scale(1.35)}}
.nl-ring{position:absolute;width:40px;height:14px;margin:-7px 0 0 -20px;border:2px solid rgba(255,255,255,.85);border-radius:50%;animation:nlring 1s ease-out forwards}
@keyframes nlring{from{opacity:1;transform:scale(.3)}to{opacity:0;transform:scale(2.2)}}
.nl-ff{position:absolute;width:22px;height:22px;margin:-11px;border-radius:50%;background:radial-gradient(circle,#fffbd0 0,#e9ff7a 30%,rgba(200,255,80,.35) 55%,rgba(200,255,80,0) 72%);opacity:0;animation:nlffm var(--d,9s) ease-in-out infinite alternate,nlffb var(--b,2.2s) ease-in-out infinite;animation-delay:var(--dl,0s),var(--bl,0s)}
@keyframes nlffm{0%{transform:translate(0,0)}33%{transform:translate(var(--x1),var(--y1))}66%{transform:translate(var(--x2),var(--y2))}100%{transform:translate(var(--x3),var(--y3))}}
@keyframes nlffb{0%,100%{opacity:.1}45%,60%{opacity:1}}
.nl-tint{position:absolute;inset:0;mix-blend-mode:multiply;transition:opacity 3s}
@media (prefers-reduced-motion:reduce){.nl-cloud,.nl-puff,.nl-pol,.nl-ff,.nl-stage .vflap,.nl-stage .pw,.nl-stage .bfw,.nl-stage .bob,.nl-stage .throat{animation:none}.nl-puff,.nl-pol{display:none}}
`
const LIFE_DEFS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<filter id="nl-paint" x="-8%" y="-8%" width="116%" height="116%"><feTurbulence type="fractalNoise" baseFrequency="0.75" numOctaves="2" seed="7" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.2" xChannelSelector="R" yChannelSelector="G" result="d"/><feGaussianBlur in="d" stdDeviation="0.4"/></filter>
<filter id="nl-cblur" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="5"/></filter>
<radialGradient id="nl-fur" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#dcb784"/><stop offset="1" stop-color="#a77a50"/></radialGradient>
<radialGradient id="nl-frog" cx="40%" cy="30%" r="75%"><stop offset="0" stop-color="#9fd25a"/><stop offset="1" stop-color="#4f8f2c"/></radialGradient>
<radialGradient id="nl-b0" cx="0" cy="0" r="1" gradientUnits="objectBoundingBox" fx=".9" fy=".9"><stop offset="0" stop-color="#fff1a8"/><stop offset=".55" stop-color="#f6b43a"/><stop offset=".85" stop-color="#e07a26"/><stop offset="1" stop-color="#7a3a14"/></radialGradient>
<radialGradient id="nl-b1" cx="0" cy="0" r="1" gradientUnits="objectBoundingBox" fx=".9" fy=".9"><stop offset="0" stop-color="#e6f6ff"/><stop offset=".5" stop-color="#6fb8f2"/><stop offset=".85" stop-color="#2f62c2"/><stop offset="1" stop-color="#1a2f6a"/></radialGradient>
<radialGradient id="nl-b2" cx="0" cy="0" r="1" gradientUnits="objectBoundingBox" fx=".9" fy=".9"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#f4f2ea"/><stop offset=".9" stop-color="#d9d4c4"/><stop offset="1" stop-color="#6e6a5a"/></radialGradient>
<radialGradient id="nl-b3" cx="0" cy="0" r="1" gradientUnits="objectBoundingBox" fx=".9" fy=".9"><stop offset="0" stop-color="#ffe2f2"/><stop offset=".55" stop-color="#ee9ad6"/><stop offset=".85" stop-color="#a35ad2"/><stop offset="1" stop-color="#4e2a6a"/></radialGradient>
<radialGradient id="nl-b4" cx="0" cy="0" r="1" gradientUnits="objectBoundingBox" fx=".9" fy=".9"><stop offset="0" stop-color="#ffcf7a"/><stop offset=".6" stop-color="#f28a2a"/><stop offset=".82" stop-color="#d2561a"/><stop offset="1" stop-color="#2a160c"/></radialGradient>
</defs></svg>`

function rng(seed: number) {
  return () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 }
}
function cloudSvg(seed: number): string {
  const R = rng(seed); let c = ''
  for (let i = 0; i < 9; i++) { const x = 40 + R() * 200, y = 60 + R() * 28 - Math.sin((x - 40) / 200 * Math.PI) * 30, r = 24 + R() * 26; c += `<circle cx="${x.toFixed(0)}" cy="${(y + 6).toFixed(0)}" r="${r.toFixed(0)}" fill="#cfe0ee"/>` }
  for (let i = 0; i < 9; i++) { const x = 40 + R() * 200, y = 52 + R() * 24 - Math.sin((x - 40) / 200 * Math.PI) * 30, r = 20 + R() * 24; c += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${r.toFixed(0)}" fill="#ffffff"/>` }
  return `<svg width="290" height="150" viewBox="0 0 290 150" style="overflow:visible"><g filter="url(#nl-cblur)" opacity=".72">${c}</g></svg>`
}
interface Scheme { body: string; belly: string; head: string; wing: string; band: string; tail1: string; tail2: string; beak: string; face: string; s: number }
const SCHEMES: Scheme[] = [
  { body: '#d8322a', belly: '#e8502e', head: '#e0392b', wing: '#2f6fd0', band: '#f3c43a', tail1: '#d8322a', tail2: '#2f6fd0', beak: '#efe3c8', face: '#fff', s: 1 },
  { body: '#2e7fd6', belly: '#f5c330', head: '#2f8ad8', wing: '#2a63c0', band: '#4fb0e8', tail1: '#2e7fd6', tail2: '#1f4f9c', beak: '#2a2a2a', face: '#fff', s: 1 },
  { body: '#3fae3a', belly: '#9bd74a', head: '#e23b2f', wing: '#2e8a2e', band: '#2a6fc8', tail1: '#3fae3a', tail2: '#d9452c', beak: '#f0d080', face: '#ffd9a0', s: 0.8 },
  { body: '#8fd14a', belly: '#c9e86a', head: '#f7e04a', wing: '#4a8a2c', band: '#f7e04a', tail1: '#2c6fc0', tail2: '#2c6fc0', beak: '#e8a35a', face: '#f7e04a', s: 0.5 },
  { body: '#5aa6ef', belly: '#8cc8ff', head: '#ffffff', wing: '#2f62c2', band: '#e8f2ff', tail1: '#1f3f8c', tail2: '#1f3f8c', beak: '#e8a35a', face: '#ffffff', s: 0.5 },
]
const parrotSvg = (c: Scheme) => `<svg viewBox="0 0 120 60" width="120" height="60" style="overflow:visible"><g filter="url(#nl-paint)">
  <path class="pw" d="M60 25 C55 13 47 5 34 -2 L37 6 L29 2 L34 10 L26 8 L34 15 L29 16 L46 23Z" fill="${c.wing}" opacity=".75"/>
  <path d="M34 28 L2 37 L5 41 L34 33Z" fill="${c.tail1}"/><path d="M34 30 L6 43 L10 45 L35 33Z" fill="${c.tail2}"/>
  <path d="M30 30 C40 20 64 18 80 23 C87 26 87 32 80 34.5 C64 38.5 42 38 30 33Z" fill="${c.body}"/>
  <path d="M40 34 C52 37.5 66 37 79 33 C70 38 50 39 40 34Z" fill="${c.belly}"/>
  <circle cx="86" cy="24" r="9" fill="${c.head}"/><ellipse cx="89" cy="25.5" rx="4.2" ry="3.4" fill="${c.face}"/>
  <circle cx="89" cy="23" r="1.7" fill="#1e140c"/><circle cx="89.5" cy="22.5" r=".55" fill="#fff"/>
  <path d="M93 20 C100 19 102 27 96 30 C97 27 96 24.5 93 25Z" fill="${c.beak}"/>
  <path class="pw" d="M58 25 C55 12 45 2 28 -6 L32 3 L22 -1 L28 8 L18 5 L27 13 L21 14 L42 23Z" fill="${c.wing}"/>
  <path class="pw" d="M58 25 C56 16 50 9 42 5 C47 12 50 18 53 25Z" fill="${c.band}"/>
</g></svg>`
const FORE = 'M0 -1 C-3 -12 -14 -24 -27 -21 C-35 -18 -33 -7 -24 -2 C-16 1 -7 1 0 1Z'
const HIND = 'M0 1 C-8 2 -20 8 -21 17 C-21 24 -12 25 -7 19 C-3 14 -1 8 0 3Z'
const bflyWing = (v: number) => `<g class="bfw"><path d="${FORE}" fill="url(#nl-b${v})"/><path d="${HIND}" fill="url(#nl-b${v})"/>
  <path d="M-6 -2 C-12 -8 -18 -14 -24 -16 M-6 0 C-13 -3 -20 -5 -27 -7 M-4 3 C-9 8 -13 13 -16 18" stroke="#000" stroke-opacity=".18" stroke-width=".8" fill="none"/>
  <circle cx="-26" cy="-14" r="1.6" fill="#fff" opacity=".85"/><circle cx="-22" cy="-19" r="1.2" fill="#fff" opacity=".85"/><circle cx="-17" cy="18" r="1.3" fill="#fff" opacity=".8"/></g>`
const bflySvg = (v: number) => `<svg viewBox="-34 -28 68 56" width="62" height="52" style="overflow:visible"><g class="bob"><g filter="url(#nl-paint)">
  ${bflyWing(v)}<g transform="scale(-1 1)">${bflyWing(v)}</g>
  <ellipse cx="0" cy="2" rx="1.8" ry="10" fill="#3a2614"/><circle cx="0" cy="-8.5" r="2.2" fill="#3a2614"/>
  <path d="M-.8 -10 Q-4 -18 -8 -20 M.8 -10 Q4 -18 8 -20" stroke="#3a2614" stroke-width=".9" fill="none"/></g></g></svg>`
const ZONES = [[520, 600, 900, 800], [240, 1320, 560, 1520], [620, 2020, 940, 2230], [110, 860, 430, 1070], [560, 1880, 900, 1990]]
// [omuz x, omuz y, yön, boy, renk, renk2] – resimdeki papağanlar
const PERCH: [number, number, number, number, string, string][] = [[166, 629, -1, 20, '#2e9a3a', '#e2a42c'], [107, 624, 1, 14, '#3f9a3a', '#d8322a'], [88, 1080, 1, 20, '#2a6fc8', '#58b0ee'], [188, 1537, 1, 20, '#2f7fd6', '#9ad0ff'], [852, 1196, -1, 24, '#2f8fd8', '#5fc0f0']]
const wingSvg = (c1: string, c2: string) => `<svg viewBox="-2 -2 40 24" width="40" height="24" style="overflow:visible"><g class="wf" filter="url(#nl-paint)"><path d="M0 0 C6 -2 18 -2 34 6 L30 8 L34 11 L28 12 L31 15 L22 14 C12 12 4 8 0 3Z" fill="${c1}"/><path d="M0 0 C6 -1 12 0 18 3 C12 4 6 4 0 3Z" fill="${c2}" opacity=".85"/></g></svg>`
const FROG = `<svg viewBox="0 0 60 44" width="60" height="44" style="overflow:visible"><g filter="url(#nl-paint)">
  <g class="sit"><ellipse cx="14" cy="36" rx="11" ry="5" fill="#4f8f2c"/><ellipse cx="30" cy="30" rx="18" ry="12" fill="url(#nl-frog)"/>
    <ellipse class="throat" cx="40" cy="33" rx="7" ry="4" fill="#e6efb0"/><ellipse cx="44" cy="39" rx="5" ry="2.4" fill="#5f9a32"/>
    <circle cx="36" cy="17" r="6" fill="url(#nl-frog)"/><circle cx="46" cy="18" r="5.5" fill="url(#nl-frog)"/>
    <circle cx="37" cy="16" r="3" fill="#fff"/><circle cx="37.6" cy="16" r="1.7" fill="#1a1a10"/><circle cx="46.6" cy="17" r="2.7" fill="#fff"/><circle cx="47.1" cy="17" r="1.5" fill="#1a1a10"/>
    <path d="M38 26 Q44 29 50 25" stroke="#2f5a1a" stroke-width="1.2" fill="none"/>
    <circle cx="24" cy="26" r="2" fill="#3f7a22" opacity=".6"/><circle cx="18" cy="31" r="1.6" fill="#3f7a22" opacity=".6"/></g>
  <g class="leap" style="opacity:0"><ellipse cx="6" cy="34" rx="14" ry="3.5" fill="#4f8f2c" transform="rotate(20 6 34)"/>
    <ellipse cx="30" cy="25" rx="20" ry="9" fill="url(#nl-frog)" transform="rotate(-14 30 25)"/>
    <circle cx="44" cy="13" r="5.5" fill="url(#nl-frog)"/><circle cx="45" cy="12" r="2.8" fill="#fff"/><circle cx="45.6" cy="12" r="1.6" fill="#1a1a10"/>
    <ellipse cx="52" cy="26" rx="6" ry="2" fill="#5f9a32" transform="rotate(25 52 26)"/></g>
</g></svg>`
const RABBIT = `<svg viewBox="0 0 100 80" width="100" height="80" style="overflow:visible"><g filter="url(#nl-paint)">
  <g class="sit">
    <ellipse class="ear" cx="60" cy="14" rx="4.5" ry="14" fill="#a77a50" transform="rotate(-22 60 14)"/>
    <ellipse cx="40" cy="52" rx="24" ry="18" fill="url(#nl-fur)"/><ellipse cx="30" cy="64" rx="16" ry="8" fill="#a77a50"/>
    <circle cx="16" cy="46" r="7" fill="#fbf3e6"/><ellipse cx="60" cy="50" rx="12" ry="13" fill="url(#nl-fur)"/>
    <ellipse cx="58" cy="56" rx="7" ry="6" fill="#f3e3c8"/><ellipse cx="64" cy="64" rx="5.5" ry="3.5" fill="#c9a274"/>
    <ellipse cx="70" cy="33" rx="13" ry="11" fill="url(#nl-fur)"/>
    <g class="ear"><ellipse cx="66" cy="13" rx="5" ry="15" fill="#c9a274" transform="rotate(-8 66 13)"/><ellipse cx="66" cy="14" rx="2.4" ry="10" fill="#efbfae" transform="rotate(-8 66 14)"/></g>
    <circle cx="75" cy="31" r="2.3" fill="#2a1a10"/><circle cx="75.8" cy="30.3" r=".8" fill="#fff"/>
    <ellipse cx="82.5" cy="35" rx="2" ry="1.5" fill="#e48a8a"/><ellipse cx="78" cy="38" rx="4" ry="2.6" fill="#f3e3c8" opacity=".85"/>
  </g>
  <g class="leap" style="opacity:0">
    <ellipse cx="56" cy="20" rx="4.5" ry="15" fill="#a77a50" transform="rotate(-62 56 20)"/>
    <ellipse cx="18" cy="56" rx="19" ry="5.5" fill="#a77a50" transform="rotate(24 18 56)"/>
    <ellipse cx="42" cy="44" rx="30" ry="14" fill="url(#nl-fur)" transform="rotate(-12 42 44)"/>
    <circle cx="14" cy="42" r="6.5" fill="#fbf3e6"/><ellipse cx="78" cy="52" rx="9" ry="3.2" fill="#c9a274" transform="rotate(20 78 52)"/>
    <ellipse cx="74" cy="29" rx="13" ry="10.5" fill="url(#nl-fur)"/>
    <ellipse cx="60" cy="19" rx="5" ry="16" fill="#c9a274" transform="rotate(-58 60 19)"/><ellipse cx="60" cy="19" rx="2.3" ry="11" fill="#efbfae" transform="rotate(-58 60 19)"/>
    <circle cx="79" cy="27" r="2.3" fill="#2a1a10"/><circle cx="79.8" cy="26.3" r=".8" fill="#fff"/><ellipse cx="86.5" cy="31" rx="2" ry="1.5" fill="#e48a8a"/>
  </g>
</g></svg>`

// Hangi canlılar görünür (gece, mevsim, hava)
function lifeFlags(night: boolean, season: Season, weather: Weather) {
  const warm = season === 'yaz' || season === 'ilkbahar', dry = weather === ''
  return {
    clouds: true, smoke: true,
    tropical: !night && dry,
    flock: !night && dry,
    bfly: !night && warm && dry,
    pollen: !night && warm && dry,
    perch: !night && season !== 'kis',
    frog: !night && season !== 'kis' && weather !== 'kar',
    rabbit: !night,
    fireflies: night && season !== 'kis' && dry,
  }
}

export function ForestLife({ scale, left }: { scale: number; left: number }) {
  const s = useScene()
  const box = useRef<HTMLDivElement>(null)
  const night = !!s?.night, season = s?.season ?? 'yaz', weather = s?.weather ?? ''
  const F = lifeFlags(night, season, weather)
  // Sabit katmanlar (bulut, duman, polen, ateş böceği) React'te; gelip giden
  // canlılar aşağıdaki efektte (zamanlayıcılarla) eklenip silinir.
  useEffect(() => {
    const stage = box.current
    if (!stage || reduceMotion()) return undefined
    let alive = true
    const timers: number[] = []
    const rnd = Math.random
    const wait = (ms: number) => new Promise<void>(res => { timers.push(window.setTimeout(res, ms)) })
    const play = (el: Element, fr: Keyframe[], opt: KeyframeAnimationOptions) => el.animate(fr, opt).finished.then(() => undefined, () => undefined)
    const add = (html: string, cls = 'sp') => { const el = document.createElement('div'); el.className = cls; el.innerHTML = html; stage.appendChild(el); return el }
    const W0 = FOREST_W

    async function tropical() {
      const n = 2 + Math.floor(rnd() * 3), ltr = rnd() < 0.5, y = 90 + rnd() * 300, dur = 8500 + rnd() * 3500
      const group = rnd() < 0.35 ? [3, 3, 4, 4].slice(0, n) : Array.from({ length: n }, () => Math.floor(rnd() * SCHEMES.length))
      await Promise.all(group.map(async (si, i) => {
        const c = SCHEMES[si], el = add(parrotSvg(c))
        el.querySelectorAll<SVGElement>('.pw').forEach(w => { w.style.animationDuration = (0.22 + rnd() * 0.1).toFixed(2) + 's' })
        const sc = c.s * (0.7 + rnd() * 0.45), dy = (rnd() - 0.5) * 90, lag = i * (260 + rnd() * 300), f = ltr ? 1 : -1
        const x0 = ltr ? -140 : W0 + 140, x1 = ltr ? W0 + 140 : -140, fr: Keyframe[] = []
        el.style.transform = `translate(${x0}px, ${y}px)`
        for (let k = 0; k <= 12; k++) { const t = k / 12; fr.push({ transform: `translate(${x0 + (x1 - x0) * t}px, ${y + dy + Math.sin(t * Math.PI * 2 + i) * 14 - t * 30}px) scale(${f * sc}, ${sc})` }) }
        let live = true
        void (async () => { while (live && alive) { await wait(1300 + rnd() * 1200); if (!live || !alive) break; el.classList.add('glide'); await wait(600 + rnd() * 500); el.classList.remove('glide') } })()
        await wait(lag); await play(el, fr, { duration: dur, easing: 'linear' }); live = false; el.remove()
      }))
    }
    async function flock(kind?: number) {
      const t = kind ?? (rnd() < 0.3 ? 1 : rnd() < 0.55 ? 3 : 8 + Math.floor(rnd() * 9)), pts: [number, number][] = []
      if (t === 1) pts.push([0, 0]); else if (t === 3) pts.push([0, 10], [24, 0], [26, 22])
      else for (let i = 0; i < t; i++) { const row = Math.floor((i + 1) / 2), side = i % 2 ? 1 : -1; pts.push(rnd() < 0.5 ? [row * 20 + rnd() * 8, 30 + side * row * 11 + rnd() * 6] : [rnd() * 150, rnd() * 70]) }
      const el = add(`<svg width="200" height="110" viewBox="-10 -10 200 110" style="overflow:visible">${pts.map(([x, y]) => `<g transform="translate(${x.toFixed(0)} ${y.toFixed(0)}) scale(${(0.6 + rnd() * 0.5).toFixed(2)})"><path class="vflap" style="animation-delay:-${(rnd() * 0.3).toFixed(2)}s;animation-duration:${(0.26 + rnd() * 0.12).toFixed(2)}s" d="M0 6 Q5 0 10 6 Q15 0 20 6" stroke="#5e4330" stroke-width="2.3" fill="none" stroke-linecap="round"/></g>`).join('')}</svg>`)
      const ltr = rnd() < 0.5, y = 30 + rnd() * 170, dur = 14000 + rnd() * 9000, sc = 0.7 + rnd() * 0.4
      el.style.transform = `translate(${ltr ? -220 : W0 + 120}px, ${y}px)`
      await play(el, [{ transform: `translate(${ltr ? -220 : W0 + 120}px, ${y}px) scale(${ltr ? -sc : sc}, ${sc})` }, { transform: `translate(${ltr ? W0 + 120 : -220}px, ${y - 20 - rnd() * 50}px) scale(${ltr ? -sc : sc}, ${sc})` }], { duration: dur, easing: 'linear' })
      el.remove()
    }
    async function bfly() {
      const z = ZONES[Math.floor(rnd() * ZONES.length)], el = add(bflySvg(Math.floor(rnd() * 5)))
      el.querySelectorAll<SVGElement>('.bfw').forEach(w => { w.style.animationDuration = (0.13 + rnd() * 0.06).toFixed(2) + 's' })
      const ltr = rnd() < 0.5, pts: [number, number][] = [[ltr ? -80 : W0 + 80, z[1] + rnd() * (z[3] - z[1])]]
      for (let i = 0; i < 6; i++) pts.push([z[0] + rnd() * (z[2] - z[0]), z[1] + rnd() * (z[3] - z[1])])
      pts.push([ltr ? W0 + 85 : -90, z[1] - 80 - rnd() * 120])
      const fr: Keyframe[] = []
      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i], b = pts[i + 1]
        for (let k = 0; k < 4; k++) { const t = k / 4, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t + Math.sin(t * Math.PI) * -18; fr.push({ transform: `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px) scale(.75) rotate(${b[0] - a[0] > 0 ? 8 : -8}deg)` }) }
      }
      const last = pts[pts.length - 1]
      fr.push({ transform: `translate(${last[0]}px, ${last[1]}px) scale(.75)` })
      el.style.transform = String(fr[0].transform)
      await play(el, fr, { duration: 15000, easing: 'linear' }); el.remove()
    }
    const perchEls = F.perch ? PERCH.map(([x, y, dir, sz, c1, c2]) => { const sc = sz / 34, el = add(wingSvg(c1, c2)); el.style.transform = `translate(${x}px, ${y}px) scale(${-dir * sc}, ${-sc})`; return el }) : []
    async function flapPerch() {
      const el = perchEls[Math.floor(rnd() * perchEls.length)]
      if (!el) return
      el.classList.remove('flapping'); void el.getBoundingClientRect(); el.classList.add('flapping'); await wait(1900); el.classList.remove('flapping')
    }
    const ring = (x: number, y: number) => { const r = document.createElement('i'); r.className = 'nl-ring'; r.style.left = x + 'px'; r.style.top = y + 'px'; stage.appendChild(r); timers.push(window.setTimeout(() => r.remove(), 1100)) }
    async function frog() {
      const el = add(FROG), sit = el.querySelector<SVGElement>('.sit'), leap = el.querySelector<SVGElement>('.leap'), sc = 0.8
      if (!sit || !leap) { el.remove(); return }
      const pos = (x: number, y: number, f = 1) => `translate(${x - 24}px, ${y - 34}px) scale(${f * sc}, ${sc})`
      const jump = async (a: number[], b: number[], f: number) => {
        sit.style.opacity = '0'; leap.style.opacity = '1'
        await play(el, [{ transform: pos(a[0], a[1], f) }, { transform: pos((a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 34, f) }, { transform: pos(b[0], b[1], f) }], { duration: 520, easing: 'ease-in-out' })
        el.style.transform = pos(b[0], b[1], f); sit.style.opacity = '1'; leap.style.opacity = '0'
      }
      const W1 = [300, 2140], S1 = [272, 2080], S2 = [356, 2103], W2 = [420, 2150]
      ring(W1[0], W1[1]); el.style.transform = pos(W1[0], W1[1]); el.style.opacity = '0'
      void play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 250, fill: 'forwards' })
      await wait(200); await jump(W1, S1, -1); await wait(1800 + rnd() * 1500)
      await jump(S1, S2, 1); await wait(1500 + rnd() * 1500)
      await jump(S2, W2, 1); ring(W2[0], W2[1]); void play(el, [{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: 'forwards' })
      await wait(300); el.remove()
    }
    async function rabbit() {
      const sh = add('<svg width="70" height="14"><ellipse cx="35" cy="7" rx="32" ry="6" fill="#3a3a10" opacity=".22"/></svg>')
      const el = add(RABBIT), sit = el.querySelector<SVGElement>('.sit'), leap = el.querySelector<SVGElement>('.leap')
      if (!sit || !leap) { el.remove(); sh.remove(); return }
      const ltr = rnd() < 0.5, f = ltr ? 1 : -1, base = 2235 + rnd() * 40, sc = 0.9
      let x = ltr ? -110 : W0 + 110
      const place = (xx: number, yy: number) => `translate(${xx}px, ${yy}px) scale(${f * sc}, ${sc})`
      el.style.transform = place(x, base); sh.style.transform = `translate(${x + 15}px, ${base + 66}px)`
      while (alive && (ltr ? x < W0 + 115 : x > -120)) {
        sit.style.opacity = '0'; leap.style.opacity = '1'
        const nx = x + f * (62 + rnd() * 18)
        void play(sh, [{ transform: `translate(${x + 15}px, ${base + 66}px) scale(1)` }, { transform: `translate(${(x + nx) / 2 + 15}px, ${base + 66}px) scale(.7)` }, { transform: `translate(${nx + 15}px, ${base + 66}px) scale(1)` }], { duration: 430, easing: 'ease-in-out' })
        await play(el, [{ transform: place(x, base) }, { transform: place((x + nx) / 2, base - 30) }, { transform: place(nx, base) }], { duration: 430, easing: 'ease-in-out' })
        x = nx; el.style.transform = place(x, base); sh.style.transform = `translate(${x + 15}px, ${base + 66}px)`
        sit.style.opacity = '1'; leap.style.opacity = '0'
        if (rnd() < 0.14 && x > 150 && x < 880) { el.classList.add('twitch'); await wait(1300); el.classList.remove('twitch') } else await wait(110 + rnd() * 80)
      }
      el.remove(); sh.remove()
    }
    const loop = (fn: () => Promise<void>, a: number, b: number, first?: number) => {
      const go = (ms: number) => timers.push(window.setTimeout(async () => { if (!alive) return; await fn(); if (alive) go(a + rnd() * (b - a)) }, ms))
      go(first ?? a + rnd() * (b - a))
    }
    // Seyrek ve rastgele (çocuk ekranı)
    if (F.tropical) loop(tropical, 12000, 24000, 2500)
    if (F.flock) loop(() => flock(), 14000, 28000, 800)
    if (F.bfly) loop(bfly, 9000, 18000, 3500)
    if (F.perch) loop(flapPerch, 4000, 9000)
    if (F.frog) loop(frog, 14000, 26000)
    if (F.rabbit) loop(rabbit, 20000, 40000)
    return () => {
      alive = false
      timers.forEach(t => window.clearTimeout(t))
      stage.getAnimations?.({ subtree: true }).forEach(a => a.cancel())
      stage.replaceChildren()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [night, season, weather])

  if (!s || s.ocean) return null
  // Güneş efekti KALDIRILDI (Hatice 3 Aralık: "şimdilik kullanmayız"); sabah/akşam ışığı kaldı
  const eve = night ? 0 : Math.max(0, 1 - Math.abs(s.hour - s.set) / 1.3), morn = night ? 0 : Math.max(0, 1 - Math.abs(s.hour - s.rise) / 1.1)
  const reduce = reduceMotion()
  const R = rng(99)
  const pollen = F.pollen && !reduce ? Array.from({ length: 46 }, () => ({ l: 30 + R() * 975, t: 180 + R() * 2340, z: 4 + R() * 5, dl: -(R() * 9), d: 6 + R() * 5 })) : []
  const R2 = rng(7)
  const flies = F.fireflies ? Array.from({ length: 34 }, () => {
    const m = () => ((R2() - 0.5) * 160).toFixed(0) + 'px'
    return { l: 40 + R2() * 955, t: 520 + R2() * 2000, v: { '--x1': m(), '--y1': m(), '--x2': m(), '--y2': m(), '--x3': m(), '--y3': m(), '--d': (7 + R2() * 7).toFixed(1) + 's', '--dl': -(R2() * 10).toFixed(1) + 's', '--b': (1.6 + R2() * 2.4).toFixed(1) + 's', '--bl': -(R2() * 3).toFixed(1) + 's' } }
  }) : []
  const clouds: [number, number, number, number][] = [[20, 0.7, 150, 0], [110, 1, 190, -60], [40, 0.55, 130, -95], [160, 0.8, 210, -150], [70, 0.6, 170, -30]]
  return (
    <div className={'nl-stage' + (night ? ' nl-night' : '')} aria-hidden="true" style={{ left, width: FOREST_W, height: FOREST_H, transform: `scale(${scale})`, zIndex: 2 }}>
      <style>{LIFE_CSS}</style>
      <span dangerouslySetInnerHTML={{ __html: LIFE_DEFS }} />
      {/* sabah / akşam ışığı */}
      <i className="nl-tint" style={{ background: 'rgb(255,219,178)', opacity: eve * 0.5 }} />
      <i className="nl-tint" style={{ background: 'rgb(255,237,242)', opacity: morn * 0.3 }} />
      {clouds.map(([y, sc, d, dl], i) => (
        <div key={i} className="nl-cloud" style={{ top: y, ['--d' as string]: `${d}s`, ['--dl' as string]: `${dl}s`, animationPlayState: reduce ? 'paused' : undefined } as CSSProperties}>
          <div style={{ transform: `scale(${sc})`, transformOrigin: '0 0' }} dangerouslySetInnerHTML={{ __html: cloudSvg(i * 7 + 3) }} />
        </div>
      ))}
      {F.smoke && !reduce && ([[240, 968], [930, 1593], [947, 1750]] as const).map(([x, y], c) => Array.from({ length: 6 }, (_, i) => {
        const d = 4.6 + (i % 3) * 0.6
        return <i key={`${c}-${i}`} className="nl-puff" style={{ left: x, top: y, ['--d' as string]: `${d}s`, ['--dl' as string]: `${-(i * d / 6 + c * 0.4)}s`, ['--dx' as string]: `${22 + (i % 3) * 12}px` } as CSSProperties} />
      }))}
      {pollen.map((q, i) => <i key={'p' + i} className="nl-pol" style={{ left: q.l, top: q.t, width: q.z, height: q.z, animationDelay: `${q.dl.toFixed(1)}s`, animationDuration: `${q.d.toFixed(1)}s` }} />)}
      {flies.map((q, i) => <i key={'f' + i} className="nl-ff" style={{ left: q.l, top: q.t, ...q.v } as CSSProperties} />)}
      <div ref={box} style={{ position: 'absolute', inset: 0 }} />
    </div>
  )
}

// Okyanusta yağmur: su yüzeyi ekranın hemen üstünde – üst kenarda damla halkaları
// ve hafif ışık titremesi (harita kaydırılsa da görünür)
const RAIN_SEA_CSS = `
.nl-sea{position:fixed;left:0;right:0;top:0;height:170px;z-index:15;pointer-events:none;overflow:hidden;background:linear-gradient(180deg,rgba(210,235,255,.45),rgba(210,235,255,0))}
.nl-sea i{position:absolute;width:70px;height:20px;margin:-10px 0 0 -35px;border:3px solid rgba(255,255,255,.95);box-shadow:0 0 6px rgba(255,255,255,.5);border-radius:50%;animation:nlsea 1.1s ease-out forwards}
@keyframes nlsea{from{opacity:.95;transform:scale(.25)}to{opacity:0;transform:scale(2.4)}}
`
export function OceanRain() {
  const s = useScene()
  const box = useRef<HTMLDivElement>(null)
  const on = !!s?.ocean && s.weather === 'yagmur'
  useEffect(() => {
    const stage = box.current
    if (!on || !stage || reduceMotion()) return undefined
    const t = window.setInterval(() => {
      for (let k = 0; k < 3; k++) {
        const r = document.createElement('i')
        r.style.left = (3 + Math.random() * 94) + '%'; r.style.top = (8 + Math.random() * 70) + 'px'
        stage.appendChild(r); window.setTimeout(() => r.remove(), 1200)
      }
    }, 220)
    return () => { window.clearInterval(t); stage.replaceChildren() }
  }, [on])
  if (!on) return null
  return (
    <>
      <style>{RAIN_SEA_CSS}</style>
      <div ref={box} className="nl-sea" aria-hidden="true" />
    </>
  )
}
