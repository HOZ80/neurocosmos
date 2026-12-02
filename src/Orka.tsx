// ═══════════════════════════════════════════════════════════════════════════
// ORKA – Öztuğ'un yavru orka maskotu (P45, 2 Aralık 2026)
// Hatice'nin 6 vektörü (Image Trace) parçalara bölündü: önden duran orka
// (gövde, iki yüzgeç, kuyruk + kapalı göz ve geniş gülüş yamaları), yandan
// yüzen (gövde, kuyruk, ön ve arka yüzgeç + kapalı göz yaması), yandan uyuyan
// (aynı kesimle, kendi resminden), sıçrayan (tek parça).
// Parçalar public/kids/orka/ altında; yerleri aşağıdaki ORKA_PARTS'ta
// (orka-set/parts/layout.json'dan; poz kutusunun pikseli). Bütün pozlar aynı
// ölçekte ve aynı ORTA noktada (su içinde süzüldüğü için zemin çizgisi yok).
// ═══════════════════════════════════════════════════════════════════════════
import { useCallback, useEffect, useRef, useState } from 'react'
import type { CSSProperties, ReactNode, RefObject } from 'react'

export type OrkaPose = 'on' | 'yuz' | 'uyu'
type Box = { x: number; y: number; w: number; h: number; pivot?: [number, number] }

const DIR = '/kids/orka/'
const ORKA_PARTS: Record<string, Box> = {
  on_kuyruk: { x: 135, y: 697, w: 301, h: 177, pivot: [292.5, 727.5] },
  on_yuzgec_sol: { x: 0, y: 416, w: 148, h: 170, pivot: [126, 467.5] },
  on_yuzgec_sag: { x: 436.5, y: 415.5, w: 152, h: 168, pivot: [459, 467.5] },
  on_govde: { x: 106, y: 0, w: 373, h: 733 },
  on_goz_kapali: { x: 119.5, y: 209, w: 350, h: 150 },
  on_agiz_gulen: { x: 140.5, y: 314, w: 304, h: 184 },
  yan_kuyruk: { x: 0, y: 275, w: 179, h: 240, pivot: [172.5, 357.5] },
  yan_yuzgec_arka: { x: 657.5, y: 422.5, w: 136, h: 146, pivot: [722.5, 452.5] },
  yan_govde: { x: 157.5, y: 0, w: 777, h: 510 },
  yan_yuzgec_on: { x: 493, y: 348.5, w: 189, h: 228, pivot: [634, 376] },
  yan_goz_kapali: { x: 703, y: 151.5, w: 134, h: 154 },
  uyu_kuyruk: { x: 0, y: 274.5, w: 179, h: 240, pivot: [172.5, 357.5] },
  uyu_yuzgec_arka: { x: 657.5, y: 422.5, w: 136, h: 147, pivot: [722.5, 452.5] },
  uyu_govde: { x: 157.5, y: 0, w: 777, h: 511 },
  uyu_yuzgec_on: { x: 492.5, y: 348.5, w: 190, h: 228, pivot: [634, 376] },
  sicra: { x: 0, y: 0, w: 698, h: 867 },
}
const POSES = {
  on: { w: 588, h: 874 },
  yuz: { w: 934, h: 577 },
  uyu: { w: 934, h: 577 },
  sicra: { w: 698, h: 867 },
} as const
type PoseKey = keyof typeof POSES
const FRONT = POSES.on
export const ORKA_RATIO = FRONT.w / FRONT.h   // önden duran orkanın en/boy oranı

