// ═══════════════════════════════════════════════════════════════════════════
// LUNA – Ömür'ün kedi maskotu (P44, 2 Aralık 2026)
// Hatice'nin boyalı Gemini kedisi (Image Trace) parçalara bölündü:
// oturan (kuyruk, gövde, iki kulak, kafa + yarı göz ve açık ağız yamaları),
// yürüyen (4 bacak, kuyruk, gövde), tek parça uzanan, zıplayan, uyuyan.
// Parçalar public/kids/luna/ altında; yerleri aşağıdaki LUNA_PARTS'ta
// (luna-set/parts/layout.json'dan; poz kutusunun pikseli).
// Bütün pozlar aynı ölçekte: kedi her pozda aynı boyda görünür.
// ═══════════════════════════════════════════════════════════════════════════
import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode, RefCallback, RefObject } from 'react'

export type LunaPose = 'otur' | 'yuru' | 'uzan' | 'uyu'
type Box = { x: number; y: number; w: number; h: number; pivot?: [number, number] }

const DIR = '/kids/luna/'
const LUNA_PARTS: Record<string, Box> = {
  sit_kuyruk: { x: 0, y: 662, w: 303, h: 142, pivot: [255, 745] },
  sit_govde: { x: 230, y: 276, w: 532, h: 584, pivot: [525, 850] },
  sit_kulak_sol: { x: 336, y: 23.5, w: 152, h: 137, pivot: [400, 130] },
  sit_kulak_sag: { x: 581.5, y: 0, w: 173, h: 185, pivot: [680, 125] },
  sit_kafa: { x: 323.5, y: 35, w: 442, h: 390, pivot: [550, 415] },
  sit_goz_yari: { x: 373.5, y: 123.5, w: 361, h: 184 },
  sit_agiz_acik: { x: 436.5, y: 258.5, w: 252, h: 188 },
  walk_kuyruk: { x: 0, y: 0, w: 168, h: 338, pivot: [102.6, 302.4] },
  walk_bacak1: { x: 37.3, y: 612.9, w: 171, h: 218, pivot: [120.2, 653.4] },
  walk_bacak2: { x: 227.3, y: 612.9, w: 237, h: 192, pivot: [306.7, 653.4] },
  walk_bacak3: { x: 489.8, y: 612.9, w: 214, h: 237, pivot: [570, 653.4] },
  walk_bacak4: { x: 673.9, y: 612.9, w: 197, h: 207, pivot: [764.6, 653.4] },
  walk_govde: { x: 44.8, y: 45.9, w: 899, h: 636 },
  uzan: { x: 0, y: 0, w: 793, h: 827 },
  zipla: { x: 0, y: 0, w: 892, h: 883 },
  uyu: { x: 0, y: 0, w: 923, h: 678 },
}
// Poz kutuları: w, h ve zemindeki dayanak noktası (ax). Oturan kedinin kutusu
// bileşenin kutusudur; öteki pozlar aynı dayanak noktasına oturur.
const POSES = {
  otur: { w: 765, h: 860, ax: 545 },
  yuru: { w: 943, h: 850, ax: 470 },
  zipla: { w: 892, h: 883, ax: 450 },
  uzan: { w: 793, h: 827, ax: 430 },
  uyu: { w: 923, h: 678, ax: 470 },
} as const
type PoseKey = keyof typeof POSES
const SIT = POSES.otur
export const LUNA_RATIO = SIT.w / SIT.h   // oturan kedinin en/boy oranı
const HEAD_PIVOT = LUNA_PARTS.sit_kafa.pivot as [number, number]
const SHADOW: Record<PoseKey, number> = { otur: 650, yuru: 780, zipla: 520, uzan: 740, uyu: 830 }

