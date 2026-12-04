// Bu sekme boyunca hatırlanan küçük seçimler (sessionStorage): giriş profili ve
// öğretmenin çocuk paneli önizleme ayarları. (App.tsx'ten taşındı.)
import type { KidsScenario } from '../KidsTopics'

// Çocuk paneli önizlemesinin durumu (yalnızca öğretmen; bu sekme boyunca hatırlanır)
export const KIDS_SCENARIOS: [KidsScenario, string][] = [['start', 'Yeni başlamış'], ['waiting', 'Hepsi bitti · öğretmen bakıyor'], ['approved', 'Öğretmen onayladı'], ['long', 'Örnek: 8 ünite']]
export function readKidsScenario(): KidsScenario {
  try { const v = sessionStorage.getItem('nc_kids_scenario'); if (KIDS_SCENARIOS.some(([k]) => k === v)) return v as KidsScenario } catch { /* yok */ }
  return 'start'
}
export function writeKidsScenario(v: KidsScenario) { try { sessionStorage.setItem('nc_kids_scenario', v) } catch { /* yok */ } }
// Önizlemede görünüm (P47): öğretmen görünümü ya da "Çocuğun gözüyle" (ekran çocuğunkiyle aynı)
export function readKidsChildView(): boolean { try { return sessionStorage.getItem('nc_kids_childview') === '1' } catch { return false } }
export function writeKidsChildView(v: boolean) { try { sessionStorage.setItem('nc_kids_childview', v ? '1' : '0') } catch { /* yok */ } }

// ─── Giriş ekranı (EntryScreen) ────────────────────────────────────────────────
// Dashboard'dan önce gösterilen "kim çalışıyor" ekranı. Seçim sessionStorage'da
// tutulur — yani sekme kapanmadan tekrar sorulmaz, ama yeni sekme/oturumda
// (veya tarayıcı tamamen kapatılıp açıldığında) tekrar EntryScreen görünür.
export const ENTRY_PROFILE_KEY = 'nc_entry_profile'