const ORKA_CSS = `
.or{position:relative;flex:none;cursor:pointer;-webkit-tap-highlight-color:transparent}
.or-act{position:absolute;width:0;height:0}
.or-flip{position:absolute;left:0;top:0;width:0;height:0}
.or-act.flip .or-flip{transform:scaleX(-1)}
.or-pose{position:absolute;left:0;top:0;transform-origin:0 0;display:none}
.or-pose.on{display:block}
.or-bob{position:absolute;left:0;top:0;width:100%;height:100%}
.or-p{position:absolute;max-width:none;user-select:none;-webkit-user-drag:none;pointer-events:none}
.or-p.hide{visibility:hidden}
.or-on .or-bob{animation:orfloat 3.6s ease-in-out infinite}
@keyframes orfloat{0%,100%{transform:translateY(0) rotate(-1.5deg)}50%{transform:translateY(-26px) rotate(1.5deg)}}
.or .on_yuzgec_sol{animation:orpadL 2.2s ease-in-out infinite}
.or .on_yuzgec_sag{animation:orpadR 2.2s ease-in-out infinite}
@keyframes orpadL{0%,100%{transform:rotate(-7deg)}50%{transform:rotate(9deg)}}
@keyframes orpadR{0%,100%{transform:rotate(7deg)}50%{transform:rotate(-9deg)}}
.or .on_kuyruk{animation:ortailOn 1.8s ease-in-out infinite}
@keyframes ortailOn{0%,100%{transform:rotate(-4deg) scaleY(1)}50%{transform:rotate(4deg) scaleY(.93)}}
.or-on.happy .or-bob{animation:orjoy .7s ease-out}
@keyframes orjoy{0%{transform:none}30%{transform:translateY(-60px) rotate(-6deg) scale(1.04)}60%{transform:translateY(-20px) rotate(5deg)}100%{transform:none}}
.or-on.happy .on_yuzgec_sol{animation:orflapL .35s ease-in-out 2}
.or-on.happy .on_yuzgec_sag{animation:orflapR .35s ease-in-out 2}
@keyframes orflapL{50%{transform:rotate(-16deg)}}
@keyframes orflapR{50%{transform:rotate(16deg)}}
.or-on.crouch .or-bob{transform:scaleY(.9) scaleX(1.04);animation:none;transition:transform .16s}
.or .yan_kuyruk{animation:orbeat .9s ease-in-out infinite}
@keyframes orbeat{0%,100%{transform:rotate(-10deg)}50%{transform:rotate(10deg)}}
.or .yan_yuzgec_on{animation:orpadS 1.8s ease-in-out infinite}
@keyframes orpadS{0%,100%{transform:rotate(-4deg)}50%{transform:rotate(6deg)}}
.or .yan_yuzgec_arka{animation:orpadS2 1.8s ease-in-out infinite}
@keyframes orpadS2{0%,100%{transform:rotate(5deg)}50%{transform:rotate(-6deg)}}
.or-yuz .or-bob{animation:orswim .9s ease-in-out infinite}
@keyframes orswim{0%,100%{transform:translateY(0) rotate(-1.2deg)}50%{transform:translateY(-10px) rotate(1.2deg)}}
.or .uyu_kuyruk{animation:orbeat 3.4s ease-in-out infinite}
.or .uyu_yuzgec_on{animation:orpadS 4.4s ease-in-out infinite}
.or .uyu_yuzgec_arka{animation:orpadS2 4.4s ease-in-out infinite}
.or-uyu .or-bob{animation:ordrift 5s ease-in-out infinite}
@keyframes ordrift{0%,100%{transform:translateY(0) rotate(-2deg)}50%{transform:translateY(18px) rotate(1deg)}}
.or-z{position:absolute;font:800 90px/1 system-ui,sans-serif;color:#fff;opacity:0;animation:orzz 3.6s ease-out infinite;text-shadow:0 2px 8px rgba(0,60,90,.4);pointer-events:none}
@keyframes orzz{0%{opacity:0;transform:translate(0,0) scale(.6)}20%{opacity:.95}100%{opacity:0;transform:translate(70px,-140px) scale(1.25)}}
.or-bub{position:absolute;border-radius:50%;border:2px solid rgba(255,255,255,.8);background:radial-gradient(circle at 35% 35%,rgba(255,255,255,.75),rgba(255,255,255,.1) 60%);pointer-events:none;animation:orrise 2.8s ease-out forwards}
@keyframes orrise{0%{transform:translate(0,0) scale(.6);opacity:0}15%{opacity:1}100%{transform:translate(var(--dx,10px),var(--dy,-140px)) scale(1);opacity:0}}
.or-drop{position:absolute;width:9px;height:13px;border-radius:50% 50% 50% 50%/60% 60% 40% 40%;background:#E8FAFF;box-shadow:0 0 5px rgba(255,255,255,.8);pointer-events:none}
.or-ring{position:absolute;height:18px;border-radius:50%;border:3px solid rgba(255,255,255,.85);pointer-events:none}
@media (prefers-reduced-motion:reduce){.or *{animation-duration:.01ms!important;animation-iteration-count:1!important}}
`
function useOrkaStyle() {
  useEffect(() => {
    if (document.getElementById('orka-css')) return
    const el = document.createElement('style')
    el.id = 'orka-css'
    el.textContent = ORKA_CSS
    document.head.appendChild(el)
  }, [])
}

