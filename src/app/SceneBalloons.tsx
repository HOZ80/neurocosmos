// Konuşma balonları katmanı. Kitaplık okuyucusu ve çocuk Sahne kartı bunu
// ortak kullanır; mantık tek yerde durur.
//
// Katman, resmin sahnede gerçekten göründüğü dikdörtgene oturur (telefonda
// sahne daha yayvan, resim ortada), böylece x/y yüzdeleri her ekranda resmin
// aynı noktasına düşer. Balon, cümlesi ilk kez okunmaya başlayınca patlayarak
// çıkar ve sahne/sayfa değişene kadar kalır.
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { matchBalloon, tokenize } from '../readerData'

export type TailDir = 'sol-alt' | 'sag-alt' | 'sol-ust' | 'sag-ust'

// Katmanın ihtiyaç duyduğu alanlar. Okuyucunun kendi balon satırı bu biçime
// uyar (fazladan alanları olması sorun değil).
export interface BalloonItem {
  sentence: number // 1'den başlar
  text: string
  x: number // kuyruğun ucu: soldan yüzde (0-100)
  y: number // kuyruğun ucu: yukarıdan yüzde (0-100)
  tail: TailDir
}

const BL_PUFF: [number, number][] = [[-1, -1], [1, -1.2], [1.3, 0.2], [-1.3, 0.3], [0, -1.5], [0.6, 1]]

export function SceneBalloons({ items, sentences, reached, active, wordMode, aspect }: {
  items: BalloonItem[]
  sentences: string[]
  reached: { si: number; wi: number } // okunmaya başlanmış en ileri cümle ve kelime
  active: { si: number; wi: number }
  wordMode: boolean
  aspect: number
}) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const [box, setBox] = useState({ w: 0, h: 0 })
  useLayoutEffect(() => {
    const el = wrapRef.current?.parentElement
    if (!el) return
    const read = () => setBox(b => (b.w === el.clientWidth && b.h === el.clientHeight ? b : { w: el.clientWidth, h: el.clientHeight }))
    read()
    if (typeof ResizeObserver === 'undefined') { window.addEventListener('resize', read); return () => window.removeEventListener('resize', read) }
    const ro = new ResizeObserver(read)
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  // Resmin sahnedeki gerçek yeri (object-fit: contain)
  const a = aspect > 0 ? aspect : 4 / 3
  let iw = box.w, ih = box.w / a
  if (ih > box.h) { ih = box.h; iw = box.h * a }
  const il = (box.w - iw) / 2, it = (box.h - ih) / 2
  const maps = useMemo(() => items.map(b => matchBalloon(b.text, sentences[b.sentence - 1] || '')), [items, sentences])

  // Yerleşim: kuyruğun ucu tablodaki x/y noktasına gelir, balon resmin içinde kalır
  const layerRef = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const layer = layerRef.current
    if (!layer || iw <= 0) return
    const els = Array.from(layer.querySelectorAll<HTMLElement>('.rd-bl'))
    els.forEach((el, i) => {
      const b = items[i]
      const body = el.querySelector<HTMLElement>('.body')
      if (!b || !body) return
      const bw = body.offsetWidth, bh = body.offsetHeight
      const fs = parseFloat(getComputedStyle(body).fontSize) || 14
      const tipX = 1.5 * 1.35 * fs / 26, tipY = 20.5 * 1.2 * fs / 22
      const TX = (b.x / 100) * iw, TY = (b.y / 100) * ih
      const right = b.tail.startsWith('sag'), up = b.tail.endsWith('ust')
      const off = fs * 1.3
      let inside = right ? bw - off : off
      let left = Math.max(4, Math.min(iw - bw - 4, TX - inside))
      inside = Math.max(fs * 0.9, Math.min(bw - fs * 0.9, TX - left))
      left = TX - inside
      let top = up ? TY - 4 + tipY : TY - (bh - 4 + tipY)
      top = Math.max(4, Math.min(ih - bh - 4, top))
      el.style.left = left + 'px'
      el.style.top = top + 'px'
      el.style.setProperty('--ox', inside + 'px')
      if (right) el.style.setProperty('--tr', (bw - inside - tipX + 7) + 'px')
      else el.style.setProperty('--tx', (inside - tipX + 7) + 'px')
    })
  })
  // Yazı tipi geç yüklenirse balon genişliği değişir; bir kez daha yerleştir
  const [, bump] = useState(0)
  useEffect(() => {
    const f = (document as unknown as { fonts?: { ready?: Promise<unknown> } }).fonts
    if (f && f.ready) f.ready.then(() => bump(n => n + 1)).catch(() => {})
  }, [])

  return (
    <div ref={wrapRef} className="rd-bls-wrap" aria-hidden={reached.si < 0 ? true : undefined}>
      <div ref={layerRef} className="rd-bls" style={{ left: il, top: it, width: iw, height: ih }}>
        {items.map((b, i) => {
          const si = b.sentence - 1
          const shown = reached.si >= si
          const map = maps[i]
          const toks = tokenize(b.text)
          const cur = active.si === si
          return (
            <div key={i} className={'rd-bl t-' + b.tail + (shown ? ' show' : '') + (cur && !wordMode ? ' cur' : '') + (i % 2 ? ' b2' : '')}>
              <div className="in">
                <div className="body">
                  {toks.map((w, k) => {
                    let c = ''
                    if (map && wordMode) {
                      if (active.si === si && active.wi === map[k]) c = ' on'
                      else if (reached.si > si || (reached.si === si && reached.wi >= map[k])) c = ' done'
                    }
                    return <Fragment key={k}><span className={'w' + c}>{w}</span>{k < toks.length - 1 ? ' ' : ''}</Fragment>
                  })}
                </div>
                <svg className="tail" viewBox="0 0 26 22" aria-hidden="true"><path d="M7 0 Q9 11 1.5 20.5 Q15 14 21 0 Z" /><rect x="6" y="-3" width="16.5" height="5" /></svg>
                <div className="puff">{BL_PUFF.map((d, k) => <i key={k} style={{ '--dx': d[0] * 2.2 + 'em', '--dy': d[1] * 1.6 + 'em' } as React.CSSProperties} />)}</div>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// Cümlenin içindeki kelimelerin yaklaşık başlangıç saniyeleri. Kelime kelime
// zamanlama verilmediğinde kullanılır: süre, kelimelerin harf sayısına göre
// paylaştırılır (Kitaplık'ta kullanılan yaklaşımın aynısı).
export function wordStarts(words: string[], start: number, end: number): number[] {
  const dur = Math.max(0.2, end - start)
  const lens = words.map(w => Math.max(1, w.replace(/[^\p{L}\p{N}]/gu, '').length))
  const total = lens.reduce((a, b) => a + b, 0) || 1
  const out: number[] = []
  let acc = 0
  for (const l of lens) { out.push(start + (acc / total) * dur); acc += l }
  return out
}
