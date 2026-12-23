// ÖZTUĞ'UN DENİZ YUVASI. Ağaç evle aynı akış: dışarıda onaylı okyanus sahnesinde deniz kabuğu ev ve
// yanında Orka; eve dokununca kapı açılır, kamera kapıya yaklaşır ve oda belirir. Eşyalar odada:
// canlılar ve baloncuklar suda süzülür, ötekiler raflarda ve kumda durur; dokununca adı söylenir.
import { useEffect, useMemo, useState } from 'react'
import type { CSSProperties, ReactNode } from 'react'
import { OkyanusSahnesi } from './OkyanusSahnesi'
import { evDis, evIc, hediye, DIS, IC, KE_CSS } from './kabukEv'
import { dayInk, nightInk } from './deniz'

export function KabukIkon({ size = 43 }: { size?: number }) {
  return <img src="/kids/kabuk-ev-ikon.webp" width={size} height={size} alt="" aria-hidden="true" draggable={false} style={{ display: 'block', objectFit: 'contain' }} />
}
// hediyenin kendi çizimi (yoksa eski resim)
export function HediyeResmi({ ad, src, cls }: { ad: string; src: string; cls?: string }) {
  const s = useMemo(() => hediye(ad, dayInk), [ad])
  return s ? <svg className={cls} viewBox="0 0 200 200" aria-hidden="true" dangerouslySetInnerHTML={{ __html: s }} /> : <img className={cls} src={src} alt="" draggable={false} />
}
const SUDA = new Set(['fish', 'squid', 'bubbles', 'tropical', 'orca', 'dolphin'])
// oda çiziminin birimiyle: [x, y (raftakinde taban, sudakinde orta), en]
const RAF: [number, number, number][] = [[190, 476, 104], [778, 372, 98], [298, 476, 100], [888, 372, 96], [804, 494, 96], [906, 494, 92], [306, 676, 108], [752, 668, 108]]
const SU: [number, number, number][] = [[384, 346, 118], [664, 318, 118], [668, 540, 104], [400, 236, 100], [640, 200, 96]]
interface Odul { img: string; name: string; en?: string }

