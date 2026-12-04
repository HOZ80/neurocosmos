// Birçok ekranın kullandığı küçük ortak parçalar: geri düğmesi, etiket, kart
// renkleri, seviye sekmeleri, "içerik henüz eklenmedi" ekranı, diyalog ekranı,
// satır içi yazı biçimi (**kalın**, [[🔊]]). (App.tsx'ten taşındı.)
import type { DialogueItem, Level, Unit } from './types'
import { useRef } from 'react'

// ─── Shared small components ──────────────────────────────────────────────────

export const MODULE_META = {
  grammar:   { label: 'Grammar',     icon: '📖', color: '#6366F1', bg: '#EEF2FF' },
  audio:     { label: 'Audio/Video', icon: '🎧', color: '#0EA5E9', bg: '#E0F2FE' },
  dictation: { label: 'Dictation',   icon: '✍️',  color: '#F59E0B', bg: '#FEF3C7' },
  shadowing: { label: 'Shadowing',   icon: '🎙️', color: '#10B981', bg: '#D1FAE5' },
  drill:     { label: 'Drill',       icon: '🎯', color: '#8B5CF6', bg: '#F5F3FF' },
  scene:     { label: 'Scene',       icon: '🏰', color: '#B45309', bg: '#FEF3C7' },
}

export function Chip({ label, color, bg }: { label: string; color: string; bg: string }) {
  return (
    <span style={{
      fontSize: '10px', fontFamily: 'var(--font-mono)', fontWeight: 500,
      letterSpacing: '0.06em', textTransform: 'uppercase',
      color, background: bg, padding: '2px 7px', borderRadius: '4px',
    }}>{label}</span>
  )
}

export function DialogueView({ item, onBack }: { item: DialogueItem; onBack: () => void }) {
  return (
    <div className="anim-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
        <BackBtn onClick={onBack} label="Daily Dialogues" />
        <a href={item.url} target="_blank" rel="noopener noreferrer" style={{
          fontSize: '13px', fontWeight: 600, color: 'var(--primary)', textDecoration: 'none',
        }}>Open full screen ↗</a>
      </div>
      <iframe
        src={item.url}
        title={item.title}
        style={{
          width: '100%', height: 'calc(100dvh - 170px)', minHeight: '520px',
          border: '1px solid var(--border)', borderRadius: '14px', background: '#F4EFE6',
        }}
      />
    </div>
  )
}

export function BackBtn({ onClick, label = 'Back' }: { onClick: () => void; label?: string }) {
  return (
    <button onClick={onClick} style={{
      display: 'flex', alignItems: 'center', gap: '6px',
      background: 'none', border: 'none', cursor: 'pointer',
      color: 'var(--muted-foreground)', fontSize: '13px', fontWeight: 500,
      padding: '0', transition: 'color 0.15s',
    }}
      onMouseEnter={e => (e.currentTarget.style.color = 'var(--primary)')}
      onMouseLeave={e => (e.currentTarget.style.color = 'var(--muted-foreground)')}
    >
      <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" /></svg>
      {label}
    </button>
  )
}

export const iconBtn: React.CSSProperties = {
  background: 'var(--secondary)', border: '1px solid var(--border)',
  borderRadius: '8px', padding: '6px', cursor: 'pointer',
  color: 'var(--foreground)', display: 'flex', alignItems: 'center', justifyContent: 'center',
  transition: 'background 0.15s', flexShrink: 0,
}

export function AudioIconButton({ src, bg }: { src: string; bg?: string }) {
  const ref = useRef<HTMLAudioElement>(null)
  return (
    <>
      <button
        type="button"
        onClick={() => ref.current?.play()}
        aria-label="Play audio"
        style={{
          width: '36px', height: '36px', borderRadius: '50%', flexShrink: 0,
          border: 'none', background: bg || '#6366F1', color: '#fff', fontSize: '15px',
          cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
        }}
      >🔊</button>
      <audio ref={ref} src={src} preload="none" />
    </>
  )
}

