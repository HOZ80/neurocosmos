// Drill'in arka plan işleri: aşama sırası, cevap benzerliği, ilerlemenin ve
// konuların tarayıcıda saklanması, günlük yapay zekâ kotası. (App.tsx'ten taşındı.)
import type { DrillProgress, DrillTopic } from './types'
import { expandContractions, looseTokens } from './answerCheck'
import { loadDrillProgressLocal, loadDrillTopicsLocal, saveDrillProgressLocal, saveDrillTopicsLocal } from '../memoryStore'
import { rowsToDrillTopics } from './sheetParsers'

// Serbest Üretim (question) aşamasında AI değerlendirmesinin hangi konularda
// açık olacağı Drill Sheet'teki ai_eval sütunundan gelir (TRUE = açık).

export const DRILL_REVIEW_STAGES = [
  { label: '8 saat', ms: 8 * 3600 * 1000 },
  { label: '1 gün', ms: 24 * 3600 * 1000 },
  { label: '2 gün', ms: 2 * 24 * 3600 * 1000 },
  { label: '1 hafta', ms: 7 * 24 * 3600 * 1000 },
  { label: '2 hafta', ms: 14 * 24 * 3600 * 1000 },
  { label: '1 ay', ms: 30 * 24 * 3600 * 1000 },
  { label: '3 ay', ms: 90 * 24 * 3600 * 1000 },
]
export const DRILL_STAGE_ORDER: { key: keyof DrillTopic['stages']; name: string }[] = [
  { key: 'substitution', name: 'Substitution' },
  { key: 'transformation', name: 'Transformation' },
  { key: 'expansion', name: 'Expansion' },
  { key: 'cue_response', name: 'Cue → Response' },
  { key: 'question', name: 'Serbest Üretim' },
]
export function drillNormalize(s: string): string {
  return expandContractions((s || '').toLowerCase()).replace(/[.,!?;:"'""'']/g, '').replace(/\s+/g, ' ').trim()
}
export function drillWordDiff(expected: string, given: string): { expectedHtml: string; givenHtml: string } {
  const e = expected.split(/\s+/), g = given.split(/\s+/)
  const m = e.length, n = g.length
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0))
  for (let i = 1; i <= m; i++) for (let j = 1; j <= n; j++) {
    dp[i][j] = drillNormalize(e[i - 1]) === drillNormalize(g[j - 1]) ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1])
  }
  let i = m, j = n; const outE: string[] = [], outG: string[] = []
  while (i > 0 && j > 0) {
    if (drillNormalize(e[i - 1]) === drillNormalize(g[j - 1])) { outE.unshift(e[i - 1]); outG.unshift(g[j - 1]); i--; j-- }
    else if (dp[i - 1][j] >= dp[i][j - 1]) { outE.unshift(`<del style="color:#DC2626;text-decoration:line-through;opacity:.7">${e[i - 1]}</del>`); i-- }
    else { outG.unshift(`<ins style="color:#059669;text-decoration:none;font-weight:600">${g[j - 1]}</ins>`); j-- }
  }
  while (i > 0) { outE.unshift(`<del style="color:#DC2626;text-decoration:line-through;opacity:.7">${e[i - 1]}</del>`); i-- }
  while (j > 0) { outG.unshift(`<ins style="color:#059669;text-decoration:none;font-weight:600">${g[j - 1]}</ins>`); j-- }
  return { expectedHtml: outE.join(' '), givenHtml: outG.join(' ') }
}

// Birden fazla kabul edilen cevap varsa (bkz. splitAcceptedAnswers), yanlış
// cevap sonrası "Beklenen / Yazdığın" farkını hepsiyle değil, öğrencinin
// yazdığına en çok benzeyen tek alternatifle karşılaştırmak için seçim yapar.
export function pickClosestAccepted(accepted: string[], given: string): string {
  if (accepted.length <= 1) return accepted[0] ?? ''
  let best = accepted[0]
  let bestScore = -1
  for (const alt of accepted) {
    const altWords = drillNormalize(alt).split(' ').filter(Boolean)
    const givenWords = looseTokens(given, altWords, drillNormalize)
    let score = 0
    const len = Math.min(givenWords.length, altWords.length)
    for (let i = 0; i < len; i++) if (givenWords[i] === altWords[i]) score++
    if (score > bestScore) { bestScore = score; best = alt }
  }
  return best
}

