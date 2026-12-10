// Grup panosu: seçili seviyenin ünite listesi ve ilerleme özeti. (App.tsx'ten taşındı.)
import { Chip, LEVEL_META, MODULE_META } from '../ui'
import type { Level, Unit } from '../types'
import { UnutmamaStrip } from '../../UnutmamaView'

export function DashboardView({ level, units, loading, onSelectUnit, onMemory, memoryCounts, unutmama }: {
  level: Level
  units: Unit[]
  loading?: boolean   // ünite listesi henüz gelmedi (ilk açılış)
  onSelectUnit: (u: Unit) => void
  onMemory?: () => void
  memoryCounts?: Record<string, number>
  unutmama?: { status: 'loading' | 'ok' | 'error'; due: number; onClick: () => void }
}) {
  const countedUnits = units.filter(u => !u.freeModule)   // Free Module kartı ilerleme sayısına girmez
  return (
    <div className="anim-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '28px' }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '12px' }}>
        <div>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '28px', fontWeight: 700, margin: '0 0 4px', color: 'var(--foreground)' }}>
            {LEVEL_META[level].label}
          </h1>
          <p style={{ margin: 0, fontSize: '14px', color: 'var(--muted-foreground)' }}>
            {loading
              ? 'Üniteler yükleniyor…'
              : <>{countedUnits.filter(u => u.completed).length} of {countedUnits.length} units completed · {countedUnits.length ? Math.round(countedUnits.filter(u => u.completed).length / countedUnits.length * 100) : 0}% progress</>}
          </p>
        </div>
        {onMemory && (
          <button onClick={onMemory} className="nc-mybrain-btn" style={{
            flexShrink: 0, display: 'flex', alignItems: 'center', gap: '7px',
            background: 'var(--primary)', border: 0, borderRadius: '999px',
            padding: '8px 16px', fontSize: '13px', fontWeight: 700, color: '#fff', cursor: 'pointer',
          }}>
            <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
              <path d="M9.5 3.5c-1.8 0-3.2 1.3-3.4 3-1.4.4-2.4 1.7-2.4 3.2 0 .7.2 1.3.6 1.9-.5.6-.8 1.4-.8 2.2 0 1.6 1.1 2.9 2.6 3.3.1 1.7 1.5 3 3.2 3 .7 0 1.3-.2 1.8-.5" />
              <path d="M12 4.3v14.9" />
              <path d="M14.5 3.5c1.8 0 3.2 1.3 3.4 3 1.4.4 2.4 1.7 2.4 3.2 0 .7-.2 1.3-.6 1.9.5.6.8 1.4.8 2.2 0 1.6-1.1 2.9-2.6 3.3-.1 1.7-1.5 3-3.2 3-.7 0-1.3-.2-1.8-.5" />
            </svg>
            My Brain
          </button>
        )}
      </div>

      {/* Unutmama (tekrar) şeridi — sadece Kişisel (P) bölümünde */}
      {unutmama && <UnutmamaStrip status={unutmama.status} due={unutmama.due} onClick={unutmama.onClick} />}

      {/* Overall progress bar */}
      <div style={{ height: '6px', background: 'var(--muted)', borderRadius: '6px', overflow: 'hidden' }}>
        <div style={{
          width: `${countedUnits.length ? (countedUnits.filter(u => u.completed).length / countedUnits.length) * 100 : 0}%`,
          height: '100%', background: 'linear-gradient(90deg, var(--primary), #818CF8)',
          borderRadius: '6px', transition: 'width 0.6s ease',
        }} />
      </div>

      {/* Grid */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fill, minmax(240px, 1fr))',
        gap: '14px',
      }}>
        {loading && [0, 1, 2].map(i => (
          <div key={`yukleniyor-${i}`} aria-hidden style={{
            height: '120px', borderRadius: '14px', border: '1px solid var(--border)',
            background: 'var(--secondary)', opacity: 0.6,
          }} />
        ))}
        {!loading && units.filter(u => !((level === 'A1' || level === 'A2') && u.locked)).map(unit => {
          const isLocked = unit.locked
          return (
            <button
              key={unit.id}
              onClick={() => !isLocked && onSelectUnit(unit)}
              style={{
                textAlign: 'left', background: isLocked ? 'var(--secondary)' : 'var(--card)',
                border: `1px solid ${unit.completed ? 'rgba(16,185,129,0.25)' : isLocked ? 'var(--border)' : 'var(--border)'}`,
                borderRadius: '14px', padding: '16px',
                cursor: isLocked ? 'not-allowed' : 'pointer',
                boxShadow: isLocked ? 'none' : '0 1px 4px rgba(15,23,42,0.06)',
                transition: 'all 0.18s', opacity: isLocked ? 0.55 : 1,
                display: 'flex', flexDirection: 'column', gap: '10px',
                position: 'relative', overflow: 'hidden',
              }}
              onMouseEnter={e => { if (!isLocked) { e.currentTarget.style.boxShadow = '0 4px 16px rgba(79,70,229,0.14)'; e.currentTarget.style.borderColor = 'rgba(79,70,229,0.3)' } }}
              onMouseLeave={e => { e.currentTarget.style.boxShadow = isLocked ? 'none' : '0 1px 4px rgba(15,23,42,0.06)'; e.currentTarget.style.borderColor = unit.completed ? 'rgba(16,185,129,0.25)' : 'var(--border)' }}
            >
              {unit.completed && (
                <div style={{
                  position: 'absolute', top: '10px', right: '10px',
                  width: '20px', height: '20px', borderRadius: '50%',
                  background: 'var(--success)', display: 'flex', alignItems: 'center', justifyContent: 'center',
                }}>
                  <svg width="11" height="11" viewBox="0 0 24 24" fill="white"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" /></svg>
                </div>
              )}
              {isLocked && (
                <div style={{ position: 'absolute', top: '10px', right: '10px', color: 'var(--muted-foreground)', fontSize: '14px' }}>🔒</div>
              )}

              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{
                  fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 500,
                  color: 'var(--primary)', background: 'rgba(79,70,229,0.08)',
                  padding: '2px 7px', borderRadius: '4px', letterSpacing: '0.06em',
                }}>
                  {unit.unitLabel ?? `Unit ${unit.id}`}
                </span>
                <span style={{ fontSize: '10px', color: 'var(--muted-foreground)', fontFamily: 'var(--font-mono)' }}>{unit.topic}</span>
              </div>

              <div>
                <h3 style={{
                  fontFamily: 'var(--font-display)', fontSize: '15px', fontWeight: 600,
                  margin: '0 0 4px', lineHeight: 1.3, color: isLocked ? 'var(--muted-foreground)' : 'var(--foreground)',
                }}>{unit.title}</h3>
                <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted-foreground)', lineHeight: 1.4 }}>
                  {unit.grammar}
                </p>
              </div>

              {/* Module chips */}
              <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                {(Object.keys(MODULE_META) as (keyof typeof MODULE_META)[]).filter(k => !unit.freeModule || !unit.hiddenModules?.includes(k)).map(k => (
                  <Chip key={k} label={MODULE_META[k].label} color={MODULE_META[k].color} bg={MODULE_META[k].bg} />
                ))}
              </div>

              {/* Memory: bu üniteye ait hafıza öğesi sayısı */}
              {(memoryCounts?.[unit.unitId ?? ''] ?? 0) > 0 && (
                <div style={{ display: 'flex' }}>
                  <span style={{
                    fontFamily: 'var(--font-mono)', fontSize: '10px', fontWeight: 500,
                    color: 'var(--primary)', background: 'rgba(79,70,229,0.08)',
                    padding: '2px 8px', borderRadius: '999px', letterSpacing: '0.04em',
                  }}>
                    My Brain · {memoryCounts?.[unit.unitId ?? '']} {memoryCounts?.[unit.unitId ?? ''] === 1 ? 'item' : 'items'}
                  </span>
                </div>
              )}

              {/* Progress bar */}
              {unit.progress > 0 && (
                <div style={{ height: '3px', background: 'var(--muted)', borderRadius: '3px', overflow: 'hidden' }}>
                  <div style={{ width: `${unit.progress}%`, height: '100%', background: 'var(--success)', borderRadius: '3px' }} />
                </div>
              )}
            </button>
          )
        })}
      </div>
    </div>
  )
}
