// Bu sekme boyunca hatırlanan küçük seçimler (sessionStorage): giriş profili.
// (App.tsx'ten taşındı.) Çocuk paneli önizleme ayarları 20 Aralık'ta kaldırıldı.

// ─── Giriş ekranı (EntryScreen) ────────────────────────────────────────────────
// Dashboard'dan önce gösterilen "kim çalışıyor" ekranı. Seçim sessionStorage'da
// tutulur — yani sekme kapanmadan tekrar sorulmaz, ama yeni sekme/oturumda
// (veya tarayıcı tamamen kapatılıp açıldığında) tekrar EntryScreen görünür.
export const ENTRY_PROFILE_KEY = 'nc_entry_profile'