function Part({ n, cls = '' }: { n: string; cls?: string }) {
  const d = ORKA_PARTS[n]
  const st: CSSProperties = { left: d.x, top: d.y, width: d.w, height: d.h }
  if (d.pivot) st.transformOrigin = `${(d.pivot[0] - d.x).toFixed(1)}px ${(d.pivot[1] - d.y).toFixed(1)}px`
  return <img className={`or-p ${n} ${cls}`} src={`${DIR}${n}.webp`} style={st} alt="" draggable={false} />
}

// Kısa, ince "ıık" sesi (tarayıcının ses motoru; dosya yok). Dokunuşla çağrılır.
let ac: AudioContext | null = null
export function orkaSqueak() {
  try {
    const W = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }
    const Ctor = W.AudioContext || W.webkitAudioContext
    if (!Ctor) return
    ac = ac || new Ctor()
    const t = ac.currentTime
    ;[0, 0.17].forEach((d, i) => {
      const o = ac!.createOscillator(), g = ac!.createGain()
      o.type = 'sine'
      o.frequency.setValueAtTime(1300 + i * 250, t + d)
      o.frequency.exponentialRampToValueAtTime(2600 + i * 300, t + d + 0.09)
      o.frequency.exponentialRampToValueAtTime(1700, t + d + 0.14)
      g.gain.setValueAtTime(0.0001, t + d)
      g.gain.exponentialRampToValueAtTime(0.16, t + d + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.15)
      o.connect(g); g.connect(ac!.destination); o.start(t + d); o.stop(t + d + 0.16)
    })
  } catch { /* ses yoksa sessiz */ }
}

export interface OrkaProps {
  size: number          // önden duran orkanın ekrandaki boyu (px); bileşenin kutusu
  pose: OrkaPose        // temel hâl: önden süzülür / yandan yüzer / yandan uyur
  flip?: boolean        // yüzerken sola dönük
  hop?: number          // değişince: geniş güler, zıplar, yüzgeç çırpar
  jump?: number         // değişince: çömelip sıçrar (su damlaları + halka)
  onTap?: () => void
  label?: string
  children?: ReactNode
  style?: CSSProperties
}