const LUNA_CSS = `
.lr{position:relative;flex:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
.lr-sh{position:absolute;bottom:0;border-radius:50%;background:radial-gradient(closest-side,rgba(30,45,25,.34),rgba(30,45,25,0));transform:translate(-50%,45%);pointer-events:none;transition:width .35s}
.lr-act{position:absolute;width:0;height:0}
.lr-act.flip{transform:scaleX(-1)}
.lr-pose{position:absolute;left:0;top:0;transform-origin:0 0;display:none}
.lr-pose.on{display:block}
.lr-bob,.lr-grp{position:absolute;left:0;top:0;width:100%;height:100%}
.lr-p{position:absolute;max-width:none;user-select:none;-webkit-user-drag:none;pointer-events:none}
.lr-p.hide{visibility:hidden}
.lr .sit_kuyruk{animation:lrwag 2.8s ease-in-out infinite}
@keyframes lrwag{0%,100%{transform:rotate(-2deg)}50%{transform:rotate(7deg)}}
.lr .sit_govde{animation:lrbreathe 3.4s ease-in-out infinite}
@keyframes lrbreathe{0%,100%{transform:scaleY(1)}50%{transform:scaleY(1.012)}}
.lr .lr-head{animation:lrhead 6.8s ease-in-out infinite}
@keyframes lrhead{0%,100%{transform:translateY(0) rotate(0)}25%{transform:translateY(-4px) rotate(-2deg)}50%{transform:translateY(-6px) rotate(0)}75%{transform:translateY(-4px) rotate(2deg)}}
.lr-act.twL .sit_kulak_sol{animation:lrtwL .45s ease-in-out}
.lr-act.twR .sit_kulak_sag{animation:lrtwR .45s ease-in-out}
/* Kulaklar İÇE doğru oynar (16 Aralık): dışa dönünce kulak parçasının iç kenarındaki
   kesik başın üstünde çizgi gibi görünüyordu; içe dönünce o kenar başın arkasında kalır. */
@keyframes lrtwL{40%{transform:rotate(10deg)}}
@keyframes lrtwR{40%{transform:rotate(-10deg)}}
.lr-pose.hop .lr-bob{animation:lrhop .6s ease-out}
@keyframes lrhop{0%{transform:none}25%{transform:scaleY(.93)}55%{transform:translateY(-70px) scaleY(1.04)}85%{transform:translateY(0) scaleY(.95)}100%{transform:none}}
.lr-pose.crouch .lr-bob{transform:scaleY(.9) scaleX(1.03);transition:transform .14s}
.lr-pose.land .lr-bob{animation:lrland .3s ease-out}
@keyframes lrland{0%{transform:scaleY(.88) scaleX(1.05)}100%{transform:none}}
.lr-act.walking .leg{animation:lrstep .56s ease-in-out infinite}
.lr-act.walking .walk_bacak2,.lr-act.walking .walk_bacak4{animation-delay:-.28s}
@keyframes lrstep{0%,100%{transform:rotate(-13deg)}50%{transform:rotate(13deg)}}
.lr-act.walking .lr-yuru .lr-bob{animation:lrwalkbob .28s ease-in-out infinite}
@keyframes lrwalkbob{0%,100%{transform:translateY(0)}50%{transform:translateY(-12px)}}
.lr .walk_kuyruk{animation:lrwag2 1.1s ease-in-out infinite}
@keyframes lrwag2{0%,100%{transform:rotate(-5deg)}50%{transform:rotate(6deg)}}
.lr-uzan .lr-bob{animation:lrbreathe2 3.6s ease-in-out infinite}
.lr-uyu .lr-bob{animation:lrbreathe3 4.4s ease-in-out infinite}
@keyframes lrbreathe2{0%,100%{transform:scaleY(1)}50%{transform:scaleY(1.015)}}
@keyframes lrbreathe3{0%,100%{transform:scale(1,1)}50%{transform:scale(1.012,1.03)}}
.lr-z{position:absolute;font:800 84px/1 system-ui,sans-serif;color:#6A7FA8;opacity:0;animation:lrzz 3.6s ease-out infinite;pointer-events:none}
@keyframes lrzz{0%{opacity:0;transform:translate(0,0) scale(.6)}20%{opacity:.9}100%{opacity:0;transform:translate(60px,-120px) scale(1.25)}}
@media (prefers-reduced-motion:reduce){.lr *{animation-duration:.01ms!important;animation-iteration-count:1!important}}
`
// Stil sayfaya bir kez eklenir ve kalır (aynı anda iki Luna olabilir: harita + kutlama)
function useLunaStyle() {
  useEffect(() => {
    if (document.getElementById('luna-css')) return
    const el = document.createElement('style')
    el.id = 'luna-css'
    el.textContent = LUNA_CSS
    document.head.appendChild(el)
  }, [])
}

