// Giriş ekranı: kimin çalışacağını seçme (gruplar, çocuk panelleri, Kişisel),
// öğretmenin Canlı Ders ve çocuk paneli önizleme düğmeleri. (App.tsx'ten taşındı.)
import { useState } from 'react'
import type { AreaId } from '../../auth'
import InstallButton from '../../InstallButton'
import { KIDS_SCENARIOS, readKidsChildView, readKidsScenario, writeKidsChildView, writeKidsScenario } from '../sessionPrefs'
import type { KidsScenario } from '../../KidsTopics'

// ─── Giriş ───────────────────────────────────────────────────────────────────
// Eski sabit şifreler (kart şifreleri ve Kişisel alan şifresi) kaldırıldı.
// Artık herkes kendi giriş adı ve şifresiyle girer (bkz. auth.ts). Hangi
// kartlara girebileceği Supabase'deki profilinin alan listesinden gelir;
// öğretmen hesabı her şeye erişir. Kişisel (P) alan yalnızca öğretmene açık.

export function EntryScreen({ onPickProfile, onPickOwner, canUse, greetingName, isTeacher, onLogout, onAdmin, live, onLive }: {
  onPickProfile: (p: 'A1' | 'A2' | 'child_omur' | 'child_oztug' | 'library') => void
  onPickOwner: () => void
  canUse: (area: AreaId) => boolean
  greetingName: string
  isTeacher: boolean
  onLogout: () => void
  onAdmin: () => void
  // Canlı Ders kartı: öğretmende her zaman; öğrencide yalnızca bir sınıftaysa.
  live: 'teacher' | 'active' | 'idle' | 'none'
  onLive: () => void
}) {
  // Bu ekran bilinçli olarak sitenin geri kalanından (light tema) bağımsız,
  // sabit bir koyu palet kullanır — var(--...) yerine düz hex değerler.
  const dark = {
    bg: '#0F0B1E', surface: '#1B1533', surfaceHover: '#241D42',
    accent: '#7C5CFC', accentSoft: '#7C5CFC33', spark: '#4EEAC1',
    text: '#F2EFFA', textMuted: '#9C93B8', line: '#332C55',
  }
  const cardBase: React.CSSProperties = {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between',
    background: dark.surface, border: `1px solid ${dark.line}`, borderRadius: '20px',
    padding: '22px 22px', cursor: 'pointer', textAlign: 'left', width: '100%',
    transition: 'all 0.15s',
  }
  // Bu hesaba açık olmayan kartlar: görünür ama soluk ve kilitli.
  const lockedCard: React.CSSProperties = { ...cardBase, opacity: 0.4, cursor: 'not-allowed' }
  const [kidsScenario, setKidsScenario] = useState<KidsScenario>(readKidsScenario)
  const [kidsChildView, setKidsChildView] = useState<boolean>(readKidsChildView)
  const screen = (
    <div style={{
      minHeight: '100vh', display: 'flex', flexDirection: 'column', alignItems: 'center',
      justifyContent: 'center', padding: '32px 20px', background: dark.bg, position: 'relative',
    }}>
      <div style={{ position: 'absolute', top: 'calc(14px + env(safe-area-inset-top, 0px))', right: '14px' }}>
        <InstallButton variant="round" bg={dark.accent} fg="#FFFFFF" />
      </div>
      <style>{`@import url('https://fonts.googleapis.com/css2?family=Baloo+2:wght@600;700&family=IBM+Plex+Mono:wght@500&display=swap');`}</style>

      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '28px' }}>
        <div style={{ width: '32px', height: '32px', borderRadius: '9px', background: 'linear-gradient(135deg, #4F46E5, #818CF8)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
            <path d="M9.5 3.5c-1.8 0-3.2 1.3-3.4 3-1.4.4-2.4 1.7-2.4 3.2 0 .7.2 1.3.6 1.9-.5.6-.8 1.4-.8 2.2 0 1.6 1.1 2.9 2.6 3.3.1 1.7 1.5 3 3.2 3 .7 0 1.3-.2 1.8-.5" />
            <path d="M12 4.3v14.9" />
            <path d="M14.5 3.5c1.8 0 3.2 1.3 3.4 3 1.4.4 2.4 1.7 2.4 3.2 0 .7-.2 1.3-.6 1.9.5.6.8 1.4.8 2.2 0 1.6-1.1 2.9-2.6 3.3-.1 1.7-1.5 3-3.2 3-.7 0-1.3-.2-1.8-.5" />
            <path d="M9 8.7c.6.5 1.5.8 2 .8" />
            <path d="M15 8.7c-.6.5-1.5.8-2 .8" />
            <path d="M8 13.2c.6.4 1.3.6 2 .6" />
            <path d="M16 13.2c-.6.4-1.3.6-2 .6" />
          </svg>
        </div>
        <span style={{ fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 800, letterSpacing: '-0.02em', color: dark.text }}>
          Neuro<span style={{ color: dark.accent }}>cosmos</span>
        </span>
      </div>

      <h1 style={{
        fontFamily: "'Baloo 2', var(--font-display)", fontWeight: 700,
        fontSize: 'clamp(24px, 5.5vw, 30px)', textAlign: 'center', margin: '0 0 32px',
        color: dark.text, maxWidth: '380px',
      }}>Merhaba {greetingName}! Hadi başlayalım</h1>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', width: '100%', maxWidth: '400px' }}>

        {live !== 'none' && (
          <button
            onClick={() => { if (live !== 'idle') onLive() }}
            disabled={live === 'idle'}
            style={live === 'idle' ? { ...cardBase, opacity: 0.55, cursor: 'default' } : { ...cardBase, borderColor: dark.spark, background: live === 'active' ? `${dark.spark}22` : dark.surface }}
          >
            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '19px', fontWeight: 700, color: dark.text, display: 'flex', alignItems: 'center', gap: '8px' }}>
                {live === 'active' && <span aria-hidden style={{ width: 10, height: 10, borderRadius: '50%', background: dark.spark, display: 'inline-block' }} />}
                Canlı Ders
              </div>
              <div style={{ marginTop: '6px', fontSize: '13px', color: dark.textMuted }}>
                {live === 'teacher' ? 'Ders başlat, deneme modu, hazırlık' : live === 'active' ? 'Ders başladı, katılmak için dokun' : 'Şu an kapalı'}
              </div>
            </div>
            {live !== 'idle' && <span style={{ color: dark.text, fontSize: '18px' }}>→</span>}
          </button>
        )}

        <button
          onClick={() => { if (canUse('child_omur')) onPickProfile('child_omur') }}
          disabled={!canUse('child_omur')}
          style={canUse('child_omur') ? cardBase : lockedCard}
        >
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '19px', fontWeight: 700, color: dark.text }}>{!canUse('child_omur') && '🔒 '}Ömür</div>
            <span style={{
              display: 'inline-block', marginTop: '8px', fontFamily: "'IBM Plex Mono', var(--font-mono)", fontSize: '11px',
              letterSpacing: '0.05em', color: dark.spark, background: `${dark.spark}33`, border: `1px solid ${dark.spark}`,
              borderRadius: '100px', padding: '3px 10px',
            }}>Çocuk Paneli</span>
          </div>
          <span style={{ color: dark.textMuted, fontSize: '18px' }}>→</span>
        </button>

        <button
          onClick={() => { if (canUse('child_oztug')) onPickProfile('child_oztug') }}
          disabled={!canUse('child_oztug')}
          style={canUse('child_oztug') ? cardBase : lockedCard}
        >
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '19px', fontWeight: 700, color: dark.text }}>{!canUse('child_oztug') && '🔒 '}Öztuğ</div>
            <span style={{
              display: 'inline-block', marginTop: '8px', fontFamily: "'IBM Plex Mono', var(--font-mono)", fontSize: '11px',
              letterSpacing: '0.05em', color: dark.spark, background: `${dark.spark}33`, border: `1px solid ${dark.spark}`,
              borderRadius: '100px', padding: '3px 10px',
            }}>Çocuk Paneli</span>
          </div>
          <span style={{ color: dark.textMuted, fontSize: '18px' }}>→</span>
        </button>

        {/* Yalnızca öğretmende: çocuk paneli önizlemesinde hangi durum görünsün (P39, 1 Aralık) */}
        {isTeacher && (
          <div style={{ border: `1px dashed ${dark.line}`, borderRadius: '16px', padding: '14px 14px 12px' }}>
            <div style={{ fontSize: '13px', fontWeight: 600, color: dark.textMuted, marginBottom: '10px' }}>Çocuk paneli önizlemesi – hangi durum görünsün?</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {KIDS_SCENARIOS.map(([v, label]) => (
                <button key={v} type="button" onClick={() => { setKidsScenario(v); writeKidsScenario(v) }} aria-pressed={kidsScenario === v}
                  style={{ minHeight: '38px', padding: '6px 12px', borderRadius: '12px', cursor: 'pointer', fontSize: '13px', fontWeight: 600,
                    border: `1px solid ${kidsScenario === v ? dark.spark : dark.line}`, background: kidsScenario === v ? `${dark.spark}22` : 'transparent', color: dark.text }}>
                  {label}
                </button>
              ))}
            </div>
            <div style={{ fontSize: '13px', fontWeight: 600, color: dark.textMuted, margin: '12px 0 10px' }}>Nasıl görünsün?</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
              {([[false, 'Öğretmen görünümü'], [true, 'Çocuğun gözüyle']] as [boolean, string][]).map(([v, label]) => (
                <button key={label} type="button" onClick={() => { setKidsChildView(v); writeKidsChildView(v) }} aria-pressed={kidsChildView === v}
                  style={{ minHeight: '38px', padding: '6px 12px', borderRadius: '12px', cursor: 'pointer', fontSize: '13px', fontWeight: 600,
                    border: `1px solid ${kidsChildView === v ? dark.spark : dark.line}`, background: kidsChildView === v ? `${dark.spark}22` : 'transparent', color: dark.text }}>
                  {label}
                </button>
              ))}
            </div>
            <div style={{ fontSize: '12px', color: dark.textMuted, marginTop: '8px', lineHeight: 1.45 }}>Çocuğun gözüyle: örnek içerik, kilitli üniteler ve önizleme düğmeleri görünmez. İki görünümde de hiçbir şey kaydedilmez.</div>
          </div>
        )}

        {/* Kitaplık: yalnızca bu alanı açık olan hesaplarda görünür. */}
        {canUse('library') && (
          <button onClick={() => onPickProfile('library')} style={cardBase}>
            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '19px', fontWeight: 700, color: dark.text }}>📚 Kitaplık</div>
              <span style={{
                display: 'inline-block', marginTop: '8px', fontFamily: "'IBM Plex Mono', var(--font-mono)", fontSize: '11px',
                letterSpacing: '0.05em', color: dark.spark, background: `${dark.spark}33`, border: `1px solid ${dark.spark}`,
                borderRadius: '100px', padding: '3px 10px',
              }}>Okuma Paneli</span>
            </div>
            <span style={{ color: dark.textMuted, fontSize: '18px' }}>→</span>
          </button>
        )}

        <button
          onClick={() => { if (canUse('A1')) onPickProfile('A1') }}
          disabled={!canUse('A1')}
          style={canUse('A1') ? cardBase : lockedCard}
        >
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '19px', fontWeight: 700, color: dark.text }}>{!canUse('A1') && '🔒 '}Ayşe / Fatma</div>
            <span style={{
              display: 'inline-block', marginTop: '8px', fontFamily: "'IBM Plex Mono', var(--font-mono)", fontSize: '11px',
              letterSpacing: '0.05em', color: dark.accent, background: dark.accentSoft, border: `1px solid ${dark.accent}`,
              borderRadius: '100px', padding: '3px 10px',
            }}>English Group A</span>
          </div>
          <span style={{ color: dark.textMuted, fontSize: '18px' }}>→</span>
        </button>

        <button
          onClick={() => { if (canUse('A2')) onPickProfile('A2') }}
          disabled={!canUse('A2')}
          style={canUse('A2') ? cardBase : lockedCard}
        >
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '19px', fontWeight: 700, color: dark.text }}>{!canUse('A2') && '🔒 '}Hatice</div>
            <span style={{
              display: 'inline-block', marginTop: '8px', fontFamily: "'IBM Plex Mono', var(--font-mono)", fontSize: '11px',
              letterSpacing: '0.05em', color: dark.accent, background: dark.accentSoft, border: `1px solid ${dark.accent}`,
              borderRadius: '100px', padding: '3px 10px',
            }}>English Group B</span>
          </div>
          <span style={{ color: dark.textMuted, fontSize: '18px' }}>→</span>
        </button>

        <button
          onClick={() => { if (canUse('owner')) onPickOwner() }}
          disabled={!canUse('owner')}
          style={{ ...(canUse('owner') ? cardBase : lockedCard), borderStyle: 'dashed' }}
        >
          <div>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: '19px', fontWeight: 700, color: dark.text, display: 'flex', alignItems: 'center', gap: '8px' }}>
              🔒 Owner
            </div>
            <span style={{
              display: 'inline-block', marginTop: '8px', fontFamily: "'IBM Plex Mono', var(--font-mono)", fontSize: '11px',
              letterSpacing: '0.05em', color: dark.textMuted, border: `1px solid ${dark.line}`,
              borderRadius: '100px', padding: '3px 10px',
            }}>Private</span>
          </div>
          <span style={{ color: dark.textMuted, fontSize: '18px' }}>→</span>
        </button>

        {isTeacher && (
          <button onClick={onAdmin} style={{ ...cardBase, background: dark.accentSoft, borderColor: dark.accent }}>
            <div>
              <div style={{ fontFamily: 'var(--font-display)', fontSize: '19px', fontWeight: 700, color: dark.text }}>Öğrencileri yönet</div>
              <div style={{ marginTop: '6px', fontSize: '13px', color: dark.textMuted }}>Öğrenci ekle, alan aç, şifre değiştir</div>
            </div>
            <span style={{ color: dark.text, fontSize: '18px' }}>→</span>
          </button>
        )}

        <button onClick={onLogout} style={{
          marginTop: '10px', alignSelf: 'center', background: 'none', border: 'none',
          color: dark.textMuted, fontSize: '14px', fontWeight: 600, cursor: 'pointer', padding: '10px 14px',
          textDecoration: 'underline', textUnderlineOffset: '3px',
        }}>Çıkış yap</button>

      </div>
    </div>
  )

  return screen
}
