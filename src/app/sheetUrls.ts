// Sitenin okuduğu bütün Google Sheets tablolarının yayın (CSV) adresleri tek yerde.
// Not: netlify/functions/drill-evaluate.js Drill tablosunun adresini ayrıca kendi
// içinde tutar (sunucu programı bu dosyayı okuyamaz); Drill adresi değişirse
// orası da aynı adresle güncellenmeli. (App.tsx'ten taşındı.)
// ─── Sheets-backed content loading (100Q) ──────────────────────────────────────
// The "Foundations and Rules" (100Q) unit's questions live in a published
// Google Sheet, not in this file. To add/edit a question, edit the Sheet —
// no code change needed. This file only knows how to fetch + parse it.

export const QUESTIONS_SHEET_CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRAB45RBWdRWxtKNj-qaIZePkgTD4y8HXNkc7h4wb_VnjVRETobN-uSQi8osDEIqusZKiamvu_qL40I/pub?output=csv'

// ─── Tüm seviyeler Google Sheets'ten besleniyor ───────────────────────────────
// Her sheet ayrı bir Google Sheets CSV publish URL'i — birbirinden bağımsız.
export const UNITS_SHEET_CSV_URL: string = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSqjbIPf0_33AXc_2qxpVVsL75IRGWAnLaAy6hNym7_GtQcVz4YIhcy6aUHYYw0soHRFDWvFqhULLPZ/pub?output=csv'
export const DRILL_SHEET_CSV_URL: string = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSv3MoLyAe0-NNNRyTB5roJYgQ1p0jBt1RTc50HEUp-pSMGMqK8Ljr13rRonh_XxTvrAIIlT9a3aV_S/pub?output=csv'
export const GRAMMAR_SHEET_CSV_URL: string = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQs8nSbxvuXAVcTFobf4sY-wjZzpE-VhGAyggHDcnG6ZXTubCYWw7cH6ApyhiZzBccuFFIPup-MHaXX/pub?output=csv'

// SAHNE TABLOSU — Sahneler sekmesi ve Karakterler sekmesi ayri ayri publish edilir.
// Bos birakilirsa kod SceneView icindeki Tesla sahnesini kullanir (test icin).
export const SCENE_SHEET_CSV_URL: string = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRaUcai7WmP71DGXSTRXK95Tw1TLG0LlPvwM6Om7B5jq3wZPEdk3HimYd0hMTTgSw/pub?gid=1604637706&single=true&output=csv'

// UNUTMAMA kartları artık veritabanında (memoryStore.ts; öğretmen ekranı:
// Öğrencileri yönet > Unutmama kartları). "Neurocosmos - My Memory Cards"
// tablosu arşivdir; site onu okumaz.

// Çocuk paneli: maskot hâlleri ve hediyeler (3A, 1 Aralık). Hatice iki sekmeyi
// "Web'de yayınla"yınca CSV adresleri buraya yazılır. Boşken (ya da okunamazsa)
// KidsTopics.tsx'teki hazır listeler (Excel'le aynı) kullanılır.
export const KIDS_MASCOT_SHEET_CSV_URL: string = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSqjbIPf0_33AXc_2qxpVVsL75IRGWAnLaAy6hNym7_GtQcVz4YIhcy6aUHYYw0soHRFDWvFqhULLPZ/pub?gid=1860835309&single=true&output=csv'
export const KIDS_GIFTS_SHEET_CSV_URL: string = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSqjbIPf0_33AXc_2qxpVVsL75IRGWAnLaAy6hNym7_GtQcVz4YIhcy6aUHYYw0soHRFDWvFqhULLPZ/pub?gid=1208504193&single=true&output=csv'
// Sahne konuşma balonları (isteğe bağlı sekme: unite · cumle_no · metin · x · y · kuyruk · konusan).
// Boşken Sahne balonsuz akar; bir ünitede balon istenmiyorsa o üniteye satır yazılmaz.
export const KIDS_BALLOON_SHEET_CSV_URL: string = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSqjbIPf0_33AXc_2qxpVVsL75IRGWAnLaAy6hNym7_GtQcVz4YIhcy6aUHYYw0soHRFDWvFqhULLPZ/pub?gid=809567964&single=true&output=csv'
export const SCENE_CHARACTERS_SHEET_CSV_URL: string ='https://docs.google.com/spreadsheets/d/e/2PACX-1vRaUcai7WmP71DGXSTRXK95Tw1TLG0LlPvwM6Om7B5jq3wZPEdk3HimYd0hMTTgSw/pub?gid=943347820&single=true&output=csv'
