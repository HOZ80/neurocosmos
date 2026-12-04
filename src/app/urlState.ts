// Adres satırı yardımcıları: hangi seviye / ekran / ünitede olunduğunu adresten
// okur ve yazar (yenileme ve geri tuşu için). (App.tsx'ten taşındı.)
import type { Level, Unit, View } from './types'

// Shadowing All / Dictation All gibi "tüm sorular" ekranlarındaki konumu
// (kaçıncı soruda olunduğunu) adres satırına yazıp okumak için. Bu iki ekran
// kendi konumunu kendisi yönetir, App bileşenindeki ana adres senkronuna
// karışmaz — sadece 'ai' (all-index) parametresini ekler/günceller.
export function readAllIndexFromUrl(): number {
  try {
    const v = new URLSearchParams(window.location.search).get('ai')
    const n = v ? parseInt(v, 10) : NaN
    return Number.isFinite(n) && n >= 0 ? n : 0
  } catch { return 0 }
}
export function writeAllIndexToUrl(index: number) {
  try {
    const params = new URLSearchParams(window.location.search)
    params.set('ai', String(index))
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`)
  } catch {}
}
export const VALID_VIEWS: View[] = ['dashboard', 'unit', 'grammar', 'audio', 'dictation', 'shadowing', 'dictationAll', 'shadowingAll', 'drill', 'scene', 'memory', 'unutmama', 'dialogue']
export function getUrlParam(name: string): string | null {
  try { return new URLSearchParams(window.location.search).get(name) } catch { return null }
}
export function levelFromUrl(v: string | null): Level {
  return (v === 'A1' || v === 'A2' || v === 'B1' || v === 'B2' || v === 'P') ? v : 'A1'
}
export function viewFromUrl(v: string | null): View {
  return (v && (VALID_VIEWS as string[]).includes(v)) ? (v as View) : 'dashboard'
}
export function unitFromUrl(v: string | null): Unit | null {
  const id = v ? parseInt(v, 10) : NaN
  if (!Number.isFinite(id)) return null
  // Sadece id doluyoruz; selectedUnitLive bunu gerçek ünite listesiyle eşleştirip tamamlıyor.
  return { id, title: '', topic: '', grammar: '', completed: false, locked: false, progress: 0, dictationSentence: '', translation: '', transcript: '' } as Unit
}

// Ekranların "derinliği": geri dönüşte (derinlik azalırken) önceki kaydırma yeri geri yüklenir.
export function screenDepth(v: View): number {
  if (v === 'dashboard') return 0
  if (v === 'unit' || v === 'memory' || v === 'unutmama') return 1
  return 2
}
