// Audio/Video ekranı ve senkron altyazı. (App.tsx'ten taşındı.)
import { useEffect, useRef, useState } from 'react'
import { BackBtn, MODULE_META } from '../ui'
import type { DictationSegment, Unit } from '../types'
import { MiniPlayer } from '../MiniPlayer'
import type { MiniPlayerHandle } from '../MiniPlayer'

// ─── Senkron altyazı (Audio/Video kartı) ─────────────────────────────────────
// audio_video_srt_url doluysa ses ya da video çalarken altta o an söylenen cümle
// büyük görünür, altında tüm cümleler listelenir; çalan cümle vurgulanır ve bir
// cümleye dokununca ses/video o saniyeden devam eder.
export function activeSegmentIndex(segments: DictationSegment[], t: number): number {
  let idx = -1
  for (let i = 0; i < segments.length; i++) {
    if (segments[i].start <= t + 0.05 && (idx === -1 || segments[i].start >= segments[idx].start)) idx = i
  }
  return idx
}

export function SyncedSubtitles({ segments, currentTime, onSeek }: {
  segments: DictationSegment[]
  currentTime: number
  onSeek: (t: number) => void
}) {
  const [showSubs, setShowSubs] = useState(true)
  const listRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])
  const active = activeSegmentIndex(segments, currentTime)

  // Listeyi yalnızca kendi içinde kaydır — sayfanın kendisi zıplamasın.
  useEffect(() => {
    const box = listRef.current
    const el = active >= 0 ? itemRefs.current[active] : null
    if (!box || !el) return
    if (el.offsetTop < box.scrollTop) box.scrollTo({ top: Math.max(0, el.offsetTop - 8), behavior: 'smooth' })
    else if (el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTo({ top: el.offsetTop + el.offsetHeight - box.clientHeight + 8, behavior: 'smooth' })
  }, [active])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <p style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Subtitles</p>
        <button onClick={() => setShowSubs(v => !v)} style={{
          padding: '6px 12px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--secondary)',
          color: 'var(--foreground)', fontSize: '12px', fontWeight: 600, cursor: 'pointer',
        }}>{showSubs ? 'Hide subtitles' : 'Show subtitles'}</button>
      </div>

      {showSubs && (
        <>
          <div style={{
            background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '16px', padding: '22px 20px',
            minHeight: '84px', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
          }}>
            <p style={{ margin: 0, fontSize: '20px', lineHeight: 1.5, fontWeight: 600, color: 'var(--foreground)' }}>
              {active >= 0 ? segments[active].text : '…'}
            </p>
          </div>

          <div ref={listRef} style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '340px', overflowY: 'auto', paddingRight: '4px' }}>
            {segments.map((sg, i) => (
              <button key={i} ref={el => { itemRefs.current[i] = el }} onClick={() => onSeek(sg.start)} style={{
                textAlign: 'left', padding: '12px 16px', borderRadius: '12px', flexShrink: 0, cursor: 'pointer',
                border: `1.5px solid ${i === active ? 'rgba(14,165,233,0.5)' : 'var(--border)'}`,
                background: i === active ? MODULE_META.audio.bg : 'var(--card)',
                display: 'flex', alignItems: 'flex-start', gap: '12px',
              }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: i === active ? MODULE_META.audio.color : 'var(--muted-foreground)', marginTop: '3px' }}>{i + 1}</span>
                <span style={{ fontSize: '15px', lineHeight: 1.6, color: 'var(--foreground)', fontWeight: i === active ? 600 : 400 }}>{sg.text}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

export function AudioView({ unit, onBack }: { unit: Unit; onBack: () => void }) {
  const [showTranscript, setShowTranscript] = useState(false)
  // Senkron altyazı için çalma zamanı + oynatıcıya erişim (ses: MiniPlayer, video: <video>)
  const [time, setTime] = useState(0)
  const videoRef = useRef<HTMLVideoElement>(null)
  const playerRef = useRef<MiniPlayerHandle>(null)
  const subtitleSegments = unit.mediaSegments ?? []

  // Kaynak sırası: önce bağımsız mediaUrl (sheet'ten), yoksa eski
  // videoUrl/passiveVideo alanları — böylece daha önce elle girilmiş
  // hiçbir ünite bozulmuyor.
  const src = unit.mediaUrl || (unit.passiveVideo ? unit.videoUrl : undefined)
  const isVideo = unit.mediaUrl
    ? /\.(mp4|mov|webm)$/i.test(unit.mediaUrl)
    : !!(unit.passiveVideo && unit.videoUrl)

  if (isVideo && src) {
    return (
      <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '720px' }}>
        <BackBtn onClick={onBack} label={unit.title} />

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: MODULE_META.audio.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>🎧</div>
          <div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '26px', fontWeight: 700, margin: 0 }}>Audio / Video</h2>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)' }}>{unit.title} · Watch the video</p>
          </div>
        </div>

        <video
          ref={videoRef}
          src={src}
          controls
          controlsList="nodownload noplaybackrate"
          onTimeUpdate={e => setTime(e.currentTarget.currentTime)}
          style={{ width: '100%', borderRadius: '16px', background: '#000' }}
        />

        {subtitleSegments.length > 0 && (
          <SyncedSubtitles
            segments={subtitleSegments}
            currentTime={time}
            onSeek={t => { const v = videoRef.current; if (v) { v.currentTime = t; v.play().catch(() => {}) } }}
          />
        )}
      </div>
    )
  }

  return (
    <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '720px' }}>
      <BackBtn onClick={onBack} label={unit.title} />

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: MODULE_META.audio.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>🎧</div>
        <div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '26px', fontWeight: 700, margin: 0 }}>Audio / Video</h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)' }}>{unit.title} · Listening practice</p>
        </div>
      </div>

      {/* Visual player card — gerçek süre aşağıdaki oynatıcıda, dosya
          yüklenince kendiliğinden görünüyor; burada sabit bir süre yazmıyoruz. */}
      <div style={{
        background: 'linear-gradient(135deg, #1E3A8A, #3730A3)',
        borderRadius: '20px', padding: '32px', color: '#fff',
        display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center',
      }}>
        <div style={{ fontSize: '36px', marginBottom: '8px' }}>🎧</div>
        <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 600 }}>{unit.title}</p>
        <p style={{ margin: 0, fontSize: '13px', opacity: 0.65, fontFamily: 'var(--font-mono)' }}>Listening</p>
      </div>

      <MiniPlayer ref={playerRef} audioUrl={src} onTime={setTime} showTranscript={showTranscript} onToggleTranscript={unit.transcript ? () => setShowTranscript(t => !t) : undefined} />

      {showTranscript && unit.transcript && (
        <div className="anim-slide-down" style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '14px', padding: '20px 24px' }}>
          <p style={{ margin: '0 0 8px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Transcript</p>
          <p style={{ margin: 0, fontSize: '15px', lineHeight: 1.8, color: 'var(--foreground)' }}>{unit.transcript}</p>
        </div>
      )}

      {subtitleSegments.length > 0 && (
        <SyncedSubtitles
          segments={subtitleSegments}
          currentTime={time}
          onSeek={t => playerRef.current?.seekAndPlay(t)}
        />
      )}
    </div>
  )
}