// Parçalı, canlı orka. Önden dururken kendi kendine süzülür, yüzgeç ve kuyruk
// oynatır, göz kırpar, arada başından kabarcık çıkarır. Yüzerken kuyruk çırpar,
// arada göz kırpar. Uyurken gözü kapalı, yavaş süzülür, z harfleri ve kabarcık.
export function OrkaRig({ size, pose, flip = false, hop = 0, jump = 0, onTap, label = 'Orka', children, style }: OrkaProps) {
  useOrkaStyle()
  const k = size / FRONT.h
  const W = FRONT.w * k
  const [air, setAir] = useState(false)
  const [eye, setEye] = useState(false)
  const [smile, setSmile] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const act = useRef<HTMLDivElement>(null)
  const front = useRef<HTMLDivElement>(null)
  const jumpRef = useRef<HTMLDivElement>(null)
  const timers = useRef<number[]>([])
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  useEffect(() => () => { timers.current.forEach(t => window.clearTimeout(t)) }, [])
  const busy = useRef(false)
  const shown: PoseKey = air ? 'sicra' : pose
  const shownRef = useRef(shown)
  shownRef.current = shown
  const kRef = useRef(k)
  kRef.current = k

  // Kabarcık (kutuya göre: x, y kutunun içinde; yukarı yükselir)
  const puff = useCallback((n: number, x: number, y: number) => {
    const el = box.current
    if (!el) return
    const kk = kRef.current
    for (let i = 0; i < n; i++) {
      const s = document.createElement('span')
      s.className = 'or-bub'
      const r = (14 + Math.random() * 18) * kk * 1.6
      s.style.cssText = `left:${x + (Math.random() - 0.5) * 30 * kk}px;top:${y}px;width:${r}px;height:${r}px;animation-delay:${i * 0.14}s;--dx:${(Math.random() - 0.5) * 60 * kk}px;--dy:${-260 * kk - 30}px`
      el.appendChild(s)
      later(() => s.remove(), 3400 + i * 140)
    }
  }, [later])
  const splash = useCallback(() => {
    const el = box.current
    if (!el) return
    const kk = kRef.current
    const x = (FRONT.w * kk) / 2, y = FRONT.h * kk * 0.92
    for (let i = 0; i < 10; i++) {
      const d = document.createElement('span')
      d.className = 'or-drop'
      d.style.left = `${x}px`; d.style.top = `${y}px`
      el.appendChild(d)
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.2, v = (180 + Math.random() * 180) * kk
      try {
        d.animate([{ transform: 'translate(0,0) scale(1)', opacity: 1 }, { transform: `translate(${Math.cos(a) * v}px,${Math.sin(a) * v + 200 * kk}px) scale(.5)`, opacity: 0 }], { duration: 900 + Math.random() * 300, easing: 'cubic-bezier(.2,.6,.5,1)' })
      } catch { /* yok */ }
      later(() => d.remove(), 1300)
    }
    const r = document.createElement('span')
    r.className = 'or-ring'
    const rw = 260 * kk
    r.style.cssText = `left:${x - rw / 2}px;top:${y - 9}px;width:${rw}px`
    el.appendChild(r)
    try { r.animate([{ transform: 'scale(.4)', opacity: 1 }, { transform: 'scale(2.2)', opacity: 0 }], { duration: 800, easing: 'ease-out' }) } catch { /* yok */ }
    later(() => r.remove(), 850)
  }, [later])

  // Göz kırpma (önden ve yüzerken) + başından ara sıra kabarcık
  useEffect(() => {
    let alive = true
    const blink = () => {
      if (!alive) return
      const s = shownRef.current
      if ((s === 'on' || s === 'yuz') && !busy.current) {
        setEye(true); later(() => setEye(false), 150)
        if (Math.random() < 0.3) later(() => { setEye(true); later(() => setEye(false), 150) }, 280)
      }
      later(blink, 2600 + Math.random() * 2600)
    }
    const blow = () => {
      if (!alive) return
      const s = shownRef.current, kk = kRef.current
      if (s === 'on' && !busy.current) puff(2, (FRONT.w * kk) / 2, FRONT.h * kk * 0.12)
      if (s === 'uyu') puff(2, (FRONT.w * kk) / 2 + 300 * kk, FRONT.h * kk * 0.4)
      later(blow, 3800 + Math.random() * 3200)
    }
    later(blink, 1800 + Math.random() * 1500)
    later(blow, 2500 + Math.random() * 2500)
    return () => { alive = false }
  }, [later, puff])

  const seen = useRef({ hop, jump })   // yalnızca değer DEĞİŞİNCE oynar
  // Sevinç: geniş gülüş, zıplama, yüzgeç çırpma, kabarcık
  useEffect(() => {
    if (!hop || hop === seen.current.hop) return
    seen.current.hop = hop
    if (busy.current || shownRef.current !== 'on') return
    const el = front.current
    if (el) { el.classList.remove('happy'); void el.offsetWidth; el.classList.add('happy'); later(() => el.classList.remove('happy'), 760) }
    setSmile(true); later(() => setSmile(false), 900)
    puff(4, (FRONT.w * kRef.current) / 2, FRONT.h * kRef.current * 0.1)
  }, [hop, later, puff])
  // Sıçrama: çömel → sıçrayan resim, kavis → önden duruşa dön
  useEffect(() => {
    if (!jump || jump === seen.current.jump) return
    seen.current.jump = jump
    if (busy.current) return
    busy.current = true
    front.current?.classList.add('crouch'); setSmile(true)
    later(() => {
      front.current?.classList.remove('crouch'); setSmile(false); setAir(true); splash()
      const up = 326 * kRef.current
      try {
        act.current?.animate([{ transform: 'translateY(0)' }, { transform: `translateY(${-up}px)`, offset: 0.5 }, { transform: 'translateY(0)' }], { duration: 1000, easing: 'cubic-bezier(.3,.7,.4,1)' })
        const z = jumpRef.current
        if (z) { const t = z.style.transform; z.animate([{ transform: `${t} rotate(-8deg)` }, { transform: `${t} rotate(4deg)`, offset: 0.5 }, { transform: `${t} rotate(-2deg)` }], { duration: 1000 }) }
      } catch { /* animasyon yoksa yalnızca poz değişir */ }
      later(() => { setAir(false); splash(); busy.current = false }, 1000)
    }, 180)
  }, [jump, later, splash])

  const poseDiv = (key: PoseKey, ref: RefObject<HTMLDivElement | null> | null, inner: ReactNode) => {
    const p = POSES[key]
    return (
      <div ref={ref ?? undefined} className={`or-pose or-${key}${shown === key ? ' on' : ''}`}
        style={{ width: p.w, height: p.h, transform: `scale(${k}) translate(${-p.w / 2}px,${-p.h / 2}px)` }}>
        <div className="or-bob" style={{ transformOrigin: `${p.w / 2}px ${p.h / 2}px` }}>{inner}</div>
      </div>
    )
  }
  return (
    <div ref={box} className="or" role={onTap ? 'button' : undefined} tabIndex={onTap ? 0 : undefined} aria-label={label}
      onClick={onTap ? e => { e.stopPropagation(); onTap() } : undefined}
      onKeyDown={onTap ? e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTap() } } : undefined}
      style={{ width: W, height: size, ...style }}>
      <div ref={act} className={`or-act${flip ? ' flip' : ''}`} style={{ left: W / 2, top: size / 2 }}>
        <div className="or-flip">
          {poseDiv('on', front, <>
            <Part n="on_kuyruk" />
            <Part n="on_yuzgec_sol" />
            <Part n="on_yuzgec_sag" />
            <Part n="on_govde" />
            <Part n="on_goz_kapali" cls={eye ? '' : 'hide'} />
            <Part n="on_agiz_gulen" cls={smile ? '' : 'hide'} />
          </>)}
          {poseDiv('yuz', null, <>
            <Part n="yan_yuzgec_arka" />
            <Part n="yan_govde" />
            <Part n="yan_kuyruk" />
            <Part n="yan_yuzgec_on" />
            <Part n="yan_goz_kapali" cls={eye && shown === 'yuz' ? '' : 'hide'} />
          </>)}
          {poseDiv('uyu', null, <>
            <Part n="uyu_yuzgec_arka" />
            <Part n="uyu_govde" />
            <Part n="uyu_kuyruk" />
            <Part n="uyu_yuzgec_on" />
            {shown === 'uyu' && <>
              <span className="or-z" style={{ left: 800, top: 60 }}>z</span>
              <span className="or-z" style={{ left: 860, top: 0, animationDelay: '1.2s' }}>z</span>
              <span className="or-z" style={{ left: 920, top: -60, animationDelay: '2.4s' }}>Z</span>
            </>}
          </>)}
          {poseDiv('sicra', jumpRef, <Part n="sicra" />)}
        </div>
      </div>
      {children}
    </div>
  )
}
