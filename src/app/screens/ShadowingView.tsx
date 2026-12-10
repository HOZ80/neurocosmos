// Ünitenin Shadowing ekranı ve klip sayısı uyarısı. (App.tsx'ten taşındı.)
import { useEffect, useMemo, useRef, useState } from 'react'
import { BackBtn } from '../ui'
import type { DictationSegment, Unit } from '../types'
import { ShadowSpeechBox, speechSupported, useShadowSpeech } from '../../speechInput'
import { activitySpeech, activityStat, bump } from '../../activityStore'
import { watchSegmentEnd } from '../MiniPlayer'

// ─── Klip listesi uyarısı ─────────────────────────────────────────────────────
// Sheet'te dosya sayısı ile cümle sayısı tutmazsa yanlış eşleştirme yapmak
// yerine bunu gösteriyoruz (drill'deki eksik model uyarısı gibi).
export function ClipMismatchWarning({ fileCount, textCount, filesColumn, textsColumn }: { fileCount: number; textCount: number; filesColumn: string; textsColumn: string }) {
  return (
    <div style={{ background: '#FFFBEB', border: '1px solid #FCD34D', borderRadius: '14px', padding: '18px 20px', color: '#92400E', fontSize: '14px', lineHeight: 1.6 }}>
      ⚠️ Ses dosyası sayısı ({fileCount}) ile cümle sayısı ({textCount}) eşit değil. Sheet'te <b>{filesColumn}</b> ve <b>{textsColumn}</b> sütunlarını kontrol et — her ses dosyasının karşısında, aynı sırada bir cümle olmalı.
    </div>
  )
}

// Video ekranın üstünde sabit kalır; sayfa kaysa bile görünür. Arkasındaki düz renk,
// altından kayan içeriğin videonun üstünde görünmesini engeller.
export const shadowingVideoStyle: React.CSSProperties = {
  width: '100%', borderRadius: '16px', background: '#000', display: 'block',
  position: 'sticky', top: 0, zIndex: 20, maxHeight: '40vh', objectFit: 'contain',
  boxShadow: '0 0 0 8px var(--background)',
}