function Part({ n, cls = '' }: { n: string; cls?: string }) {
  const d = LUNA_PARTS[n]
  const st: CSSProperties = { left: d.x, top: d.y, width: d.w, height: d.h }
  if (d.pivot) st.transformOrigin = `${(d.pivot[0] - d.x).toFixed(1)}px ${(d.pivot[1] - d.y).toFixed(1)}px`
  return <img className={`lr-p ${n} ${cls}`} src={`${DIR}${n}.webp`} style={st} alt="" draggable={false} />
}

// "Meow!" – tarayıcının sesiyle, ince ve kısa
export function lunaMeow() {
  try {
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance('Meow!')
    u.lang = 'en-US'; u.pitch = 1.9; u.rate = 0.9
    window.speechSynthesis.speak(u)
  } catch { /* konuşma sentezi yoksa sessiz */ }
}

export interface LunaProps {
  size: number          // oturan kedinin ekrandaki boyu (px); bileşenin kutusu
  pose: LunaPose        // temel hâl
  flip?: boolean        // yürürken sola dönük
  hop?: number          // değişince: sevinip hafifçe zıplar
  meow?: number         // değişince: ağzını açar (miyav)
  jump?: number         // değişince: çömelip zıplar (kutlama)
  onTap?: () => void
  label?: string
  children?: ReactNode  // kedinin üstündeki balon, kalp vb.
  style?: CSSProperties
}

