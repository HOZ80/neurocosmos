// İki aşamalı izleme motoru (Sahne kartı ve yetişkin Ses/Video kartı ortak).
//
// 1. izleme: yazı yok, altyazı düğmesi yok, İLERİ SARMA KAPALI.
//            (geri sarma ve duraklatma serbest)
// 2. izleme: İngilizce altyazı açılır; görselli sahnede konuşma balonları da
//            burada çıkar.
//
// Kart üç biçimde çalışır; hangisi olduğuna tablodaki veriye bakılarak karar
// verilir, kodda ayar yoktur:
//   video  → ses/video sütununda video dosyası varsa
//   gorsel → video yok ama cümlelerin resmi varsa (ses + kendiliğinden akan resimler)
//   maskot → ikisi de yoksa (ses + maskot)
import { useCallback, useEffect, useRef, useState } from 'react'
import { wordStarts } from './SceneBalloons'

export type ScenePhase = 'first' | 'offer' | 'second' | 'done'
export type SceneMode = 'video' | 'gorsel' | 'maskot'

export interface SceneSeg { start: number; end: number; text: string; tr?: string; kw?: string; pic?: string }

export function sceneMode(url: string, segs: SceneSeg[]): SceneMode {
  if (/\.(mp4|mov|webm|m4v)(\?|$)/i.test(url)) return 'video'
  if (segs.some(s => (s.pic ?? '').trim())) return 'gorsel'
  return 'maskot'
}

// Cümle numarasını saniyeye göre bulur (ikili arama değil; cümle sayısı az).
function segAt(segs: SceneSeg[], t: number): number {
  for (let i = segs.length - 1; i >= 0; i--) if (t >= segs[i].start - 0.02) return i
  return -1
}

export interface TwoPassOptions {
  segs: SceneSeg[]
  /** 2. izleme zorunlu mu? Çocukta evet, yetişkinde hayır. */
  secondRequired: boolean
  /** 1. izleme sonuna geldiğinde bir kez çağrılır. */
  onFirstDone?: () => void
  /** 2. izleme sonuna geldiğinde bir kez çağrılır. */
  onSecondDone?: () => void
}

export function useTwoPassScene({ segs, secondRequired, onFirstDone, onSecondDone }: TwoPassOptions) {
  const ref = useRef<HTMLMediaElement | null>(null)
  const raf = useRef(0)
  const maxT = useRef(0) // 1. izlemede ulaşılan en ileri saniye (ileri sarma engeli)
  const firedFirst = useRef(false)
  const firedSecond = useRef(false)
  const [phase, setPhase] = useState<ScenePhase>('first')
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [subs, setSubs] = useState(false) // 2. izlemede altyazı görünürlüğü

  const si = segAt(segs, t)
  const seg = si >= 0 ? segs[si] : undefined
  // Balonların kelime vurgusu için: cümle içinde kaçıncı kelimedeyiz
  let wi = -1
  if (seg) {
    const words = seg.text.split(/\s+/).filter(Boolean)
    const starts = wordStarts(words, seg.start, seg.end)
    for (let k = starts.length - 1; k >= 0; k--) if (t >= starts[k]) { wi = k; break }
  }

  const stop = useCallback(() => {
    cancelAnimationFrame(raf.current)
    try { ref.current?.pause() } catch { /* önemsiz */ }
  }, [])

  useEffect(() => () => { cancelAnimationFrame(raf.current) }, [])

  // Her karede saniyeyi oku; 1. izlemede ileri atlamayı geri al
  const tick = useCallback(() => {
    const el = ref.current
    if (!el) return
    const now = el.currentTime
    if (phase === 'first') {
      if (now > maxT.current + 0.5) { el.currentTime = maxT.current } // ileri sarma kapalı
      else if (now > maxT.current) maxT.current = now
    }
    setT(el.currentTime)
    if (!el.paused) raf.current = requestAnimationFrame(tick)
  }, [phase])

  const onPlay = useCallback(() => { setPlaying(true); cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(tick) }, [tick])
  const onPause = useCallback(() => { setPlaying(false); cancelAnimationFrame(raf.current) }, [])

  const onEnded = useCallback(() => {
    setPlaying(false)
    cancelAnimationFrame(raf.current)
    if (phase === 'first') {
      if (!firedFirst.current) { firedFirst.current = true; onFirstDone?.() }
      setPhase('offer')
    } else if (phase === 'second') {
      if (!firedSecond.current) { firedSecond.current = true; onSecondDone?.() }
      setPhase('done')
    }
  }, [phase, onFirstDone, onSecondDone])

  // Oynat / duraklat
  const toggle = useCallback(() => {
    const el = ref.current
    if (!el) return
    if (el.paused) void el.play().catch(() => undefined)
    else el.pause()
  }, [])

  // 10 saniye geri (her aşamada serbest)
  const back10 = useCallback(() => {
    const el = ref.current
    if (!el) return
    el.currentTime = Math.max(0, el.currentTime - 10)
    setT(el.currentTime)
  }, [])

  // "Altyazılı izle": baştan başlar, altyazı açılır
  const startSecond = useCallback(() => {
    const el = ref.current
    setPhase('second')
    setSubs(true)
    if (el) { el.currentTime = 0; setT(0); void el.play().catch(() => undefined) }
  }, [])

  // 2. izlemeyi tekrar baştan oynat
  const replay = useCallback(() => {
    const el = ref.current
    if (!el) return
    el.currentTime = 0
    setT(0)
    void el.play().catch(() => undefined)
  }, [])

  // Çocukta durak 2. izlemenin sonunda biter; yetişkinde 1. izleme yeterlidir.
  const finished = secondRequired ? phase === 'done' : phase === 'offer' || phase === 'done'

  return {
    ref, phase, t, si, wi, seg, playing, subs, setSubs, finished,
    onPlay, onPause, onEnded, toggle, back10, startSecond, replay, stop,
    /** 1. izlemede hiçbir yazı gösterilmez */
    showText: phase === 'second' || phase === 'done',
  }
}