// Ünitelerin shadowing ekranı — Private'daki koyu ekranın düzeni, açık renklerle.
// Ses/video ve cümleler yalnızca Units tablosundan gelir (dosya seçme yok; Private alanın
// kendi ekranı PrivateShadowing.tsx'tedir). Stiller yalnızca .ncsu-root içinde geçerlidir.
export const SHADOW_UNIT_STYLES = `
.ncsu-root {
  --ncsu-bg: #F1F5F9;
  --ncsu-card: #FFFFFF;
  --ncsu-accent: #6366F1;
  --ncsu-accent-dark: #4F46E5;
  --ncsu-accent-soft: #EEF2FF;
  --ncsu-text: #0F172A;
  --ncsu-dim: #64748B;
  --ncsu-border: #E2E8F0;
  background: var(--ncsu-bg);
  color: var(--ncsu-text);
  border-radius: 20px;
  padding: 24px 16px 28px;
  display: flex; flex-direction: column; align-items: center;
}
.ncsu-root * { box-sizing: border-box; }
.ncsu-root .ncsu-head { text-align: center; margin-bottom: 18px; }
.ncsu-root .ncsu-title { font-family: var(--font-display); font-size: 22px; font-weight: 700; margin: 0; display: flex; align-items: center; justify-content: center; gap: 8px; }
.ncsu-root .ncsu-sub { font-size: 13px; color: var(--ncsu-dim); margin: 4px 0 0; }
.ncsu-root .ncsu-reading { font-size: 12px; color: var(--ncsu-accent-dark); font-weight: 500; margin: 2px 0 0; }
.ncsu-root .ncsu-player { width: 100%; max-width: 480px; display: flex; flex-direction: column; gap: 16px; }
.ncsu-root .ncsu-progress { text-align: center; color: var(--ncsu-dim); font-size: 14px; }
.ncsu-root .ncsu-sentence {
  background: var(--ncsu-card); border: 1px solid var(--ncsu-border); border-radius: 16px;
  padding: 32px 24px; min-height: 140px;
  display: flex; align-items: center; justify-content: center; text-align: center;
  font-size: 22px; line-height: 1.5; font-weight: 600; color: var(--ncsu-text);
  box-shadow: 0 6px 24px rgba(15, 23, 42, 0.07);
  transition: border-color 0.2s, box-shadow 0.2s;
}
.ncsu-root .ncsu-sentence.playing { border-color: rgba(99, 102, 241, 0.45); box-shadow: 0 6px 28px rgba(99, 102, 241, 0.16); }
.ncsu-root .ncsu-btn { cursor: pointer; font-family: inherit; -webkit-tap-highlight-color: transparent; }
.ncsu-root .ncsu-btn:active:not(:disabled) { transform: scale(0.97); }
.ncsu-root .ncsu-btn:focus-visible { outline: 2px solid var(--ncsu-accent); outline-offset: 2px; }
.ncsu-root .ncsu-rowctl { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: center; }
.ncsu-root .ncsu-loop {
  padding: 8px 14px; border-radius: 9px; border: 1px solid var(--ncsu-border);
  background: var(--ncsu-card); color: var(--ncsu-text); font-size: 13px; font-weight: 600;
  display: flex; align-items: center; gap: 6px;
}
.ncsu-root .ncsu-loop.on { background: var(--ncsu-accent-soft); color: var(--ncsu-accent-dark); border-color: rgba(99, 102, 241, 0.5); }
.ncsu-root .ncsu-speedgroup { display: flex; border: 1px solid var(--ncsu-border); border-radius: 9px; overflow: hidden; }
.ncsu-root .ncsu-speed { padding: 8px 12px; border: none; font-size: 12px; font-weight: 700; background: var(--ncsu-card); color: var(--ncsu-dim); }
.ncsu-root .ncsu-speed.on { background: var(--ncsu-accent); color: #fff; }
.ncsu-root .ncsu-play {
  width: 72px; height: 72px; border-radius: 50%; border: none; background: var(--ncsu-accent);
  color: #fff; display: flex; align-items: center; justify-content: center; align-self: center;
  box-shadow: 0 6px 22px rgba(99, 102, 241, 0.35); transition: background 0.15s;
}
.ncsu-root .ncsu-play:hover { background: var(--ncsu-accent-dark); }
.ncsu-root .ncsu-controls { display: flex; gap: 12px; }
.ncsu-root .ncsu-controls button {
  flex: 1; padding: 16px 0; border-radius: 12px; border: none; font-size: 15px; font-weight: 700;
  background: #E2E8F0; color: var(--ncsu-text); transition: background 0.15s;
}
.ncsu-root .ncsu-controls button:hover:not(:disabled) { background: #CBD5E1; }
.ncsu-root .ncsu-controls button:disabled { opacity: 0.4; cursor: default; }
.ncsu-root .ncsu-listcard { background: var(--ncsu-card); border: 1px solid var(--ncsu-border); border-radius: 16px; padding: 12px 16px; }
.ncsu-root .ncsu-list-toggle {
  background: none; border: none; color: var(--ncsu-dim); font-size: 13px; font-weight: 600;
  padding: 6px 0; text-align: left; width: 100%;
}
.ncsu-root .ncsu-list { display: flex; flex-direction: column; gap: 8px; max-height: 300px; overflow-y: auto; margin-top: 4px; position: relative; }
.ncsu-root .ncsu-item {
  text-align: left; padding: 12px 16px; border-radius: 12px; border: 1.5px solid var(--ncsu-border);
  background: var(--ncsu-bg); display: flex; gap: 10px; align-items: flex-start; width: 100%; flex-shrink: 0;
}
.ncsu-root .ncsu-item.current { border-color: rgba(99, 102, 241, 0.55); background: var(--ncsu-accent-soft); }
.ncsu-root .ncsu-num { font-family: var(--font-mono); font-size: 10px; color: var(--ncsu-dim); min-width: 16px; padding-top: 3px; }
.ncsu-root .ncsu-item.current .ncsu-num { color: var(--ncsu-accent-dark); }
.ncsu-root .ncsu-txt { font-size: 14px; line-height: 1.5; color: var(--ncsu-text); }
.ncsu-root .ncsu-item.current .ncsu-txt { color: #3730A3; font-weight: 600; }
.ncsu-root .ncsu-hint {
  font-size: 11px; color: var(--ncsu-dim); text-align: center; line-height: 1.6;
  border-top: 1px solid var(--ncsu-border); padding-top: 10px; margin-top: 4px;
}
@media (prefers-reduced-motion: reduce) {
  .ncsu-root .ncsu-btn:active:not(:disabled) { transform: none; }
}
`

