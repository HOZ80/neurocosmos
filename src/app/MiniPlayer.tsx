// Ses/video oynatıcı (Audio ve Dictation ekranları) ve cümle sonunu hassas
// yakalayan izleyici. (App.tsx'ten taşındı.)
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { iconBtn } from './ui'

// ─── Helpers ──────────────────────────────────────────────────────────────────

export function fmt(s: number) {
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}

// Cümle sonunu hassas yakalar: timeupdate saniyede yalnızca ~4 kez geldiği için ses
// bir sonraki cümlenin ilk hecesine taşabiliyordu. Bu izleyici her ekran karesinde
// (saniyede ~60 kez) bakar; sekme arka plandayken timeupdate yedek olarak çalışır.
// isCurrent false dönerse (başka cümleye geçildi) sessizce kendini kapatır.
export function watchSegmentEnd(audio: HTMLMediaElement, end: number, isCurrent: () => boolean, onReached: () => void): () => void {
  let raf = 0
  let stopped = false
  const cleanup = () => { stopped = true; cancelAnimationFrame(raf); audio.removeEventListener('timeupdate', check) }
  function check() {
    if (stopped) return
    if (!isCurrent()) { cleanup(); return }
    if (audio.currentTime >= end) { cleanup(); onReached() }
  }
  const tick = () => { check(); if (!stopped) raf = requestAnimationFrame(tick) }
  audio.addEventListener('timeupdate', check)
  raf = requestAnimationFrame(tick)
  return cleanup
}

// ─── MiniPlayer ───────────────────────────────────────────────────────────────

export interface MiniPlayerHandle {
  playSegment: (start: number, end: number) => void
  seekAndPlay: (t: number) => void   // altyazı cümlesine dokununca o saniyeden çalmaya başlar
}