// ─── Kilidi açık ama içeriği olmayan kart ─────────────────────────────────────
// Sheet'te kart kilidi FALSE ama içerik (ses, altyazı, grammar, drill, sahne)
// henüz eklenmemişse boş ekran yerine bu görünür. 'loading' = altyazı dosyası
// hâlâ indiriliyor.
export function ModuleNoticeView({ unit, moduleKey, loading, onBack }: {
  unit: Unit
  moduleKey: keyof typeof MODULE_META
  loading: boolean
  onBack: () => void
}) {
  const meta = MODULE_META[moduleKey]
  return (
    <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '680px' }}>
      <BackBtn onClick={onBack} label={unit.title} />
      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: meta.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>{meta.icon}</div>
        <div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '26px', fontWeight: 700, margin: 0 }}>{meta.label}</h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)' }}>{unit.title}</p>
        </div>
      </div>
      <div style={{
        background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '16px',
        padding: '32px 24px', textAlign: 'center', color: 'var(--muted-foreground)', fontSize: '15px',
      }}>
        {loading ? 'Yükleniyor…' : 'İçerik henüz eklenmedi'}
      </div>
    </div>
  )
}

export const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'P']
export const LEVEL_META: Record<Level, { code: string; label: string; color: string; disabled?: boolean; private?: boolean }> = {
  A1: { code: 'AF', label: 'English Group A', color: '#10B981' },
  A2: { code: 'H',  label: 'English Group B', color: '#0EA5E9' },
  B1: { code: 'B1', label: 'Others',          color: '#8B5CF6', disabled: true },
  B2: { code: 'B2', label: 'Coming soon',     color: '#94A3B8', disabled: true },
  // 'P': başkalarına her zaman kilitli görünür (🔒). Yalnızca öğretmen
  // hesabına açılır — bkz. isTabAvailable.
  P:  { code: 'P',  label: 'Kişisel',          color: '#F59E0B', disabled: true, private: true },
}

// Renders inline markup: **bold**, *italic*, ~~accent~~, ^small^
export function speakEnglish(text: string) {
  try {
    const clean = text.replace(/\*\*/g, '').replace(/\*/g, '').replace(/~~/g, '').replace(/\^/g, '')
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(clean)
    u.lang = 'en-US'
    window.speechSynthesis.speak(u)
  } catch { /* Konuşma sentezi desteklenmiyorsa sessizce hiçbir şey yapma */ }
}

export function renderInlineMarkup(text: string): React.ReactNode[] {
  const parts: React.ReactNode[] = []
  const re = /(\*\*.*?\*\*|\*.*?\*|~~.*?~~|\^.*?\^|\[\[.*?\]\])/g
  let last = 0
  let m: RegExpExecArray | null
  let key = 0
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    const token = m[0]
    if (token.startsWith('**') && token.endsWith('**')) {
      const inner = token.slice(2, -2)
      // inner may contain ~~...~~
      parts.push(<strong key={key++}>{renderInlineMarkup(inner)}</strong>)
    } else if (token.startsWith('~~') && token.endsWith('~~')) {
      parts.push(<span key={key++} style={{ color: '#4F46E5', fontWeight: 600 }}>{token.slice(2, -2)}</span>)
    } else if (token.startsWith('^') && token.endsWith('^')) {
      parts.push(<span key={key++} style={{ fontSize: '11px', color: 'var(--muted-foreground)' }}>{token.slice(1, -1)}</span>)
    } else if (token.startsWith('[[') && token.endsWith(']]')) {
      const inner = token.slice(2, -2)
      parts.push(
        <span key={key++} style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
          {renderInlineMarkup(inner)}
          <button
            onClick={() => speakEnglish(inner)}
            aria-label="Dinle"
            style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontSize: '13px', padding: '0 2px', lineHeight: 1 }}
          >🔊</button>
        </span>
      )
    } else if (token.startsWith('*') && token.endsWith('*')) {
      parts.push(<em key={key++}>{token.slice(1, -1)}</em>)
    } else {
      parts.push(token)
    }
    last = m.index + token.length
  }
  if (last < text.length) parts.push(text.slice(last))
  return parts
}
