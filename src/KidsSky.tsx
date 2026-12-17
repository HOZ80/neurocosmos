// ═══════════════════════════════════════════════════════════════════════════
// Çocuk paneli: GÖKYÜZÜ ve HARİTA CANLILIĞI (P47, 3 Aralık)
// - Gündüz/gece: İstanbul gün doğumu/batımı (NOAA formülü, internetsiz), 3 sn
//   yumuşak geçiş. Harita, ünite sayfası ve durak ekranları birlikte değişir.
// - Mevsim: tarihe göre (Aralık–Şubat kış, Mart–Mayıs ilkbahar, Haziran–Ağustos
//   yaz, Eylül–Kasım sonbahar; 16 Aralık'tan beri tablo sütunu yok). Harita
//   resmi ve ünite sayfasının orman sahnesi değişir; okyanusta yalnızca suyun ışığı.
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

export function SceneProvider({ ocean, weatherCell, children }: { ocean: boolean; weatherCell?: string; children: ReactNode }) {
  const dl = useDaylight()
  const season = seasonByDate(new Date())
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
.ncm.back{z-index:0}   /* ünite sayfası: arayüzün arkasında, düğmeleri kapatmaz */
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
// back: ünite sayfasında ay sahnenin parçası gibi arayüzün arkasında durur (açıkta kalan yerinden dokunulur)
export function MoonCorner({ say, back }: { say: (text: string) => void; back?: boolean }) {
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
      <button type="button" className={'ncm' + (s.ocean ? ' sea' : '') + (back ? ' back' : '') + (s.night ? '' : ' off')} aria-label={`Ay: ${n[0]}`} tabIndex={s.night ? 0 : -1}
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