export function ShadowingView({ unit, onBack }: { unit: Unit; onBack: () => void }) {
  const [listOpen, setListOpen] = useState(false)  // Cümle listesi: varsayılan kapalı, istenince açılır
  // Ses dosyası yerine video dosyası verilmişse (uzantıdan anlaşılır) aynı akışta
  // kesintisiz izlenebilsin diye <audio> yerine <video> render edilir.
  // Klip modu: Sheet'te shadowing_clips doluysa her cümle kendi ses dosyasından
  // çalar (süre bilgisi gerekmez). Boşsa altyazı (shadowing_srt_url) yolu çalışır.
  const clips = unit.shadowingClips ?? []
  const clipTexts = unit.shadowingClipTexts ?? []
  const clipMode = clips.length > 0
  const clipMismatch = clipMode && clips.length !== clipTexts.length
  const activeAudioUrl = unit.fromSheet ? unit.shadowingAudioUrl : (unit.shadowingAudioUrl ?? unit.audioUrl)
  const isVideoSrc = (u?: string) => !!u && /\.(mp4|mov|webm)$/i.test(u)
  // Klip modunda ilk klibin uzantısına bakılır (bir ünitede ses/video karışık olmaz, hepsi aynı kaynaktan gelir)
  const isVideo = clipMode ? isVideoSrc(clips[0]) : isVideoSrc(activeAudioUrl)

  const clipTextsKey = clipTexts.join('|')
  const segments = useMemo<DictationSegment[]>(() => {
    if (clipMode) return clipTextsKey.split('|').map(text => ({ start: 0, end: 0, text }))
    // Sheet'ten gelen ünite: yalnızca shadowing_srt_url (Dictation'dan ödünç alınmaz)
    if (unit.fromSheet) return unit.shadowingSegments ?? []
    const shadowingOrShared = (unit.shadowingSegments && unit.shadowingSegments.length > 0)
      ? unit.shadowingSegments
      : unit.dictationSegments
    return (shadowingOrShared && shadowingOrShared.length > 0)
      ? shadowingOrShared
      : [{ start: 0, end: 0, text: unit.dictationSentence }]
  }, [clipMode, clipTextsKey, unit.fromSheet, unit.shadowingSegments, unit.dictationSegments, unit.dictationSentence])

  const [current, setCurrent] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [loop, setLoop] = useState(false)
  const audioRef = useRef<HTMLMediaElement>(null)  // <audio> ya da <video> — ikisi de aynı oynatma API'sini paylaşır
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])
  const listRef = useRef<HTMLDivElement>(null)  // Cümle listesi kutusu — kaydırma yalnızca bunun içinde olur
  const loopRef = useRef(loop)
  loopRef.current = loop
  const speedRef = useRef(speed)
  speedRef.current = speed
  // Her geçişte/durdurmada artar; önceki cümleden kalan izleyiciler ve zamanlayıcılar
  // eski olduklarını anlayıp hiçbir şey yapmaz.
  const playTokenRef = useRef(0)

  useEffect(() => {
    setCurrent(0)
    playTokenRef.current++
    setIsPlaying(false)
  }, [segments])

  useEffect(() => {
    // Sayfayı değil, yalnızca liste kutusunun içini kaydır: video yerinde kalır, sayfa oynamaz.
    if (!listOpen) return
    const box = listRef.current
    const el = itemRefs.current[current]
    if (!box || !el) return
    if (el.offsetTop < box.scrollTop) box.scrollTo({ top: Math.max(0, el.offsetTop - 8), behavior: 'smooth' })
    else if (el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTo({ top: el.offsetTop + el.offsetHeight - box.clientHeight + 8, behavior: 'smooth' })
  }, [current, listOpen])

  // Stop everything cleanly on unmount.
  useEffect(() => () => { playTokenRef.current++; audioRef.current?.pause() }, [])

  // Konuşma: öğrenci cümleyi mikrofona söyler, söylediği kelimeler yeşil olur.
  // Units tablosundaki "shadowing_konusma" sütunu boşsa açık, "kapalı"ysa kapalı.
  // Tarayıcı desteklemiyorsa mikrofon hiç görünmez. Her deneme Konuşma
  // cevaplarına yazılır (bütün kelimeler söylendiyse doğru, değilse yanlış).
  const [canSpeak] = useState(() => speechSupported())
  const speechOn = canSpeak && unit.shadowingSpeech !== false
  const shadowUnitKey = unit.unitId ?? unit.unitLabel ?? unit.title
  const shadowSpeech = useShadowSpeech(segments[current]?.text ?? '', (heard, r) => {
    const sentence = (segments[current]?.text ?? '').trim()
    activitySpeech({
      question_id: `${shadowUnitKey}|shadowing|${current + 1}`,
      question_text: `Shadowing: ${sentence}`,
      question_type: 'fixed',
      raw_text: heard,
      confirmed_text: heard,
      input_mode: 'voice',
      result: r.complete ? 'correct' : 'wrong',
    })
  })
  // Mikrofona basınca ses ve döngü durur (öğrenci kendi sesini kaydettirirken çalmasın)
  function stopForMic() {
    playTokenRef.current++
    audioRef.current?.pause()
    setIsPlaying(false)
    setLoop(false)
  }

  // Klip modunda bir cümleyi çalar: o cümlenin kendi dosyası baştan sona.
  // Öğrenci etkinliği: çalışılan cümle, tekrar dinleme ve kullanılan hız (ses kaydı yok)
  function trackShadowPlay(index: number) {
    activityStat('shadowing', st => {
      const seen: number[] = Array.isArray(st.s) ? st.s : (st.s = [])
      if (seen.includes(index)) bump(st, 'replays'); else if (seen.length < 500) seen.push(index)
      const sp = st.speeds && typeof st.speeds === 'object' ? st.speeds : (st.speeds = {})
      const k = String(speedRef.current)
      sp[k] = (Number(sp[k]) || 0) + 1
    })
  }

  function playClip(index: number) {
    const audio = audioRef.current
    const url = clips[index]
    if (!audio || !url) return
    trackShadowPlay(index)
    playTokenRef.current++
    const token = playTokenRef.current
    audio.pause()
    const fullUrl = new URL(url, window.location.href).href
    if (audio.src !== fullUrl) audio.src = url
    else audio.currentTime = 0
    audio.defaultPlaybackRate = speedRef.current
    audio.playbackRate = speedRef.current
    const onEnded = () => {
      audio.removeEventListener('ended', onEnded)
      if (token !== playTokenRef.current) return
      setIsPlaying(false)
      if (loopRef.current) {
        setTimeout(() => { if (token === playTokenRef.current) playClip(index) }, 400)
      }
    }
    audio.addEventListener('ended', onEnded)
    audio.play().catch(() => { if (token === playTokenRef.current) setIsPlaying(false) })
    setIsPlaying(true)
  }

  function playSegment(index: number) {
    // Ses çalmaya başlarken açık dinleme kapanır (tanıyıcı kaydı duymasın)
    if (shadowSpeech.rec.listening) shadowSpeech.rec.abort()
    if (clipMode) { playClip(index); return }
    const audio = audioRef.current
    const seg = segments[index]
    if (!audio || !activeAudioUrl || !seg) return
    trackShadowPlay(index)
    playTokenRef.current++
    const token = playTokenRef.current
    audio.pause()
    audio.playbackRate = speedRef.current

    const startWatch = () => {
      if (token !== playTokenRef.current) return
      // Ses her zaman cümlenin başından başlar; böylece altyazıdaki ilk konuşmadan önceki
      // müzik/efekt hiç çalınmaz. Cümle sonu her ekran karesinde yakalanır.
      audio.currentTime = seg.start
      if (seg.end > seg.start) {
        watchSegmentEnd(audio, seg.end, () => token === playTokenRef.current, () => {
          audio.pause()
          setIsPlaying(false)
          if (loopRef.current) {
            setTimeout(() => { if (token === playTokenRef.current) playSegment(index) }, 400)
          }
        })
      }
      audio.play().catch(() => { if (token === playTokenRef.current) setIsPlaying(false) })
    }

    // Süre bilgisi henüz gelmediyse konumlandırma bazı telefon tarayıcılarında sessizce
    // yok sayılıyor; bu yüzden bekleniyor.
    if (audio.readyState >= 1) startWatch()
    else {
      const onMeta = () => { audio.removeEventListener('loadedmetadata', onMeta); startWatch() }
      audio.addEventListener('loadedmetadata', onMeta)
    }
    setIsPlaying(true)
  }

  function goTo(index: number) {
    const clamped = Math.max(0, Math.min(segments.length - 1, index))
    setCurrent(clamped)
    playSegment(clamped)
  }

  function togglePlayPause() {
    const audio = audioRef.current
    if (!audio) return
    if (isPlaying) {
      playTokenRef.current++
      audio.pause()
      setIsPlaying(false)
    } else {
      playSegment(current)
    }
  }

  function changeSpeed(r: number) {
    setSpeed(r)
    const audio = audioRef.current
    if (audio) { audio.defaultPlaybackRate = r; audio.playbackRate = r }
  }

  // Klavye kısayolları — bir yazı alanına yazılmıyorken çalışır; ekrandan çıkınca kalkar.
  useEffect(() => {
    if (clipMismatch || segments.length === 0) return
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      switch (e.key) {
        case ' ': e.preventDefault(); togglePlayPause(); break
        case 'ArrowLeft': e.preventDefault(); if (current > 0) goTo(current - 1); break
        case 'ArrowRight': e.preventDefault(); if (current < segments.length - 1) goTo(current + 1); break
        case 'r': case 'R': playSegment(current); break
        case 'l': case 'L': setLoop(l => !l); break
        case '1': changeSpeed(0.75); break
        case '2': changeSpeed(1); break
        case '3': changeSpeed(1.25); break
        case 'h': case 'H': setListOpen(o => !o); break
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  const sentences = segments.map(s => s.text)

  return (
    <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '680px' }}>
      <style>{SHADOW_UNIT_STYLES}</style>
      <BackBtn onClick={onBack} label={unit.title} />
      {clipMode
        ? (isVideo
            ? <video ref={audioRef as React.RefObject<HTMLVideoElement>} preload="none" playsInline controls={false} style={shadowingVideoStyle} />
            : <audio ref={audioRef} preload="none" />)
        : activeAudioUrl && (isVideo
            ? <video ref={audioRef as React.RefObject<HTMLVideoElement>} src={activeAudioUrl} preload="metadata" playsInline controls={false} style={shadowingVideoStyle} />
            : <audio ref={audioRef} src={activeAudioUrl} preload="metadata" />)}

      <div className="ncsu-root">
        <div className="ncsu-head">
          <h2 className="ncsu-title"><span aria-hidden="true">🎙️</span> Shadowing</h2>
          <p className="ncsu-sub">{unit.title} · {sentences.length} sentences — play it, then shadow it out loud</p>
          {unit.readingTitle && <p className="ncsu-reading">📖 {unit.readingTitle}</p>}
        </div>

        {clipMismatch ? (
          <ClipMismatchWarning fileCount={clips.length} textCount={clipTexts.length} filesColumn="shadowing_clips" textsColumn="shadowing_texts" />
        ) : (
          <div className="ncsu-player">
            <div className="ncsu-progress">Sentence {current + 1} / {sentences.length}</div>
            <div className={`ncsu-sentence${isPlaying ? ' playing' : ''}`}>{sentences[current]}</div>

            <div className="ncsu-rowctl">
              <button className={`ncsu-loop ncsu-btn${loop ? ' on' : ''}`} onClick={() => setLoop(l => !l)} title="Repeat this sentence automatically" aria-pressed={loop}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17 17H7v-4l-5 5 5 5v-4h12v-6h-2v4zM7 7h10v4l5-5-5-5v4H5v6h2V7z" /></svg>
                Loop
              </button>
              <div className="ncsu-speedgroup">
                {[0.75, 1, 1.25].map(r => (
                  <button key={r} className={`ncsu-speed ncsu-btn${speed === r ? ' on' : ''}`} onClick={() => changeSpeed(r)} aria-pressed={speed === r}>{r}x</button>
                ))}
              </div>
            </div>

            <button className="ncsu-play ncsu-btn" onClick={togglePlayPause} aria-label={isPlaying ? 'Pause' : 'Play'}>
              {isPlaying
                ? <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z" /></svg>
                : <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ marginLeft: '4px' }}><path d="M8 5v14l11-7z" /></svg>}
            </button>

            <div className="ncsu-controls">
              <button className="ncsu-btn" onClick={() => goTo(current - 1)} disabled={current === 0}>⏮ Previous</button>
              <button className="ncsu-btn" onClick={() => goTo(current + 1)} disabled={current === sentences.length - 1}>Next ⏭</button>
            </div>

            {speechOn && sentences.length > 0 && <ShadowSpeechBox sp={shadowSpeech} onBeforeListen={stopForMic} />}

            {/* Cümle listesi — varsayılan kapalı; düğmeyle açılır. Açıkken sabit yükseklikte, kendi içinde kayar */}
            <div className="ncsu-listcard">
              <button className="ncsu-list-toggle ncsu-btn" onClick={() => setListOpen(o => !o)} aria-expanded={listOpen}>
                Cümle listesi {listOpen ? '▴' : '▾'}
              </button>
              {listOpen && (
                <div className="ncsu-list" ref={listRef}>
                  {sentences.map((s, i) => (
                    <button
                      key={i}
                      ref={el => { itemRefs.current[i] = el }}
                      className={`ncsu-item ncsu-btn${i === current ? ' current' : ''}`}
                      onClick={() => goTo(i)}
                    >
                      <span className="ncsu-num">{i + 1}</span>
                      <span className="ncsu-txt">{s}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="ncsu-hint">
              Space: play/pause &nbsp;·&nbsp; ← →: sentence &nbsp;·&nbsp; R: replay &nbsp;·&nbsp; L: loop &nbsp;·&nbsp; 1/2/3: speed &nbsp;·&nbsp; H: list
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
