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

// ═══ KARELİ SAHNE (11 Aralık) ═══════════════════════════════════════════════
// Görselli çocuk sahnesi artık video gibi akmıyor; çocuk kareleri kendisi
// ilerletiyor. Kareler tablodan gelir (Units › sahne_gorseller):
//   – bir cümleye resim yazılırsa o cümlede YENİ KARE başlar (aynı resim
//     tekrar yazılsa bile)
//   – boş bırakılan cümle bir önceki karede kalır
//   – ilk parça boşsa ilk kare maskotla açılır
// Her karede o karenin cümlelerinin sesi çalar (ses + altyazı aynı .srt'den).
// 1. izleme: yazı yok; "İleri" karenin sesi bitince açılır; "Geri" ve
//            "Tekrar dinle" serbest. Son kare bitince "Altyazılı izle".
// 2. izleme: altyazı + balonlar; "İleri" her an açık; son karede "Bitir".
export interface SceneSlide { pic: string; from: number; to: number }

export function buildSlides(segs: SceneSeg[]): SceneSlide[] {
  const out: SceneSlide[] = []
  segs.forEach((s, i) => {
    const p = (s.pic ?? '').trim()
    if (i === 0 || p) out.push({ pic: p, from: i, to: i })
    else out[out.length - 1].to = i
  })
  return out
}

export interface SlideOptions {
  segs: SceneSeg[]
  slides: SceneSlide[]
  onFirstDone?: () => void
  onSecondDone?: () => void
}

export function useSlideScene({ segs, slides, onFirstDone, onSecondDone }: SlideOptions) {
  const ref = useRef<HTMLAudioElement | null>(null)
  const raf = useRef(0)
  const token = useRef(0)
  const firedFirst = useRef(false)
  const firedSecond = useRef(false)
  const [phase, setPhase] = useState<ScenePhase>('first')
  const [idx, setIdx] = useState(0)
  const [started, setStarted] = useState(false) // ilk "Başla" dokunuşu
  const [heard, setHeard] = useState(-1)        // sesi sonuna kadar dinlenmiş en ileri kare
  const [want, setWant] = useState(false)       // resim yüklenince karenin sesi çalsın
  const [t, setT] = useState(0)
  const [playing, setPlaying] = useState(false)
  const last = slides.length - 1

  // Kapanışlarda güncel değerler
  const phaseRef = useRef(phase); phaseRef.current = phase
  const firstCb = useRef(onFirstDone); firstCb.current = onFirstDone
  const secondCb = useRef(onSecondDone); secondCb.current = onSecondDone

  const halt = useCallback(() => {
    token.current++
    cancelAnimationFrame(raf.current)
    try { ref.current?.pause() } catch { /* önemsiz */ }
  }, [])
  useEffect(() => halt, [halt])

  // Karenin sesinin başlangıç ve bitiş saniyesi
  const range = useCallback((i: number) => {
    const s = slides[i]
    const a = segs[s.from], b = segs[s.to], nx = segs[s.to + 1]
    const start = i === 0 ? 0 : Math.max(0, a.start - 0.05)
    const end = nx ? Math.min(b.end + 0.25, nx.start) : b.end + 0.6
    return { start, end }
  }, [segs, slides])

  const playSlide = useCallback(async (i: number) => {
    const el = ref.current
    if (!el || !slides[i]) return
    const my = ++token.current
    cancelAnimationFrame(raf.current)
    const { start, end } = range(i)
    try {
      if (el.readyState < 1) {
        // Telefonlar: ilk dokunuşta sessiz başlatıp dosyanın bilgisini bekle
        el.muted = true
        const p = el.play().catch(() => undefined)
        await new Promise<void>(res => {
          const ok = () => { el.removeEventListener('loadedmetadata', ok); res() }
          el.addEventListener('loadedmetadata', ok)
          window.setTimeout(ok, 5000)
        })
        await p
        el.pause()
        el.muted = false
        if (my !== token.current) return
      }
      el.currentTime = start
      setT(start)
      await el.play()
    } catch { el.muted = false; return }
    const finish = () => {
      if (phaseRef.current === 'first' || phaseRef.current === 'offer') {
        setHeard(h => Math.max(h, i))
        if (i === slides.length - 1 && phaseRef.current === 'first') {
          if (!firedFirst.current) { firedFirst.current = true; firstCb.current?.() }
          setPhase('offer')
        }
      }
    }
    const tick = () => {
      if (my !== token.current) return
      const now = el.currentTime
      setT(now)
      if (now >= end - 0.03 || el.ended) { el.pause(); finish(); return }
      if (!el.paused) raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
  }, [range, slides])

  const goTo = useCallback((i: number) => {
    if (i < 0 || i > slides.length - 1) return
    halt()
    setIdx(i)
    setT(segs[slides[i].from]?.start ?? 0)
    setWant(true)
  }, [halt, segs, slides])

  // Resim hazır olunca çağrılır (kare değiştiyse sesi başlatır)
  const playIfWanted = useCallback(() => {
    if (!want || !started) return
    setWant(false)
    void playSlide(idx)
  }, [want, started, idx, playSlide])

  const begin = useCallback(() => { setStarted(true); setWant(false); void playSlide(0) }, [playSlide])
  const replaySlide = useCallback(() => { void playSlide(idx) }, [playSlide, idx])
  const pause = useCallback(() => { halt() }, [halt])
  const next = useCallback(() => goTo(idx + 1), [goTo, idx])
  const prev = useCallback(() => goTo(idx - 1), [goTo, idx])
  const startSecond = useCallback(() => { setPhase('second'); goTo(0) }, [goTo])
  const finishSecond = useCallback(() => {
    halt()
    if (!firedSecond.current) { firedSecond.current = true; secondCb.current?.() }
    setPhase('done')
  }, [halt])
  const replay = useCallback(() => { setPhase('second'); goTo(0) }, [goTo])

  // Ekrandaki cümle (yalnız bu karenin cümleleri içinde)
  const sl = slides[idx]
  let si = sl ? sl.from : -1
  if (sl) for (let k = sl.to; k >= sl.from; k--) if (t >= segs[k].start - 0.02) { si = k; break }
  const seg = si >= 0 ? segs[si] : undefined
  let wi = -1
  if (seg) {
    const words = seg.text.split(/\s+/).filter(Boolean)
    const starts = wordStarts(words, seg.start, seg.end)
    for (let k = starts.length - 1; k >= 0; k--) if (t >= starts[k]) { wi = k; break }
  }

  const canNext = idx < last && (phase !== 'first' || heard >= idx)

  return {
    ref, phase, idx, slide: sl, last, started, playing, canNext, si, wi, seg,
    onPlay: () => setPlaying(true), onPause: () => setPlaying(false),
    begin, playIfWanted, replaySlide, pause, next, prev, startSecond, finishSecond, replay,
    /** Altyazı ve balonlar yalnız 2. izlemede */
    showText: phase === 'second',
  }
}
