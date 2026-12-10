// Bütün cümleleri sırayla çalıştıran Shadowing ekranı. (App.tsx'ten taşındı.)
import { useEffect, useMemo, useState } from 'react'
import { AudioIconButton, BackBtn, MODULE_META } from '../ui'
import type { Unit } from '../types'
import { readAllIndexFromUrl, writeAllIndexToUrl } from '../urlState'

export function ShadowingAllView({ unit, onBack }: { unit: Unit; onBack: () => void }) {
  const items = useMemo(
    () => (unit.questionChain ?? []).filter(q => q.questionAudioUrl && q.answerEn),
    [unit.questionChain]
  )
  const [index, setIndex] = useState<number>(readAllIndexFromUrl)
  const [revealed, setRevealed] = useState(false)
  const [listOpen, setListOpen] = useState(false)

  // Kaçıncı soruda olunduğunu adres satırına yaz — sayfa yenilenince kaldığın
  // yerde kalman için.
  useEffect(() => { writeAllIndexToUrl(index) }, [index])

  // Ünite gerçekten değiştiğinde (aynı ekran açık kalıp arkadan ünite
  // değişse bile) konumu sıfırla — geri/ileri ile başka ünitenin
  // Shadowing All'ına geçildiğinde önceki ünitenin konumunda kalmasın.
  const unitKey = unit.unitId ?? `${unit.title}::${unit.id}`
  useEffect(() => {
    setIndex(0)
    setRevealed(false)
    setListOpen(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitKey])

  const safeIndex = items.length > 0 ? Math.min(index, items.length - 1) : 0
  const current = items[safeIndex]
  const isLast = safeIndex + 1 >= items.length

  function jumpTo(i: number) {
    setIndex(i)
    setRevealed(false)
  }

  function next() {
    if (isLast) return
    setIndex(i => i + 1)
    setRevealed(false)
  }

  function prev() {
    if (index === 0) return
    setIndex(i => i - 1)
    setRevealed(false)
  }

  function restart() {
    setIndex(0)
    setRevealed(false)
  }

  return (
    <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '560px' }}>
      <BackBtn onClick={onBack} label={unit.title} />

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: MODULE_META.shadowing.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>🎙️</div>
        <div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '26px', fontWeight: 700, margin: 0 }}>Shadowing All</h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)' }}>{unit.title} · soruyu dinle, yüksek sesle tekrar et</p>
        </div>
      </div>

      {items.length === 0 ? (
        <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '14px', padding: '24px', textAlign: 'center' }}>
          <p style={{ margin: 0, fontSize: '14px', color: 'var(--muted-foreground)' }}>Henüz içerik eklenmemiş, sorular Sheet'e girildikçe burada görünecek.</p>
        </div>
      ) : (
        <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted-foreground)', fontFamily: 'var(--font-mono)' }}>Soru {safeIndex + 1} / {items.length}</p>
          </div>

          {/* Soruyu dinle */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              {current.questionAudioUrl && <AudioIconButton src={current.questionAudioUrl} bg={MODULE_META.shadowing.color} />}
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)' }}>Soruyu dinle, yüksek sesle tekrar et</p>
            </div>
            <p style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: 'var(--foreground)', lineHeight: 1.5 }}>{current.question}</p>
          </div>

          {/* Cevabı gör */}
          {!revealed ? (
            <button
              onClick={() => setRevealed(true)}
              style={{
                padding: '12px', borderRadius: '10px', border: `1.5px solid ${MODULE_META.shadowing.color}55`,
                background: `${MODULE_META.shadowing.color}0d`,
                color: MODULE_META.shadowing.color, fontSize: '14px', fontWeight: 600, cursor: 'pointer',
              }}
            >
              👁 Cevabı Gör
            </button>
          ) : (
            <div style={{
              padding: '14px 16px', borderRadius: '12px',
              background: '#ECFDF5', border: '1px solid rgba(16,185,129,0.3)',
              display: 'flex', flexDirection: 'column', gap: '6px',
            }}>
              <p style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: '#059669' }}>Cevap</p>
              <p style={{ margin: 0, fontSize: '15px', color: 'var(--foreground)' }}>{current.answerEn}</p>
              {current.answerAudioUrl && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px' }}>
                  <AudioIconButton src={current.answerAudioUrl} bg={MODULE_META.shadowing.color} />
                  <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted-foreground)' }}>Cevabı da dinle</p>
                </div>
              )}
            </div>
          )}

          {/* Önceki / Sonraki / Tekrar başla */}
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              onClick={prev}
              disabled={index === 0}
              style={{
                flex: 1, padding: '12px', borderRadius: '10px',
                border: `1.5px solid ${MODULE_META.shadowing.color}55`,
                background: 'transparent',
                color: index === 0 ? 'var(--muted-foreground)' : MODULE_META.shadowing.color,
                borderColor: index === 0 ? 'var(--border)' : `${MODULE_META.shadowing.color}55`,
                fontSize: '14px', fontWeight: 600,
                cursor: index === 0 ? 'not-allowed' : 'pointer',
              }}
            >
              ← Önceki
            </button>
            {isLast ? (
              <button
                onClick={restart}
                style={{
                  flex: 1, padding: '12px', borderRadius: '10px', border: 'none',
                  background: MODULE_META.shadowing.color, color: '#fff',
                  fontSize: '14px', fontWeight: 600, cursor: 'pointer',
                }}
              >
                Tekrar başla
              </button>
            ) : (
              <button
                onClick={next}
                style={{
                  flex: 1, padding: '12px', borderRadius: '10px', border: 'none',
                  background: MODULE_META.shadowing.color, color: '#fff',
                  fontSize: '14px', fontWeight: 600, cursor: 'pointer',
                }}
              >
                Sonraki →
              </button>
            )}
          </div>

          {/* Soru listesi — istediğin soruya direkt atla */}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: '14px' }}>
            <button
              onClick={() => setListOpen(o => !o)}
              style={{
                background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                fontSize: '13px', fontWeight: 600, color: MODULE_META.shadowing.color,
                display: 'flex', alignItems: 'center', gap: '6px',
              }}
            >
              Soru listesi {listOpen ? '▴' : '▾'}
            </button>
            {listOpen && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '300px', overflowY: 'auto', marginTop: '10px' }}>
                {items.map((q, i) => (
                  <button
                    key={i}
                    onClick={() => jumpTo(i)}
                    style={{
                      display: 'flex', gap: '10px', textAlign: 'left', width: '100%',
                      padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
                      border: `1px solid ${i === index ? MODULE_META.shadowing.color : 'var(--border)'}`,
                      background: i === index ? `${MODULE_META.shadowing.color}12` : 'var(--card)',
                    }}
                  >
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: i === index ? MODULE_META.shadowing.color : 'var(--muted-foreground)', minWidth: '20px', paddingTop: '1px' }}>{i + 1}</span>
                    <span style={{ fontSize: '13px', lineHeight: 1.5, color: i === index ? 'var(--foreground)' : 'var(--muted-foreground)', fontWeight: i === index ? 600 : 400 }}>{q.question}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