function olcu() {
  const W = window.innerWidth, H = window.innerHeight, dar = W < H, s = Math.max(W / 750, H / 500)
  const eh = dar ? Math.min(W * 1.02, H * .56) : Math.min(H * .7, W * .5), ew = eh, zemin = H - (500 - (dar ? 446 : 462)) * s, mx = W * (dar ? .47 : .39)
  const left = mx - ew / 2, top = zemin - eh * DIS.zemin / DIS.h
  // kapının ortası: kamera buraya yaklaşır
  const fx = left + ew * DIS.kapiX / DIS.w, fy = top + eh * 500 / DIS.h
  const ust = W <= 640 ? 70 : 86, ow = Math.min(W * .97, (H - ust - 14) * IC.w / IC.h, 1150), oh = ow * IC.h / IC.w, oy = dar ? Math.max(ust, H * .46 - oh / 2) : ust + (H - ust - 14 - oh) / 2
  return { ev: { left, top, width: ew, height: eh }, fx, fy, tx: W / 2 - fx, ty: oy + oh / 2 - fy, z: 3, oda: { left: (W - ow) / 2, top: oy, width: ow, height: oh }, orka: dar ? { w: W * .32, x: W * .83, y: zemin - eh * .1 } : { w: Math.min(H * .25, W * .17), x: W * .72, y: zemin - eh * .6 } }
}
export function DenizYuvasi({ rewards, per, sel, onTap, img, speaker, pet, night, inside, opening, enter }: {
  rewards: Odul[]; per: number[]; sel: number | null; onTap: (i: number, en?: string) => void; img: (n: string) => string; speaker: ReactNode; night: boolean
  pet: (width: string, st: CSSProperties) => ReactNode; inside: boolean; opening: boolean; enter: () => void
}) {
  const [o, set] = useState(olcu)
  useEffect(() => { const on = () => set(olcu()); addEventListener('resize', on); return () => removeEventListener('resize', on) }, [])
  const dis = useMemo(() => evDis(night ? nightInk : dayInk, night), [night]), ic = useMemo(() => evIc(night, night ? nightInk : dayInk), [night])
  // içerideyken arkadaki deniz (perdenin altında) durur: tablette yük olmasın
  const [dur, setDur] = useState(false)
  useEffect(() => { if (!inside) { setDur(false); return undefined } const t = window.setTimeout(() => setDur(true), 1100); return () => window.clearTimeout(t) }, [inside])
  let k = 0, u = 0
  const X = (v: number) => `${v / IC.w * 100}%`, Y = (v: number) => `${v / IC.h * 100}%`
  return <>
    <style>{KE_CSS + DY_CSS}</style>
    <div className="kn-cam" style={{ transformOrigin: `${o.fx}px ${o.fy}px`, transform: inside ? `translate(${o.tx}px, ${o.ty}px) scale(${o.z})` : 'none' }}>
      <OkyanusSahnesi time={night ? 'gece' : 'gunduz'} calm={dur} yer="yuva" />
      <div className={'dy-ev' + (opening && !inside ? ' ke-acik' : '') + (inside ? ' ic' : '') + (dur ? ' dur' : '')} style={o.ev} role={inside ? undefined : 'button'} tabIndex={inside ? -1 : 0} aria-label={inside ? undefined : 'Deniz evinin içine gir'}
        onClick={inside ? undefined : enter} onKeyDown={inside ? undefined : e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter() } }}>
        <svg viewBox={`0 0 ${DIS.w} ${DIS.h}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: dis }} />
      </div>
      {!inside && pet(Math.round(o.orka.w) + 'px', { left: o.orka.x, top: o.orka.y, bottom: 'auto', transform: 'translate(-50%,-50%)' })}
    </div>
    {inside && <i className={'dy-tul' + (night ? ' gece' : '')} aria-hidden="true" />}
    {inside && <div className={'dy-oda' + (night ? ' gece' : '')} style={o.oda}>
      <svg className="dy-o" viewBox={`0 0 ${IC.w} ${IC.h}`} aria-hidden="true" dangerouslySetInnerHTML={{ __html: ic }} />
      {rewards.map((r, i) => {
        const n = per[i] ?? 0
        if (!n) return null
        const suda = SUDA.has(r.img), L = suda ? SU : RAF, [x, y, w] = L[(suda ? u++ : k++) % L.length]
        return (
          <button key={i} type="button" className={'dy-e' + (suda ? ' su' : '') + (sel === i ? ' sel' : '')} style={{ left: X(x), top: Y(y), width: X(w) }} onClick={() => onTap(i, r.en)} aria-label={`${r.name}${r.en ? ` – ${r.en}` : ''}`}>
            <span className="dy-s" style={suda ? { animationDelay: `-${i * 1.7}s` } : undefined}><HediyeResmi ad={r.img} src={img(r.img)} cls={sel === i ? 'kd-hop' : undefined} /></span>
            {n > 1 && <span className="kn-n">×{n}</span>}
            {sel === i && <span className="kn-lbl">{speaker}{r.en || r.name}</span>}
          </button>
        )
      })}
      {pet(X(214), { left: '50%', top: Y(462), bottom: 'auto', transform: 'translate(-50%,-50%)' })}
    </div>}
  </>
}
const DY_CSS = `
.dy-ev{position:absolute;z-index:3;cursor:pointer;-webkit-tap-highlight-color:transparent}.dy-ev.ic{cursor:default}
.dy-ev>svg{display:block;width:100%;height:100%;overflow:visible}
.kn{background:#0b5a70}.dy-tul{position:fixed;inset:0;z-index:1;background:rgba(6,66,86,.58);animation:knIn .5s .5s both}.dy-tul.gece{background:rgba(6,24,60,.5)}
.dy-oda{position:fixed;z-index:2;animation:knIn .45s .8s both}
.dy-o{position:absolute;inset:0;width:100%;height:100%;display:block}.dy-oda::before{content:"";position:absolute;inset:8% 3% -1%;border-radius:46%;box-shadow:0 14px 40px 6px rgba(6,40,60,.5)}.dy-ev.dur .ke-ot{animation:none}
.dy-e{position:absolute;z-index:3;padding:0;border:0;background:none;cursor:pointer;transform:translate(-50%,-97%)}
.dy-e.su{transform:translate(-50%,-50%)}.dy-e.sel{z-index:6}
.dy-s{position:relative;display:block}.dy-e img,.dy-e svg:not(.kn-lbl svg){display:block;width:100%;overflow:visible}
.dy-oda.gece .dy-s{filter:brightness(.88) saturate(.92)}
.dy-e.su .dy-s{animation:dySu 6.5s ease-in-out infinite}
@keyframes dySu{0%,100%{transform:translate(0,0) rotate(-3deg)}50%{transform:translate(5px,-8px) rotate(3deg)}}
.kn-cat.deniz{bottom:auto}.kn-cat.deniz .kn-cname{margin-top:2px;background:#1f6aa8}
@media (prefers-reduced-motion:reduce){.dy-e.su .dy-s,.dy-oda,.dy-tul{animation:none}}
`
