// Bütün cümleleri sırayla çalıştıran Dictation ekranı. (App.tsx'ten taşındı.)
import { useEffect, useMemo, useRef, useState } from 'react'
import { AudioIconButton, BackBtn, MODULE_META } from '../ui'
import type { Unit } from '../types'
import { activityMiss, activityStat, bump } from '../../activityStore'
import { answerHint, formatExpectedForDisplay } from '../answerCheck'
import { readAllIndexFromUrl, writeAllIndexToUrl } from '../urlState'

export function DictationAllView({ unit, onBack }: { unit: Unit; onBack: () => void }) {
  const items = useMemo(
    () => (unit.questionChain ?? []).filter(q => q.questionAudioUrl && q.answerEn),
    [unit.questionChain]
  )
  const [index, setIndex] = useState<number>(readAllIndexFromUrl)
  const [typed, setTyped] = useState('')
  // checked: son "Kontrol Et"in sonucu ekranda (öğrenci yazmaya başlayınca kalkar, ünite diktesindeki gibi)
  const [checked, setChecked] = useState(false)
  const [solved, setSolved] = useState(false)       // bu soru doğru tamamlandı
  const [tried, setTried] = useState(false)         // bu soruda ilk deneme yapıldı
  const [wrongFirst, setWrongFirst] = useState(false) // ilk denemede yanlıştı
  const [revealed, setRevealed] = useState(false)   // "Cevabı göster"e basıldı
  const [score, setScore] = useState(0)             // yalnızca ilk denemede doğrular
  const [finished, setFinished] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // Kaçıncı soruda olunduğunu adres satırına yaz — sayfa yenilenince kaldığın
  // yerde kalman için.
  useEffect(() => { writeAllIndexToUrl(index) }, [index])

  function resetQuestion() {
    setTyped('')
    setChecked(false)
    setSolved(false)
    setTried(false)
    setWrongFirst(false)
    setRevealed(false)
  }

  // Ünite gerçekten değiştiğinde (aynı ekran açık kalıp arkadan ünite
  // değişse bile) konumu sıfırla — geri/ileri ile başka ünitenin
  // Dictation All'ına geçildiğinde önceki ünitenin konumunda kalmasın.
  const unitKey = unit.unitId ?? `${unit.title}::${unit.id}`
  useEffect(() => {
    setIndex(0)
    resetQuestion()
    setScore(0)
    setFinished(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitKey])

  // Adresten gelen konum, veriler henüz (Sheet'ten) tam yüklenmeden önceki
  // geçici/kısa listeden uzun olabilir — bu durumda listenin son sorusuna
  // sabitliyoruz ki sayfa çökmesin. Gerçek veri yüklenince (items uzayınca)
  // kayıtlı konum tekrar geçerli olur.
  const safeIndex = items.length > 0 ? Math.min(index, items.length - 1) : 0
  const current = items[safeIndex]
  const fixes = solved && current ? answerHint(current.answerEn || '', typed).fixes : []
  const hint = checked && !solved && current ? answerHint(current.answerEn || '', typed) : null

  function check() {
    if (!current || solved || !typed.trim()) return
    const res = answerHint(current.answerEn || '', typed)
    const ok = res.allOk
    setChecked(true)
    if (!tried) {
      setTried(true)
      if (ok) setScore(s => s + 1)
      else setWrongFirst(true)
      activityStat('dictationAll', st => { bump(st, 'written'); if (ok) bump(st, 'first') })
      if (!ok) activityMiss('dictationAll', res.target, typed)
    } else if (ok && wrongFirst) {
      activityStat('dictationAll', st => bump(st, 'hinted'))
    }
    if (ok) setSolved(true)
    else setTimeout(() => inputRef.current?.focus(), 0)
  }

  function next() {
    if (index + 1 >= items.length) {
      setFinished(true)
      return
    }
    setIndex(i => i + 1)
    resetQuestion()
    setTimeout(() => inputRef.current?.focus(), 0)
  }

  function restart() {
    setIndex(0)
    resetQuestion()
    setScore(0)
    setFinished(false)
    setTimeout(() => inputRef.current?.focus(), 0)
  }

  const showWrong = checked && !solved
  const canCheck = !solved && !!typed.trim()
  const isLast = index + 1 >= items.length
  const ghostBtn: React.CSSProperties = {
    flex: 1, padding: '10px', borderRadius: '10px',
    border: '1px solid var(--border)', background: 'transparent',
    color: 'var(--muted-foreground)', fontSize: '13px', fontWeight: 500,
    cursor: 'pointer', transition: 'all 0.15s',
  }

  return (
    <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '560px' }}>
      <BackBtn onClick={onBack} label={unit.title} />

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: MODULE_META.dictation.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>✍️</div>
        <div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '26px', fontWeight: 700, margin: 0 }}>Dictation All</h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)' }}>{unit.title} · soruyu dinle, cevabı yaz</p>
        </div>
      </div>

      {items.length === 0 ? (
        <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '14px', padding: '24px', textAlign: 'center' }}>
          <p style={{ margin: 0, fontSize: '14px', color: 'var(--muted-foreground)' }}>Henüz içerik eklenmemiş, sorular Sheet'e girildikçe burada görünecek.</p>
        </div>
      ) : finished ? (
        <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '16px', padding: '32px 24px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '16px', alignItems: 'center' }}>
          <p style={{ margin: 0, fontSize: '15px', color: 'var(--muted-foreground)' }}>Tamamlandı</p>
          <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '40px', fontWeight: 800, color: score === items.length ? 'var(--success)' : 'var(--foreground)' }}>
            {score} / {items.length}
          </p>
          <p style={{ margin: '-8px 0 0', fontSize: '13px', color: 'var(--muted-foreground)' }}>ilk denemede doğru</p>
          <button onClick={restart} style={{
            padding: '10px 24px', borderRadius: '10px', border: 'none',
            background: MODULE_META.dictation.color, color: '#fff', fontSize: '14px', fontWeight: 600, cursor: 'pointer',
          }}>Tekrar başla</button>
        </div>
      ) : (
        <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted-foreground)', fontFamily: 'var(--font-mono)' }}>Soru {safeIndex + 1} / {items.length}</p>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted-foreground)' }}>Skor: {score}</p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', justifyContent: 'center', padding: '12px 0' }}>
            {current.questionAudioUrl && <AudioIconButton src={current.questionAudioUrl} bg={MODULE_META.dictation.color} />}
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)' }}>Soruyu dinle</p>
          </div>

          <input
            ref={inputRef}
            type="text"
            value={typed}
            onChange={e => { setTyped(e.target.value); setChecked(false) }}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); solved ? next() : check() } }}
            readOnly={solved}
            placeholder="Cevabı buraya yaz…"
            style={{
              width: '100%', boxSizing: 'border-box', padding: '14px 16px', borderRadius: '12px',
              border: `1.5px solid ${solved ? 'rgba(16,185,129,0.5)' : showWrong ? 'rgba(239,68,68,0.5)' : 'var(--border)'}`,
              background: solved ? '#ECFDF5' : showWrong ? '#FEF2F2' : '#fff',
              fontSize: '15px', color: 'var(--foreground)', outline: 'none',
            }}
          />

          {solved && (
            <div style={{ padding: '14px 16px', borderRadius: '12px', background: '#ECFDF5', border: '1px solid rgba(16,185,129,0.3)' }}>
              <p style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: '#059669' }}>{wrongFirst ? 'Doğru! ✓ Düzelttin.' : 'Doğru! ✓'}</p>
              {fixes.length > 0 && <p style={{ margin: '8px 0 0', fontSize: '14px', lineHeight: 1.5, color: 'var(--foreground)' }}>💡 Kesme işaretini unutma: <b>{fixes.join(', ')}</b></p>}
            </div>
          )}

          {showWrong && hint && (
            <div className="anim-slide-down" style={{ padding: '14px 16px', borderRadius: '12px', background: '#FEF2F2', border: '1px solid rgba(239,68,68,0.3)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <p style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: '#DC2626' }}>Tam değil. Düzelt ve yeniden kontrol et.</p>
              {hint.parts.length > 0 && (
                <div style={{ background: '#fff', border: '1px dashed rgba(239,68,68,0.3)', borderRadius: '10px', padding: '12px 16px' }}>
                  <p style={{ margin: '0 0 4px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#EF4444', textTransform: 'uppercase', letterSpacing: '0.1em' }}>İpucu</p>
                  <p style={{ margin: 0, fontSize: '15px', lineHeight: 1.6, fontFamily: 'var(--font-mono)', overflowWrap: 'anywhere' }}>
                    {hint.parts.map((p, i) => {
                      if (p.kind === 'ok') return <span key={i} style={{ color: '#374151' }}>{p.word} </span>
                      if (p.kind === 'hint') return <span key={i} style={{ color: '#15803D', fontWeight: 700 }}>{p.word} </span>
                      return <span key={i} style={{ color: 'var(--muted-foreground)' }}>{p.word} </span>
                    })}
                  </p>
                  {hint.extra && <p style={{ margin: '6px 0 0', fontSize: '13px', color: '#B91C1C' }}>Cümlenin sonunda fazladan kelime var.</p>}
                </div>
              )}
            </div>
          )}

          {revealed && !solved && (
            <div style={{ padding: '14px 16px', borderRadius: '12px', background: '#FFFBEB', border: '1px solid rgba(245,158,11,0.3)' }}>
              <p style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: '#B45309' }}>Doğru cevap:</p>
              <p style={{ margin: '4px 0 0', fontSize: '14px', color: '#78350F' }}>{formatExpectedForDisplay(current.answerEn || '')}</p>
              <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#92400E' }}>Şimdi kendin yaz ve kontrol et.</p>
            </div>
          )}

          <button
            onClick={solved ? next : check}
            disabled={!solved && !canCheck}
            style={{
              padding: '12px', borderRadius: '10px', border: 'none',
              background: (!solved && !canCheck) ? 'var(--muted)' : MODULE_META.dictation.color,
              color: (!solved && !canCheck) ? 'var(--muted-foreground)' : '#fff',
              fontSize: '14px', fontWeight: 600,
              cursor: (!solved && !canCheck) ? 'not-allowed' : 'pointer',
            }}
          >
            {solved ? (isLast ? 'Bitir' : 'Sonraki') : 'Kontrol Et'}
          </button>

          {!solved && (
            <div style={{ display: 'flex', gap: '10px' }}>
              {wrongFirst && !revealed && (
                <button onClick={() => { setRevealed(true); setTimeout(() => inputRef.current?.focus(), 0) }} style={ghostBtn}>Cevabı göster</button>
              )}
              <button onClick={next} style={ghostBtn}>{isLast ? 'Bitir' : 'Sonraki →'}</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