export const MiniPlayer = forwardRef<MiniPlayerHandle, {
  audioUrl?: string
  duration?: number
  showTranscript: boolean
  onTime?: (t: number) => void      // çalma ilerledikçe/sarıldıkça güncel saniyeyi bildirir (senkron altyazı için)
  onToggleTranscript?: () => void   // verilmezse (gösterilecek metin yoksa) düğme hiç çıkmaz
  // Dikte: verilirse oynatıcı yalnızca bu aralıkta çalışır. Oynat, ileri/geri ve çubuk
  // hep bu cümlenin içinde kalır, ses cümle sonunda durur; süre ve çubuk cümleye göredir.
  segment?: { start: number; end: number } | null
  // 1. izleme için: ileri sarma ve ileri atlama kapatılır (geri serbest).
  noForward?: boolean
}>(function MiniPlayer({ audioUrl, duration: fallbackDuration = 142, showTranscript, onToggleTranscript, onTime, segment, noForward }, ref) {
  const onTimeRef = useRef(onTime)
  onTimeRef.current = onTime
  const [playing, setPlaying] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const elapsedRef = useRef(0)
  elapsedRef.current = elapsed
  const [duration, setDuration] = useState(fallbackDuration)
  const [speed, setSpeed] = useState(1)
  const ivRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const segmentEndRef = useRef<number | null>(null)
  const seg = segment && segment.end > segment.start ? segment : null
  const segRef = useRef(seg)
  segRef.current = seg

  // Çalarken cümle sonunu her ekran karesinde kontrol et (yalnızca bir sınır varken).
  useEffect(() => {
    const audio = audioRef.current
    if (!audioUrl || !audio || !playing) return
    let raf = 0
    const tick = () => {
      const end = segmentEndRef.current
      if (end != null && audio.currentTime >= end) {
        audio.pause()
        segmentEndRef.current = null
        return
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, audioUrl])

  useImperativeHandle(ref, () => ({
    playSegment(start, end) {
      segmentEndRef.current = end
      const audio = audioRef.current
      if (audioUrl && audio) {
        // Tarayıcı sesin kendiliğinden başlamasını engellerse hata vermesin; öğrenci oynata basar.
        const seek = () => { audio.currentTime = start; audio.play().catch(() => {}) }
        if (audio.readyState >= 1) {
          seek()
        } else {
          const onMeta = () => { audio.removeEventListener('loadedmetadata', onMeta); seek() }
          audio.addEventListener('loadedmetadata', onMeta)
        }
      } else {
        setElapsed(start)
        setPlaying(true)
      }
    },
    seekAndPlay(t) {
      segmentEndRef.current = null
      const audio = audioRef.current
      if (audioUrl && audio) {
        audio.currentTime = t
        audio.play().catch(() => {})
      }
      setElapsed(t)
      onTimeRef.current?.(t)
    },
  }), [audioUrl])

  // Force a fresh metadata load whenever the source changes — matters for the
  // personal area, where audioUrl can switch between different locally-picked
  // blob URLs while this component stays mounted.
  useEffect(() => {
    if (audioUrl && audioRef.current) audioRef.current.load()
  }, [audioUrl])

  // Real playback: drive elapsed/duration/playing off the <audio> element.
  useEffect(() => {
    const audio = audioRef.current
    if (!audioUrl || !audio) return
    const onTimeUpdate = () => {
      setElapsed(audio.currentTime)
      onTimeRef.current?.(audio.currentTime)
      if (segmentEndRef.current != null && audio.currentTime >= segmentEndRef.current) {
        audio.pause()
        segmentEndRef.current = null
      }
    }
    const onLoadedMetadata = () => setDuration(audio.duration || fallbackDuration)
    const onPlay = () => setPlaying(true)
    const onPause = () => setPlaying(false)
    audio.addEventListener('timeupdate', onTimeUpdate)
    audio.addEventListener('loadedmetadata', onLoadedMetadata)
    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)
    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate)
      audio.removeEventListener('loadedmetadata', onLoadedMetadata)
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('pause', onPause)
    }
  }, [audioUrl, fallbackDuration])

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed
  }, [speed])

  // Fallback simulated progress when no real audio source is wired up.
  useEffect(() => {
    if (audioUrl) return
    if (playing) {
      ivRef.current = setInterval(() => {
        setElapsed(e => {
          if (e >= duration) { setPlaying(false); return duration }
          return e + 0.5 * speed
        })
      }, 500)
    } else if (ivRef.current) clearInterval(ivRef.current)
    return () => { if (ivRef.current) clearInterval(ivRef.current) }
  }, [playing, speed, duration, audioUrl])

  function togglePlay() {
    const audio = audioRef.current
    if (audioUrl && audio) {
      if (playing) { audio.pause(); return }
      const sg = segRef.current
      if (sg) {
        // Cümlenin içinde duraklatıldıysa oradan devam; değilse (ya da sona geldiyse) cümle başından.
        if (audio.currentTime < sg.start || audio.currentTime >= sg.end - 0.05) audio.currentTime = sg.start
        segmentEndRef.current = sg.end
      } else {
        segmentEndRef.current = null
      }
      audio.play().catch(() => {})
    } else {
      setPlaying(p => !p)
    }
  }

  // t: gösterilen süreye göre (cümle varsa cümlenin başından itibaren saniye).
  function seek(t: number) {
    // 1. izlemede ileri sarma kapalı: geri gitmek serbest, ileri atlamak yok.
    if (noForward && t > elapsedRef.current + 0.5) return
    const sg = segRef.current
    if (sg) {
      const abs = Math.max(sg.start, Math.min(sg.end, sg.start + t))
      if (audioUrl && audioRef.current) {
        audioRef.current.currentTime = abs
        segmentEndRef.current = sg.end
      }
      setElapsed(abs)
      onTimeRef.current?.(abs)
      return
    }
    const clamped = Math.max(0, Math.min(duration, t))
    if (audioUrl && audioRef.current) {
      segmentEndRef.current = null
      audioRef.current.currentTime = clamped
    }
    setElapsed(clamped)
    onTimeRef.current?.(clamped)
  }

  // Cümle sınırı varsa ekrandaki süre, çubuk ve atlama adımları cümleye göredir.
  const shownDuration = seg ? seg.end - seg.start : duration
  const shownElapsed = seg ? Math.max(0, Math.min(shownDuration, elapsed - seg.start)) : elapsed
  const jump = seg ? 3 : 10
  const pct = shownDuration > 0 ? (shownElapsed / shownDuration) * 100 : 0

  return (
    <div style={{
      background: 'var(--card)', border: '1px solid var(--border)',
      borderRadius: '14px', padding: '14px 18px',
      display: 'flex', flexDirection: 'column', gap: '10px',
      boxShadow: '0 1px 6px rgba(15,23,42,0.06)',
    }}>
      {audioUrl && <audio ref={audioRef} src={audioUrl} preload="metadata" />}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        {/* Rewind */}
        <button onClick={() => seek(shownElapsed - jump)} title={seg ? '3 s back' : '10 s back'} style={{ ...iconBtn }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M11 18V6l-8.5 6 8.5 6zm.5-6 8.5 6V6l-8.5 6z" /></svg>
        </button>
        {/* Play/Pause */}
        <button onClick={togglePlay} style={{
          width: '38px', height: '38px', borderRadius: '50%',
          background: 'var(--primary)', color: '#fff',
          border: 'none', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexShrink: 0, transition: 'transform 0.15s, box-shadow 0.15s',
          boxShadow: '0 2px 10px rgba(79,70,229,0.35)',
        }}
          onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.07)' }}
          onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)' }}
        >
          {playing
            ? <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6zm8-14v14h4V5z" /></svg>
            : <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>}
        </button>
        {/* Forward */}
        <button onClick={() => seek(shownElapsed + jump)} title={seg ? '3 s forward' : '10 s forward'} style={{ ...iconBtn }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z" /></svg>
        </button>

        {/* Scrubber */}
        <div style={{ flex: 1, cursor: 'pointer' }}
          onClick={e => {
            const r = e.currentTarget.getBoundingClientRect()
            seek(((e.clientX - r.left) / r.width) * shownDuration)
          }}>
          <div style={{ height: '4px', background: 'var(--muted)', borderRadius: '4px', position: 'relative' }}>
            <div style={{ width: `${pct}%`, height: '100%', background: 'var(--primary)', borderRadius: '4px', position: 'relative', transition: 'width 0.3s linear' }}>
              <div style={{ position: 'absolute', right: '-5px', top: '-3px', width: '10px', height: '10px', borderRadius: '50%', background: 'var(--primary)' }} />
            </div>
          </div>
        </div>

        {/* Time */}
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--muted-foreground)', flexShrink: 0 }}>
          {fmt(shownElapsed)} / {fmt(shownDuration)}
        </span>

        {/* Speed */}
        <select value={speed} onChange={e => setSpeed(Number(e.target.value))} style={{
          fontFamily: 'var(--font-mono)', fontSize: '11px',
          background: 'var(--secondary)', border: '1px solid var(--border)',
          color: 'var(--foreground)', borderRadius: '6px',
          padding: '4px 6px', cursor: 'pointer', outline: 'none', flexShrink: 0,
        }}>
          {[0.75, 1, 1.25, 1.5].map(s => <option key={s} value={s}>{s}×</option>)}
        </select>

        {/* Transcript toggle — yalnızca gösterilecek metin varsa */}
        {onToggleTranscript && <button onClick={onToggleTranscript} style={{
          padding: '6px 12px', borderRadius: '8px',
          border: `1px solid ${showTranscript ? 'rgba(79,70,229,0.4)' : 'var(--border)'}`,
          background: showTranscript ? 'rgba(79,70,229,0.08)' : 'var(--secondary)',
          color: showTranscript ? 'var(--primary)' : 'var(--muted-foreground)',
          fontSize: '12px', fontWeight: 600, cursor: 'pointer', flexShrink: 0,
          transition: 'all 0.15s', whiteSpace: 'nowrap',
        }}>
          {showTranscript ? 'Hide Transcript' : 'Show Transcript'}
        </button>}
      </div>
    </div>
  )
})