// Parçalı, canlı Luna. Oturan hâlde kendi kendine nefes alır, kafasını eğer,
// kuyruk sallar, göz kırpar (yarı kapalı göz), kulak oynatır.
export function LunaRig({ size, pose, flip = false, hop = 0, meow = 0, jump = 0, onTap, label = 'Luna', children, style }: LunaProps) {
  useLunaStyle()
  const k = size / SIT.h
  const [air, setAir] = useState(false)      // zıplamanın havadaki kısmı
  const [eye, setEye] = useState(false)
  const [mouth, setMouth] = useState(false)
  const [ear, setEar] = useState<'' | 'twL' | 'twR'>('')
  const act = useRef<HTMLDivElement>(null)
  const sit = useRef<HTMLDivElement>(null)
  const zip = useRef<HTMLDivElement>(null)
  const shadow = useRef<HTMLSpanElement>(null)
  const timers = useRef<number[]>([])
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  useEffect(() => () => { timers.current.forEach(t => window.clearTimeout(t)) }, [])
  const busy = useRef(false)
  const shown: PoseKey = air ? 'zipla' : pose
  const sitting = shown === 'otur'
  const sittingRef = useRef(sitting)
  sittingRef.current = sitting

  const restart = (el: HTMLElement | null, c: string) => {
    if (!el) return
    el.classList.remove(c); void el.offsetWidth; el.classList.add(c)
  }
  // Göz kırpma (2,6–5,2 sn'de bir) ve kulak (4,5–9 sn'de bir)
  useEffect(() => {
    let alive = true
    const blink = () => {
      if (!alive) return
      if (sittingRef.current && !busy.current) {
        setEye(true); later(() => setEye(false), 150)
        if (Math.random() < 0.3) later(() => { setEye(true); later(() => setEye(false), 150) }, 280)
      }
      later(blink, 2600 + Math.random() * 2600)
    }
    const twitch = () => {
      if (!alive) return
      if (sittingRef.current) { const c = Math.random() < 0.5 ? 'twL' : 'twR'; setEar(c); later(() => setEar(''), 480) }
      later(twitch, 4500 + Math.random() * 4500)
    }
    later(blink, 1800 + Math.random() * 1500)
    later(twitch, 3500 + Math.random() * 3000)
    return () => { alive = false }
  }, [later])

  // Sevinç: ağız açılır, küçük zıplama
  const seen = useRef({ hop, meow, jump })   // yalnızca değer DEĞİŞİNCE oynar
  useEffect(() => {
    if (!hop || hop === seen.current.hop) return
    seen.current.hop = hop
    if (busy.current) return
    restart(sit.current, 'hop')
    setMouth(true); later(() => setMouth(false), 600)
  }, [hop, later])
  // Miyav: ağız 700 ms açık
  useEffect(() => {
    if (!meow || meow === seen.current.meow) return
    seen.current.meow = meow
    setMouth(true); later(() => setMouth(false), 700)
  }, [meow, later])
  // Zıplama: çömel → zıplama pozu, yay çizerek → oturup yaylan
  useEffect(() => {
    if (!jump || jump === seen.current.jump) return
    seen.current.jump = jump
    if (busy.current) return
    busy.current = true
    sit.current?.classList.add('crouch'); setMouth(true)
    later(() => {
      sit.current?.classList.remove('crouch'); setMouth(false); setAir(true)
      const up = 370 * k
      try {
        act.current?.animate([{ transform: `translateY(0)${flip ? ' scaleX(-1)' : ''}` }, { transform: `translateY(${-up}px)${flip ? ' scaleX(-1)' : ''}`, offset: 0.5 }, { transform: `translateY(0)${flip ? ' scaleX(-1)' : ''}` }], { duration: 900, easing: 'cubic-bezier(.3,.7,.4,1)' })
        shadow.current?.animate([{ transform: 'translate(-50%,45%) scale(1)', opacity: 1 }, { transform: 'translate(-50%,45%) scale(.55)', opacity: 0.45, offset: 0.5 }, { transform: 'translate(-50%,45%) scale(1)', opacity: 1 }], { duration: 900 })
        const z = zip.current
        if (z) { const t = z.style.transform; z.animate([{ transform: `${t} rotate(0deg)` }, { transform: `${t} rotate(-4deg)`, offset: 0.5 }, { transform: `${t} rotate(0deg)` }], { duration: 900 }) }
      } catch { /* animasyon yoksa yalnızca poz değişir */ }
      later(() => { setAir(false); restart(sit.current, 'land'); busy.current = false }, 900)
    }, 170)
  }, [jump, k, flip, later])

  const poseDiv = (key: PoseKey, ref: RefObject<HTMLDivElement | null> | null, inner: ReactNode) => {
    const p = POSES[key]
    return (
      <div ref={ref ?? undefined} className={`lr-pose lr-${key}${shown === key ? ' on' : ''}`}
        style={{ width: p.w, height: p.h, transform: `scale(${k}) translate(${-p.ax}px,${-p.h}px)` }}>
        <div className="lr-bob" style={{ transformOrigin: `${p.ax}px ${p.h}px` }}>{inner}</div>
      </div>
    )
  }
  const sw = SHADOW[shown] * k
  return (
    <div className="lr" role={onTap ? 'button' : undefined} tabIndex={onTap ? 0 : undefined} aria-label={label}
      onClick={onTap ? e => { e.stopPropagation(); onTap() } : undefined}
      onKeyDown={onTap ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap() } } : undefined}
      style={{ width: SIT.w * k, height: size, ...style }}>
      <span ref={shadow} className="lr-sh" style={{ left: SIT.ax * k, width: sw, height: sw * 0.12 }} />
      <div ref={act} className={`lr-act${flip ? ' flip' : ''}${pose === 'yuru' ? ' walking' : ''}${ear ? ` ${ear}` : ''}`} style={{ left: SIT.ax * k, top: size }}>
        {poseDiv('otur', sit, <>
          <Part n="sit_kuyruk" />
          <Part n="sit_govde" />
          <div className="lr-grp lr-head" style={{ transformOrigin: `${HEAD_PIVOT[0]}px ${HEAD_PIVOT[1]}px` }}>
            <Part n="sit_kulak_sol" />
            <Part n="sit_kulak_sag" />
            <Part n="sit_kafa" />
            <Part n="sit_goz_yari" cls={eye ? '' : 'hide'} />
            <Part n="sit_agiz_acik" cls={mouth ? '' : 'hide'} />
          </div>
        </>)}
        {poseDiv('yuru', null, <>
          <Part n="walk_kuyruk" />
          {['walk_bacak1', 'walk_bacak2', 'walk_bacak3', 'walk_bacak4'].map(n => <Part key={n} n={n} cls="leg" />)}
          <Part n="walk_govde" />
        </>)}
        {poseDiv('zipla', zip, <Part n="zipla" />)}
        {poseDiv('uzan', null, <Part n="uzan" />)}
        {poseDiv('uyu', null, <>
          <Part n="uyu" />
          {shown === 'uyu' && <>
            <span className="lr-z" style={{ left: 640, top: 90 }}>z</span>
            <span className="lr-z" style={{ left: 700, top: 40, animationDelay: '1.2s' }}>z</span>
            <span className="lr-z" style={{ left: 760, top: -10, animationDelay: '2.4s' }}>Z</span>
          </>}
        </>)}
      </div>
      {children}
    </div>
  )
}

