// Ünite sayfası: ünitenin kartları (Grammar, Audio, Dictation, Shadowing, Drill,
// Sahne…) ve hafıza bölümü. (App.tsx'ten taşındı.)
import { BackBtn, Chip, MODULE_META } from '../ui'
import type { GrammarSlotMeta, Level, Unit } from '../types'
import { UnitMemorySection } from '../../memoryShared'
import type { MemoryItem } from '../../memoryShared'

export function UnitDetailView({ unit, level, onBack, onModule, onGrammar, onQuestion, onDialogue, onDictationAll, onShadowingAll, onDrill, onScene, grammarSlots, memoryItems }: {
  unit: Unit
  level: Level
  onBack: () => void
  onModule: (m: keyof typeof MODULE_META) => void
  onGrammar: (slot: number) => void
  onQuestion: (index: number) => void
  onDialogue: (index: number) => void
  onDictationAll: () => void
  onShadowingAll: () => void
  onDrill: () => void
  onScene: () => void
  grammarSlots: GrammarSlotMeta[] | null  // null = sheet yok, tek kart fallback
  memoryItems?: MemoryItem[]  // bu üniteye ait hafıza öğeleri (yoksa bölüm görünmez)
}) {
  return (
    <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      <BackBtn onClick={onBack} label="All Units" />

      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px' }}>
          <span style={{
            fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--primary)',
            background: 'rgba(79,70,229,0.1)', padding: '3px 9px', borderRadius: '5px', letterSpacing: '0.06em',
          }}>{unit.unitLabel ?? `Unit ${unit.id}`}</span>
          <span style={{ fontSize: '12px', color: 'var(--muted-foreground)' }}>{unit.topic}</span>
        </div>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '32px', fontWeight: 700, margin: '0 0 6px' }}>{unit.title}</h2>
        <p style={{ margin: 0, fontSize: '14px', color: 'var(--muted-foreground)' }}>{unit.freeModule ? unit.grammar : <>Grammar focus: {unit.grammar}</>}</p>
      </div>

      {unit.dialogueChain ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
          {unit.dialogueChain.map((d, i) => (
            <button
              key={i}
              onClick={() => onDialogue(i)}
              style={{
                textAlign: 'left', background: 'var(--card)',
                border: '1px solid var(--border)', borderRadius: '16px',
                padding: '24px', cursor: 'pointer',
                boxShadow: '0 1px 5px rgba(15,23,42,0.06)',
                transition: 'all 0.18s', display: 'flex', flexDirection: 'column', gap: '14px',
              }}
              onMouseEnter={e => { e.currentTarget.style.boxShadow = `0 6px 24px ${MODULE_META.audio.color}22`; e.currentTarget.style.borderColor = `${MODULE_META.audio.color}44` }}
              onMouseLeave={e => { e.currentTarget.style.boxShadow = '0 1px 5px rgba(15,23,42,0.06)'; e.currentTarget.style.borderColor = 'var(--border)' }}
            >
              <div style={{
                width: '48px', height: '48px', borderRadius: '12px',
                background: MODULE_META.audio.bg, display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '22px',
              }}>💬</div>
              <div>
                <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 700, margin: '0 0 4px' }}>{d.title}</h3>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)', lineHeight: 1.5 }}>{d.description}</p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill={MODULE_META.audio.color}><path d="M10 17l5-5-5-5v10z" /></svg>
              </div>
            </button>
          ))}
        </div>
      ) : unit.questionChain ? (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
          {unit.questionChain.map((q, i) => (
            <button
              key={i}
              onClick={() => onQuestion(i)}
              style={{
                textAlign: 'left', background: 'var(--card)',
                border: '1px solid var(--border)', borderRadius: '16px',
                padding: '24px', cursor: 'pointer',
                boxShadow: '0 1px 5px rgba(15,23,42,0.06)',
                transition: 'all 0.18s', display: 'flex', flexDirection: 'column', gap: '14px',
              }}
              onMouseEnter={e => { e.currentTarget.style.boxShadow = `0 6px 24px ${MODULE_META.grammar.color}22`; e.currentTarget.style.borderColor = `${MODULE_META.grammar.color}44` }}
              onMouseLeave={e => { e.currentTarget.style.boxShadow = '0 1px 5px rgba(15,23,42,0.06)'; e.currentTarget.style.borderColor = 'var(--border)' }}
            >
              <div style={{
                width: '48px', height: '48px', borderRadius: '12px',
                background: MODULE_META.grammar.bg, display: 'flex', alignItems: 'center', justifyContent: 'center',
                fontSize: '22px',
              }}>📖</div>
              <div>
                <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 700, margin: '0 0 4px' }}>{q.label}</h3>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)', lineHeight: 1.5 }}>{q.question}</p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill={MODULE_META.grammar.color}><path d="M10 17l5-5-5-5v10z" /></svg>
              </div>
            </button>
          ))}

          <button
            onClick={onDictationAll}
            style={{
              textAlign: 'left', background: 'var(--card)',
              border: `1.5px solid ${MODULE_META.dictation.color}33`, borderRadius: '16px',
              padding: '24px', cursor: 'pointer',
              boxShadow: '0 1px 5px rgba(15,23,42,0.06)',
              transition: 'all 0.18s', display: 'flex', flexDirection: 'column', gap: '14px',
            }}
            onMouseEnter={e => { e.currentTarget.style.boxShadow = `0 6px 24px ${MODULE_META.dictation.color}22`; e.currentTarget.style.borderColor = `${MODULE_META.dictation.color}66` }}
            onMouseLeave={e => { e.currentTarget.style.boxShadow = '0 1px 5px rgba(15,23,42,0.06)'; e.currentTarget.style.borderColor = `${MODULE_META.dictation.color}33` }}
          >
            <div style={{
              width: '48px', height: '48px', borderRadius: '12px',
              background: MODULE_META.dictation.bg, display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '22px',
            }}>✍️</div>
            <div>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 700, margin: '0 0 4px' }}>Dictation All</h3>
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)', lineHeight: 1.5 }}>Her sorunun sesini dinle, cevabı yaz — ne kadar hatırladığını gör.</p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill={MODULE_META.dictation.color}><path d="M10 17l5-5-5-5v10z" /></svg>
            </div>
          </button>

          <button
            onClick={onShadowingAll}
            style={{
              textAlign: 'left', background: 'var(--card)',
              border: `1.5px solid ${MODULE_META.shadowing.color}33`, borderRadius: '16px',
              padding: '24px', cursor: 'pointer',
              boxShadow: '0 1px 5px rgba(15,23,42,0.06)',
              transition: 'all 0.18s', display: 'flex', flexDirection: 'column', gap: '14px',
            }}
            onMouseEnter={e => { e.currentTarget.style.boxShadow = `0 6px 24px ${MODULE_META.shadowing.color}22`; e.currentTarget.style.borderColor = `${MODULE_META.shadowing.color}66` }}
            onMouseLeave={e => { e.currentTarget.style.boxShadow = '0 1px 5px rgba(15,23,42,0.06)'; e.currentTarget.style.borderColor = `${MODULE_META.shadowing.color}33` }}
          >
            <div style={{
              width: '48px', height: '48px', borderRadius: '12px',
              background: MODULE_META.shadowing.bg, display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: '22px',
            }}>🎙️</div>
            <div>
              <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 700, margin: '0 0 4px' }}>Shadowing All</h3>
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)', lineHeight: 1.5 }}>Soruyu sesli dinle, yüksek sesle tekrar et — cevabı istediğinde gör.</p>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill={MODULE_META.shadowing.color}><path d="M10 17l5-5-5-5v10z" /></svg>
            </div>
          </button>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '16px' }}>
          {(Object.entries(MODULE_META) as [keyof typeof MODULE_META, typeof MODULE_META[keyof typeof MODULE_META]][])
            .filter(([key]) => !unit.hiddenModules?.includes(key))
            .flatMap(([key, meta]) => {
              const isModuleLocked = !!unit.moduleLocks?.[key]

              // Grammar kartı: sheet'te slot varsa her slot ayrı kart
              if (key === 'grammar') {
                const slots = (!isModuleLocked && grammarSlots && grammarSlots.length > 0)
                  ? grammarSlots
                  : [{ slot: 1, label: 'Grammar', description: 'Rules, patterns, and examples explained clearly.', blocks: [] }]

                return slots.map(slotMeta => (
                  <button
                    key={`grammar-slot-${slotMeta.slot}`}
                    onClick={() => { if (isModuleLocked) return; onGrammar(slotMeta.slot) }}
                    disabled={isModuleLocked}
                    style={{
                      textAlign: 'left', background: isModuleLocked ? 'var(--secondary)' : 'var(--card)',
                      border: '1px solid var(--border)', borderRadius: '16px',
                      padding: '24px', cursor: isModuleLocked ? 'not-allowed' : 'pointer',
                      boxShadow: isModuleLocked ? 'none' : '0 1px 5px rgba(15,23,42,0.06)',
                      opacity: isModuleLocked ? 0.55 : 1,
                      transition: 'all 0.18s', display: 'flex', flexDirection: 'column', gap: '14px',
                      position: 'relative',
                    }}
                    onMouseEnter={e => { if (!isModuleLocked) { e.currentTarget.style.boxShadow = `0 6px 24px ${meta.color}22`; e.currentTarget.style.borderColor = `${meta.color}44` } }}
                    onMouseLeave={e => { e.currentTarget.style.boxShadow = isModuleLocked ? 'none' : '0 1px 5px rgba(15,23,42,0.06)'; e.currentTarget.style.borderColor = 'var(--border)' }}
                  >
                    {isModuleLocked && (
                      <div style={{ position: 'absolute', top: '14px', right: '14px', color: 'var(--muted-foreground)', fontSize: '14px' }}>🔒</div>
                    )}
                    <div style={{
                      width: '48px', height: '48px', borderRadius: '12px',
                      background: meta.bg, display: 'flex', alignItems: 'center', justifyContent: 'center',
                      fontSize: '22px',
                    }}>{meta.icon}</div>
                    <div>
                      <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 700, margin: '0 0 4px', color: isModuleLocked ? 'var(--muted-foreground)' : 'var(--foreground)' }}>
                        {slotMeta.label}
                      </h3>
                      <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)', lineHeight: 1.5 }}>
                        {slotMeta.description}
                      </p>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <Chip label={meta.label} color={meta.color} bg={meta.bg} />
                      {!isModuleLocked && <svg width="18" height="18" viewBox="0 0 24 24" fill={meta.color}><path d="M10 17l5-5-5-5v10z" /></svg>}
                    </div>
                  </button>
                ))
              }

              // Diğer modüller: tek kart, eskisi gibi
              return [(
                <button
                  key={key}
                  onClick={() => { if (isModuleLocked) return; if (key === 'drill') onDrill(); else if (key === 'scene') onScene(); else onModule(key) }}
                  disabled={isModuleLocked}
                  style={{
                    textAlign: 'left', background: isModuleLocked ? 'var(--secondary)' : 'var(--card)',
                    border: '1px solid var(--border)', borderRadius: '16px',
                    padding: '24px', cursor: isModuleLocked ? 'not-allowed' : 'pointer',
                    boxShadow: isModuleLocked ? 'none' : '0 1px 5px rgba(15,23,42,0.06)',
                    opacity: isModuleLocked ? 0.55 : 1,
                    transition: 'all 0.18s', display: 'flex', flexDirection: 'column', gap: '14px',
                    position: 'relative',
                  }}
                  onMouseEnter={e => { if (!isModuleLocked) { e.currentTarget.style.boxShadow = `0 6px 24px ${meta.color}22`; e.currentTarget.style.borderColor = `${meta.color}44` } }}
                  onMouseLeave={e => { e.currentTarget.style.boxShadow = isModuleLocked ? 'none' : '0 1px 5px rgba(15,23,42,0.06)'; e.currentTarget.style.borderColor = 'var(--border)' }}
                >
                  {isModuleLocked && (
                    <div style={{ position: 'absolute', top: '14px', right: '14px', color: 'var(--muted-foreground)', fontSize: '14px' }}>🔒</div>
                  )}
                  <div style={{
                    width: '48px', height: '48px', borderRadius: '12px',
                    background: meta.bg, display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: '22px',
                  }}>{meta.icon}</div>
                  <div>
                    <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 700, margin: '0 0 4px', color: isModuleLocked ? 'var(--muted-foreground)' : 'var(--foreground)' }}>{meta.label}</h3>
                    <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)', lineHeight: 1.5 }}>
                      {key === 'audio' && (unit.passiveVideo ? 'Watch the video.' : 'Listen to native speakers with speed control.')}
                      {key === 'dictation' && (isModuleLocked ? 'Content coming later for this unit.' : 'Type what you hear and check your accuracy.')}
                      {key === 'shadowing' && (isModuleLocked ? 'Content coming later for this unit.' : 'Record yourself and compare with the original.')}
                      {key === 'drill' && (isModuleLocked ? 'Drill content will be added after this lesson is taught.' : 'Retrieval practice — produce, check, repeat.')}
                      {key === 'scene' && (isModuleLocked ? 'Bu ünite için sahne henüz eklenmedi.' : 'Hikâyenin içinde konuş, tekrar et, kendi cümleni kur.')}
                    </p>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Chip label={meta.label} color={meta.color} bg={meta.bg} />
                    {!isModuleLocked && <svg width="18" height="18" viewBox="0 0 24 24" fill={meta.color}><path d="M10 17l5-5-5-5v10z" /></svg>}
                  </div>
                </button>
              )]
            })}

        </div>
      )}

      {/* Memory: bu ünitenin hafıza öğeleri */}
      <UnitMemorySection items={memoryItems ?? []} />

    </div>
  )
}
