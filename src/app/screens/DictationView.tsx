// Ünitenin Dictation ekranı (tek ünite). (App.tsx'ten taşındı.)
import { useEffect, useMemo, useRef, useState } from 'react'
import { BackBtn, MODULE_META, iconBtn } from '../ui'
import { DictChips, DictHintLine, DictNamesBar, DictNotes } from '../../DictationReview'
import type { DictationSegment, Unit } from '../types'
import { MiniPlayer } from '../MiniPlayer'
import type { MiniPlayerHandle } from '../MiniPlayer'
import { activityMiss, activityStat, bump } from '../../activityStore'
import { buildNameSet, checkDictation, namesInSentence } from '../../dictationCheck'

// Ünitelerin dikte ekranı: ses ve cümleler yalnızca Units tablosundan gelir (dosya seçme yok;
// Private alanın kendi ekranı PrivateDictation.tsx'tedir).
export function DictationView({ unit, onBack }: { unit: Unit; onBack: () => void }) {
  const activeAudioUrl = unit.audioUrl

  const segments = useMemo<DictationSegment[]>(() => {
    // Sheet'ten gelen ünite: yalnızca dictation_srt_url'den okunan cümleler (tek cümlelik yedek yok)
    if (unit.fromSheet) return unit.dictationSegments ?? []
    return (unit.dictationSegments && unit.dictationSegments.length > 0)
      ? unit.dictationSegments
      : [{ start: 0, end: 0, text: unit.dictationSentence }]
  }, [unit.fromSheet, unit.dictationSegments, unit.dictationSentence])

  const [showTranscript, setShowTranscript] = useState(false)
  const [typed, setTyped] = useState('')
  const [curIndex, setCurIndex] = useState(0)
  const [checked, setChecked] = useState(false)
  const [readyForNext, setReadyForNext] = useState(false)
  const [answered, setAnswered] = useState<boolean[]>(() => new Array(segments.length).fill(false))
  const [correctCount, setCorrectCount] = useState(0)
  const [hintOnWrong, setHintOnWrong] = useState(true)
  const [fullOnWrong, setFullOnWrong] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [pastListOpen, setPastListOpen] = useState(false)
  // Reset 1. cümledeyken de kutuyu açıp cümleyi baştan çalsın diye (cümle numarası değişmese de)
  const [resetTick, setResetTick] = useState(0)
  const playerRef = useRef<MiniPlayerHandle>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  // Öğrenci etkinliği: ilk denemede yanlış yazılan cümleler (sonra doğru tamamlanırsa "ipucuyla")
  const wrongFirstRef = useRef<Set<number>>(new Set())

  const done = curIndex >= segments.length
  const currentSegment = done ? null : segments[curIndex]
  // Transcript ipucu: ünitede ayrı bir transcript yoksa altyazı dosyasındaki cümlelerden kendiliğinden oluşur
  const hintText = unit.transcript || segments.map(sg => sg.text).filter(Boolean).join(' ')

  // Oynatıcının sınırı: o anki cümle. Hepsi bitince altyazıda konuşmanın başladığı yerden
  // bittiği yere kadar — baştaki müzik/efekt hiçbir durumda çalınmaz.
  const speechRange = useMemo(() => {
    const timed = segments.filter(sg => sg.end > sg.start)
    if (timed.length === 0) return null
    return { start: Math.min(...timed.map(sg => sg.start)), end: Math.max(...timed.map(sg => sg.end)) }
  }, [segments])
  const playerSegment = currentSegment
    ? (currentSegment.end > currentSegment.start ? { start: currentSegment.start, end: currentSegment.end } : null)
    : speechRange

  // Reset practice state whenever a different unit's segments load in.
  useEffect(() => {
    setCurIndex(0)
    setAnswered(new Array(segments.length).fill(false))
    setCorrectCount(0)
    wrongFirstRef.current = new Set()
  }, [segments])

  // Load a fresh segment: reset the answer box, and play the new audio range.
  useEffect(() => {
    setTyped('')
    setChecked(false)
    setReadyForNext(false)
    if (currentSegment) {
      playerRef.current?.playSegment(currentSegment.start, currentSegment.end)
      textareaRef.current?.focus()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curIndex, segments, resetTick])

  // Ünitedeki özel isimler (bütün cümlelerden; Units'teki dictation_goster / dictation_sor istisnaları)
  const nameSet = useMemo(
    () => buildNameSet(segments.map(sg => sg.text), { show: unit.dictationNamesShow, ask: unit.dictationNamesAsk }),
    [segments, unit.dictationNamesShow, unit.dictationNamesAsk]
  )
  const sentenceNames = currentSegment ? namesInSentence(currentSegment.text, nameSet) : []
  const check = useMemo(() => (checked && currentSegment ? checkDictation(currentSegment.text, typed, nameSet) : null), [checked, currentSegment, typed, nameSet])
  const allCorrect = check?.allOk ?? false

  function checkAnswer() {
    if (!currentSegment || !typed.trim()) return
    const result = checkDictation(currentSegment.text, typed, nameSet)
    setChecked(true)
    setReadyForNext(result.allOk)
    if (!answered[curIndex]) {
      setAnswered(a => { const next = [...a]; next[curIndex] = true; return next })
      if (result.allOk) setCorrectCount(c => c + 1)
      activityStat('dictation', st => { bump(st, 'written'); if (result.allOk) bump(st, 'first') })
      if (!result.allOk) { wrongFirstRef.current.add(curIndex); activityMiss('dictation', currentSegment.text, typed) }
    } else if (result.allOk && wrongFirstRef.current.has(curIndex)) {
      wrongFirstRef.current.delete(curIndex)
      activityStat('dictation', st => bump(st, 'hinted'))
    }
  }

  function goNext() {
    setCurIndex(i => Math.min(segments.length, i + 1))
  }

  function goPrev() {
    setCurIndex(i => Math.max(0, i - 1))
  }

  // Yalnızca geçilmiş (mevcut dahil) cümlelere atlanabilir — dictation'da
  // öğrenci henüz duymadığı bir cümleyi görmemeli.
  function goToPast(i: number) {
    if (i > curIndex) return
    setCurIndex(i)
  }

  function replay() {
    if (currentSegment) playerRef.current?.playSegment(currentSegment.start, currentSegment.end)
  }

  function handleReset() {
    setCurIndex(0)
    setAnswered(new Array(segments.length).fill(false))
    setCorrectCount(0)
    wrongFirstRef.current = new Set()
    setShowTranscript(false)
    setResetTick(t => t + 1)
  }

  // Keyboard shortcuts: Enter checks/advances, Ctrl+R replays, ←/→ navigate segments.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const inTextarea = document.activeElement === textareaRef.current
      if (inTextarea && e.key === 'Enter') {
        e.preventDefault()
        if (readyForNext) goNext(); else checkAnswer()
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'r') {
        e.preventDefault()
        replay()
      }
      if (e.key === 'ArrowLeft' && !inTextarea) { if (curIndex > 0) goPrev() }
      if (e.key === 'ArrowRight' && !inTextarea) { if (curIndex < segments.length - 1) goNext() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curIndex, readyForNext, typed, answered, segments])

  return (
    <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '680px' }}>
      <BackBtn onClick={onBack} label={unit.title} />

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: MODULE_META.dictation.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>✍️</div>
          <div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '26px', fontWeight: 700, margin: 0 }}>Dictation</h2>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)' }}>{unit.title} · Type what you hear</p>
            {unit.readingTitle && <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--primary)', fontWeight: 500 }}>📖 {unit.readingTitle}</p>}
          </div>
        </div>
        <button onClick={() => setShowSettings(s => !s)} title="Settings" style={{ ...iconBtn, borderRadius: '50%' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M19.14 12.94a7.14 7.14 0 0 0 .06-.94 7.14 7.14 0 0 0-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.03 7.03 0 0 0-1.62-.94l-.36-2.54a.5.5 0 0 0-.5-.42h-3.84a.5.5 0 0 0-.5.42l-.36 2.54c-.59.24-1.13.56-1.62.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58a7.14 7.14 0 0 0-.06.94c0 .32.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.14.24.42.32.6.22l2.39-.96c.49.38 1.03.7 1.62.94l.36 2.54c.05.24.25.42.5.42h3.84c.25 0 .45-.18.5-.42l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.24.1.5 0 .6-.22l1.92-3.32a.5.5 0 0 0-.12-.64zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7" /></svg>
        </button>
      </div>

      {showSettings && (
        <div className="anim-slide-down" style={{ background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: '12px', padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
            <input type="checkbox" checked={hintOnWrong} onChange={e => setHintOnWrong(e.target.checked)} />
            Yanlışta ipucu göster
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
            <input type="checkbox" checked={fullOnWrong} onChange={e => setFullOnWrong(e.target.checked)} />
            Yanlışta tam cevabı göster
          </label>
        </div>
      )}

      {/* Segment progress */}
      {!done && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--muted-foreground)', marginBottom: '6px' }}>
            <span>Segment {curIndex + 1} / {segments.length}</span>
            <span>{correctCount} correct</span>
          </div>
          <div style={{ height: '4px', background: 'var(--muted)', borderRadius: '4px', overflow: 'hidden' }}>
            <div style={{ width: `${(curIndex / segments.length) * 100}%`, height: '100%', background: 'var(--primary)', transition: 'width 0.2s' }} />
          </div>
        </div>
      )}

      {/* Player */}
      <MiniPlayer ref={playerRef} audioUrl={activeAudioUrl} segment={playerSegment} showTranscript={showTranscript} onToggleTranscript={hintText ? () => setShowTranscript(t => !t) : undefined} />

      {showTranscript && hintText && (
        <div className="anim-slide-down" style={{ background: '#FFFBEB', border: '1px solid rgba(245,158,11,0.25)', borderRadius: '12px', padding: '16px 20px' }}>
          <p style={{ margin: '0 0 6px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#F59E0B', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Transcript (Hint)</p>
          <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.7 }}>{hintText}</p>
        </div>
      )}

      {done ? (
        /* ── Completion State ── */
        <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{
            background: '#ECFDF5', border: '1px solid rgba(16,185,129,0.3)',
            borderRadius: '14px', padding: '18px 22px',
            display: 'flex', alignItems: 'center', gap: '14px',
          }}>
            <div style={{
              width: '44px', height: '44px', borderRadius: '50%',
              background: 'var(--success)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="white"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" /></svg>
            </div>
            <div>
              <p style={{ margin: '0 0 2px', fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 700, color: '#065F46' }}>Tebrikler, dersi tamamladın! 🎉</p>
              <p style={{ margin: 0, fontSize: '13px', color: '#047857' }}>{correctCount}/{segments.length} doğru</p>
            </div>
          </div>

          <button onClick={handleReset} style={{
            padding: '12px', borderRadius: '10px',
            border: '1px solid var(--border)', background: 'transparent',
            color: 'var(--muted-foreground)', fontSize: '14px', fontWeight: 500,
            cursor: 'pointer', transition: 'all 0.15s',
          }}>Restart</button>

        </div>
      ) : (
        <>
          <DictNamesBar names={sentenceNames} />

          {/* Input area */}
          <div style={{ position: 'relative' }}>
            <textarea
              ref={textareaRef}
              value={typed}
              onChange={e => { setTyped(e.target.value); setChecked(false); setReadyForNext(false) }}
              placeholder="Type the sentence you hear from the audio…"
              rows={4}
              readOnly={checked && allCorrect}
              style={{
                width: '100%', resize: 'vertical',
                padding: '16px 18px',
                fontFamily: 'var(--font-body)', fontSize: '16px', lineHeight: 1.7,
                color: 'var(--foreground)',
                background: 'var(--card)',
                border: `1.5px solid ${checked ? (allCorrect ? 'rgba(16,185,129,0.5)' : 'rgba(239,68,68,0.4)') : 'var(--border)'}`,
                borderRadius: '14px', outline: 'none',
                boxShadow: '0 1px 4px rgba(15,23,42,0.06)',
                transition: 'border-color 0.2s',
              }}
              onFocus={e => { if (!checked) e.target.style.borderColor = 'rgba(79,70,229,0.5)' }}
              onBlur={e => { if (!checked) e.target.style.borderColor = 'var(--border)' }}
            />
          </div>

          {/* Buttons row */}
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              onClick={() => { if (readyForNext) goNext(); else checkAnswer() }}
              disabled={!typed.trim()}
              style={{
                flex: 1, padding: '12px', borderRadius: '10px', border: 'none',
                background: typed.trim() ? 'var(--primary)' : 'var(--muted)',
                color: typed.trim() ? '#fff' : 'var(--muted-foreground)',
                fontSize: '14px', fontWeight: 600, cursor: typed.trim() ? 'pointer' : 'not-allowed',
                letterSpacing: '0.02em', transition: 'all 0.15s',
              }}
            >{readyForNext ? 'Next →' : 'Check Answer'}</button>
            <button onClick={replay} style={{
              padding: '12px 16px', borderRadius: '10px',
              border: '1px solid var(--border)', background: 'transparent',
              color: 'var(--muted-foreground)', fontSize: '14px', fontWeight: 500,
              cursor: 'pointer', transition: 'all 0.15s',
            }}>Replay ↻</button>
            <button onClick={handleReset} style={{
              padding: '12px 16px', borderRadius: '10px',
              border: '1px solid var(--border)', background: 'transparent',
              color: 'var(--muted-foreground)', fontSize: '14px', fontWeight: 500,
              cursor: 'pointer', transition: 'all 0.15s',
            }}>Reset</button>
          </div>

          {/* Segment nav row */}
          <div style={{ display: 'flex', gap: '10px' }}>
            <button onClick={goPrev} disabled={curIndex === 0} style={{
              flex: 1, padding: '10px', borderRadius: '10px',
              border: '1px solid var(--border)', background: 'transparent',
              color: curIndex === 0 ? 'var(--muted)' : 'var(--muted-foreground)', fontSize: '13px', fontWeight: 500,
              cursor: curIndex === 0 ? 'not-allowed' : 'pointer', transition: 'all 0.15s',
            }}>← Previous</button>
            <button onClick={goNext} style={{
              flex: 1, padding: '10px', borderRadius: '10px',
              border: '1px solid var(--border)', background: 'transparent',
              color: 'var(--muted-foreground)', fontSize: '13px', fontWeight: 500,
              cursor: 'pointer', transition: 'all 0.15s',
            }}>Next →</button>
          </div>
          <p style={{ margin: 0, fontSize: '11px', color: 'var(--muted-foreground)' }}>
            <kbd>Enter</kbd> check · correct then <kbd>Enter</kbd> again for next &nbsp; <kbd>Ctrl+R</kbd> replay &nbsp; <kbd>←</kbd>/<kbd>→</kbd> segments
          </p>

          {/* Geçilen cümleler — sadece o ana kadar gelinen (mevcut dahil) cümleler
              listelenir; henüz duyulmamış cümleler dictation'ın mantığını bozacağı
              için hiç gösterilmez. */}
          {curIndex > 0 && (
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: '14px' }}>
              <button
                onMouseDown={e => e.preventDefault()}
                onClick={() => setPastListOpen(o => !o)}
                style={{
                  background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                  fontSize: '13px', fontWeight: 600, color: MODULE_META.dictation.color,
                  display: 'flex', alignItems: 'center', gap: '6px',
                }}
              >
                Geçilen cümleler {pastListOpen ? '▴' : '▾'}
              </button>
              {pastListOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '300px', overflowY: 'auto', marginTop: '10px' }}>
                  {segments.slice(0, curIndex + 1).map((s, i) => (
                    <button
                      key={i}
                      onClick={() => goToPast(i)}
                      style={{
                        display: 'flex', gap: '10px', textAlign: 'left', width: '100%',
                        padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
                        border: `1px solid ${i === curIndex ? MODULE_META.dictation.color : 'var(--border)'}`,
                        background: i === curIndex ? `${MODULE_META.dictation.color}12` : 'var(--card)',
                      }}
                    >
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: i === curIndex ? MODULE_META.dictation.color : 'var(--muted-foreground)', minWidth: '20px', paddingTop: '1px' }}>{i + 1}</span>
                      <span style={{ fontSize: '13px', lineHeight: 1.5, color: i === curIndex ? 'var(--foreground)' : 'var(--muted-foreground)', fontWeight: i === curIndex ? 600 : 400 }}>{s.text}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Error State ── */}
          {checked && !allCorrect && (
            <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Word-by-word review */}
              <div style={{ background: '#FFF5F5', border: '1px solid rgba(239,68,68,0.2)', borderRadius: '14px', padding: '18px 20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                  <span style={{ fontSize: '18px' }}>⚠️</span>
                  <p style={{ margin: 0, fontWeight: 600, fontSize: '14px', color: '#B91C1C' }}>Some words need correction</p>
                </div>
                <div style={{ marginBottom: check && (hintOnWrong || fullOnWrong || check.notes.length > 0) ? '14px' : 0 }}>
                  {check && <DictChips ops={check.ops} />}
                </div>
                {check && check.notes.length > 0 && <div style={{ marginBottom: hintOnWrong || fullOnWrong ? '14px' : 0 }}><DictNotes notes={check.notes} /></div>}
                {/* Masked/full hint */}
                {fullOnWrong && currentSegment && (
                  <div style={{ background: '#fff', border: '1px dashed rgba(239,68,68,0.3)', borderRadius: '10px', padding: '12px 16px' }}>
                    <p style={{ margin: '0 0 4px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#EF4444', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Correct sentence</p>
                    <p style={{ margin: 0, fontSize: '15px', lineHeight: 1.6, color: '#374151' }}>{currentSegment.text}</p>
                  </div>
                )}
                {!fullOnWrong && hintOnWrong && check && (check.hintParts.length > 0 || check.extras.length > 0) && (
                  <div style={{ background: '#fff', border: '1px dashed rgba(239,68,68,0.3)', borderRadius: '10px', padding: '12px 16px' }}>
                    <p style={{ margin: '0 0 4px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#EF4444', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Hint</p>
                    <DictHintLine parts={check.hintParts} extras={check.extras} />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── Success State ── */}
          {checked && allCorrect && (
            <div className="anim-slide-down" style={{
              background: '#ECFDF5', border: '1px solid rgba(16,185,129,0.3)',
              borderRadius: '14px', padding: '18px 22px',
              display: 'flex', alignItems: 'center', gap: '14px',
            }}>
              <div style={{
                width: '44px', height: '44px', borderRadius: '50%',
                background: 'var(--success)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="white"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" /></svg>
              </div>
              <div>
                <p style={{ margin: '0 0 2px', fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 700, color: '#065F46' }}>Doğru! 🎉</p>
                <p style={{ margin: 0, fontSize: '13px', color: '#047857' }}>Press Enter or Next to continue.</p>
              </div>
            </div>
          )}
          {checked && allCorrect && check && check.notes.length > 0 && <DictNotes notes={check.notes} />}

        </>
      )}
    </div>
  )
}