// Bir kutunun genişliğini izler (yuvada kedinin boyu odaya göre)
export function useBoxWidth<T extends HTMLElement>(): [number, RefCallback<T>] {
  const [w, setW] = useState(0)
  const ro = useRef<ResizeObserver | null>(null)
  const ref = useCallback((el: T | null) => {
    ro.current?.disconnect()
    if (!el) return
    setW(el.clientWidth)
    if (typeof ResizeObserver !== 'undefined') {
      ro.current = new ResizeObserver(() => setW(el.clientWidth))
      ro.current.observe(el)
    }
  }, [])
  useEffect(() => () => ro.current?.disconnect(), [])
  return [w, ref]
}

// Öğretmen önizlemesi: maskotun bütün hâllerini denemek için küçük çubuk
// (yalnızca önizlemede; çocuk hiç görmez). Luna ve orka ortak kullanır.
export function RigPreviewBar<C extends string>({ on, name, items, active, onCmd, style }: { on: boolean; name: string; items: { k: C; label: string; state?: boolean }[]; active: C; onCmd: (c: C) => void; style?: CSSProperties }) {
  if (!on) return null
  return (
    <div role="group" aria-label={`Öğretmen önizlemesi: ${name} hâlleri`} onClick={e => e.stopPropagation()}
      style={{ position: 'fixed', zIndex: 40, left: '50%', transform: 'translateX(-50%)', display: 'flex', flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center', gap: 6, padding: '6px 10px', borderRadius: 16, border: '2px dashed #e08a2c', background: 'rgba(255,250,236,.94)', boxShadow: '0 8px 18px rgba(30,40,25,.25)', fontFamily: "'Nunito',system-ui,sans-serif", maxWidth: 'calc(100vw - 20px)', ...style }}>
      <span style={{ fontSize: 12, fontWeight: 800, color: '#8a5a1c' }}>Önizleme · {name}:</span>
      {items.map(it => {
        const sel = !!it.state && it.k === active
        return (
          <button key={it.k} type="button" onClick={() => onCmd(it.k)} aria-pressed={it.state ? sel : undefined}
            style={{ border: 0, borderRadius: 10, padding: '6px 10px', fontSize: 13, fontWeight: 800, cursor: 'pointer', background: sel ? '#e08a2c' : '#4f7a3a', color: '#fff' }}>{it.label}</button>
        )
      })}
    </div>
  )
}