export type DrillQueueItem = { stageKey: keyof DrillTopic['stages']; stageName: string; cue: string; expected: string | null; resolvedModel?: string; no?: number }

// İlerleme veritabanında (memoryStore.ts); burada tarayıcıdaki hesap kopyası okunur/yazılır,
// değişenler veritabanına gönderilir. Eski (cihaz başına) kayıt bir kereye mahsus
// hesaba aktarılır ve yedek olarak tarayıcıda kalır.
// Anahtar ünitenin gerçek kimliğidir (örn. "A1-U02"); eskiden sıra numarasıydı.
export function loadDrillProgress(drillKey: string): Record<string, DrillProgress> {
  return loadDrillProgressLocal(drillKey)
}
export function saveDrillProgress(drillKey: string, data: Record<string, DrillProgress>) {
  saveDrillProgressLocal(drillKey, data)
}

// AI kullanımı için günlük giriş kotası: profil + o günün tarihine göre,
// cihazda tutuluyor. Owner profili sınırsızdır (ayrıca çağrılmaz).
export const DAILY_AI_QUOTA = 3
export function aiQuotaKey(profile: string) {
  const day = new Date().toISOString().slice(0, 10)
  return `nc_ai_quota_${profile}_${day}`
}
export function loadAiQuotaUsed(profile: string): number {
  try { return parseInt(localStorage.getItem(aiQuotaKey(profile)) || '0', 10) || 0 } catch { return 0 }
}
export function incrementAiQuotaUsed(profile: string) {
  try { localStorage.setItem(aiQuotaKey(profile), String(loadAiQuotaUsed(profile) + 1)) } catch {}
}

// Elle eklenen konular da veritabanında (ünite başına liste). sync=false: yalnızca
// bu tarayıcıda (ilk açılıştaki örnek konu başka cihazdaki gerçek listeyi ezmesin).
export function loadDrillTopics(drillKey: string): DrillTopic[] {
  return loadDrillTopicsLocal(drillKey) as DrillTopic[]
}
export function saveDrillTopicsToStorage(drillKey: string, topics: DrillTopic[], sync = true) {
  saveDrillTopicsLocal(drillKey, topics, sync)
}

// Bir ünite için Drill konularının hangi kaynaktan geleceğini belirler.
// Hem ilk açılışta hem de (aynı ekran açık kalıp arkadan ünite değiştiğinde)
// yeniden senkronize etmek için kullanılıyor — DrillView içinde iki yerden çağrılıyor.
export function computeInitialDrillTopics(drillKey: string, sheetTopics?: DrillTopic[]): DrillTopic[] {
  // Öncelik sırası:
  // 1. sheetTopics (B2 Sheets'ten canlı gelen konular)
  // 2. localStorage'da kayıtlı konular (P alanı manuel ekleme)
  // 3. Örnek konu (P alanı ilk açılış)
  if (sheetTopics && sheetTopics.length > 0) return sheetTopics
  const existing = loadDrillTopics(drillKey)
  if (existing.length > 0) return existing
  const seeded = rowsToDrillTopics([{
    topic_id: 'sample_past_simple',
    topic_label: 'Past Simple – affirmative (örnek)',
    target_structure: 'Past Simple',
    substitution_model: 'I went to the cinema yesterday.',
    substitution_cues: 'museum:I went to the museum yesterday.|park:I went to the park yesterday.|restaurant:I went to the restaurant yesterday.',
    transformation_types: "negative:I didn't go to the cinema yesterday.|question:Did you go to the cinema yesterday?|short answer:Yes, I did.",
    expansion_cues: 'with my sister:I went to the cinema yesterday with my sister.|because we wanted to see a new film:I went to the cinema yesterday with my sister because we wanted to see a new film.',
    cue_response_items: 'last weekend/museum:I went to the museum last weekend.|yesterday/restaurant:I went to the restaurant yesterday.',
    question_prompts: 'What did you do yesterday?|Tell me about somewhere you went last weekend.',
    notes: 'Örnek konu — silip kendi konularını ekleyebilirsin.',
  }])
  saveDrillTopicsToStorage(drillKey, seeded, false)
  return seeded
}
