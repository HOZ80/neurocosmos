// Ortak veri türleri: ünite, soru, gramer bloğu, Drill konusu ve tablo satırlarının
// biçimi. Yalnızca tanım içerir, çalışan kod yok. (App.tsx'ten taşındı.)
import type { SpeechStageKey } from '../speechInput'

// ─── Types ────────────────────────────────────────────────────────────────────

export type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'P'
export type View = 'dashboard' | 'unit' | 'grammar' | 'audio' | 'dictation' | 'shadowing' | 'dictationAll' | 'shadowingAll' | 'drill' | 'scene' | 'memory' | 'unutmama' | 'dialogue'

export interface DictationSegment {
  start: number
  end: number
  text: string
}

export interface GrammarBlock {
  kind: 'box' | 'list' | 'sentence'
  label: string
  en?: string
  tr?: string
  items?: { term: string; explanation: string }[]
}

export interface QuestionItem {
  label: string
  sectionTitle?: string
  question: string
  questionAudioUrl?: string
  questionTranslation?: string
  explanation?: string
  preDefinitionTitle?: string
  preDefinitionText?: string
  preAnalogy?: string
  answerEn?: string
  answerTr?: string
  answerAudioUrl?: string
  postDefinitionTitle?: string
  postDefinitionText?: string
  postAnalogy?: string
  blocks?: GrammarBlock[]
  videoUrl?: string
}

// Günlük Diyaloglar kartının içindeki her diyalog: public klasöründeki ayrı bir HTML sayfası (sesli çizgi roman vb.)
export interface DialogueItem {
  title: string
  description: string
  url: string  // örn. '/lunchroom-talk.html' — dosya public klasörüne konur
}

export interface Unit {
  id: number
  title: string
  topic: string
  grammar: string
  completed: boolean
  locked: boolean
  progress: number
  dictationSentence: string
  translation: string
  transcript: string
  audioUrl?: string
  dictationSegments?: DictationSegment[]
  shadowingAudioUrl?: string   // boşsa audioUrl kullanılır — dictation/shadowing farklı kaynaktan beslenebilsin diye
  shadowingSegments?: DictationSegment[]  // boşsa dictationSegments kullanılır
  fromSheet?: boolean            // Units Sheet'ten gelen ünite: Dictation/Shadowing yalnızca kendi sütunlarını kullanır (birbirinden ödünç almaz)
  hasDictationSrt?: boolean      // Sheet'te dictation_srt_url dolu mu
  hasShadowingSrt?: boolean      // Sheet'te shadowing_srt_url dolu mu
  shadowingClips?: string[]      // Sheet: shadowing_clips — tek cümlelik ayrı ses dosyaları (| ile). Doluysa SRT yerine bu kullanılır
  shadowingClipTexts?: string[]  // Sheet: shadowing_texts — aynı sırayla cümleler (| ile)
  shadowingSpeech?: boolean      // Sheet: shadowing_konusma — boş = açık, "kapalı" = Shadowing'de mikrofon yok
  dictationNamesShow?: string[]  // Sheet: dictation_goster — Dictation'da her zaman isim olarak gösterilen kelimeler (isteğe bağlı)
  dictationNamesAsk?: string[]   // Sheet: dictation_sor — Dictation'da her zaman öğrenciden beklenen kelimeler (isteğe bağlı)
  mediaSegments?: DictationSegment[]  // Sheet: audio_video_srt_url — Audio/Video kartının altyazısı (zamanlı .srt)
  mediaUrl?: string  // Audio/Video kartının kendi bağımsız dosyası — dictation/shadowing'den ayrı. Uzantısına göre (.mp4/.mov → video, .mp3 → ses) otomatik gösterilir.
  readingTitle?: string
  grammarPlaceholder?: boolean
  unitLabel?: string
  unitId?: string  // sheet'ten gelen gerçek unit_id (örn. 'B2-U01') — drillTopics lookup için
  moduleLocks?: Partial<Record<'grammar' | 'audio' | 'dictation' | 'shadowing' | 'drill' | 'scene', boolean>>
  hiddenModules?: Array<'grammar' | 'audio' | 'dictation' | 'shadowing' | 'drill' | 'scene'>
  freeSourceSelect?: boolean
  freeModule?: boolean           // P'nin başındaki sabit "Free Module" kartı: numara almaz, ilerleme sayısına girmez
  hidePracticeSentence?: boolean
  videoUrl?: string
  passiveVideo?: boolean
  customGrammarBlocks?: GrammarBlock[]
  questionChain?: QuestionItem[]
  dialogueChain?: DialogueItem[]  // doluysa ünite sayfası diyalog kartlarını listeler
}

// ─── Drill engine types (Private-area retrieval practice) ─────────────────────

export interface DrillCueItem {
  cue: string
  expected: string | null // null = free production, self-graded only
  audioUrl?: string       // ses desteği için — şimdilik boş, ilerisi için hazır
  modelOverride?: string  // sadece isMarker=true satırlarda dolu olur
  isMarker?: boolean      // true ise bu bir cue değil, model değiştirme işaretidir
}

export interface DrillTopic {
  id: string
  label: string
  target: string
  model: string
  modelAudioUrl?: string  // ses desteği için — şimdilik boş, ilerisi için hazır
  stages: {
    substitution: DrillCueItem[]
    transformation: DrillCueItem[]
    expansion: DrillCueItem[]
    cue_response: DrillCueItem[]
    question: DrillCueItem[]
  }
  notes: string
  aiEval?: boolean // Sheet'teki ai_eval sütunu TRUE ise Serbest Üretim'de AI değerlendirmesi açık
  modelMismatchWarning?: string // model sayısı ile grup sayısı tutmuyorsa, hangi aşama(lar)da olduğu
  missingModelWarning?: string  // Substitution/Transformation/Expansion'da ipucu var ama model yoksa, hangi aşama(lar)da olduğu
  hints?: Partial<Record<keyof DrillTopic['stages'], string>> // konuya özel yönlendirme — boşsa sabit genel açıklama kullanılır
  speech?: SpeechStageKey[]    // Drill tablosundaki "konusma" sütunu: konuşmayla cevabın açık olduğu aşamalar (boş = yalnız yazı)
  speechWarning?: string       // "konusma" sütununda tanınmayan değerler
  kidsChoice?: string          // Çocuk Drill'i: secmeli_items – hızlı tur "soru:doğru/yanlış/yanlış" (1 Aralık)
  kidsDistract?: string        // Çocuk Çevirisi: ceviri_sasirtma – şaşırtmaca kelime havuzu (boşsa otomatik)
}

export interface DrillProgress {
  reviewStage: number // -1 = never completed a pass
  nextReview: number | null
}

export type HintPart = { word: string; kind: 'ok' | 'hint' | 'mask' }

export type EntryProfile = 'A1' | 'A2' | 'owner' | 'child_omur' | 'child_oztug' | 'library'

// ─── Grammar Sheet types & parser ────────────────────────────────────────────

export interface GrammarSheetBlock {
  type: 'HEADER' | 'BLOCK' | 'NOTE'
  content: string
}

// Bir slot'un kart başlığı ve açıklaması — sheet'teki ilk satırdan okunur
export interface GrammarSlotMeta {
  slot: number
  label: string        // slot_label sütunu — boşsa fallback üretilir
  description: string  // slot_description sütunu — boşsa varsayılan
  blocks: GrammarSheetBlock[]
}

export interface UnitRow {
  unit_id: string
  level: string
  unit_title: string
  unit_topic: string
  unit_grammar: string
  unit_locked: string
  dictation_audio_url: string
  dictation_srt_url: string
  shadowing_audio_url: string
  shadowing_srt_url: string
  audio_video_url: string
  audio_video_srt_url: string
  audio_video_srt_tr_url: string   // çocuk Sahne'si: aynı zamanlamalı Türkçe altyazı (.srt) – 3A, 1 Aralık
  sahne_kelimeler: string          // çocuk Sahne'si: cümle başına anahtar kelime, cümle sırasıyla "|" ile (boş olan cümlede yok)
  sahne_gorseller: string          // çocuk Sahne'si: cümle başına resim, cümle sırasıyla "|" ile (boş olan cümlede maskot)
  shadowing_clips: string
  shadowing_texts: string
  shadowing_speech: boolean    // shadowing_konusma sütunu: boş = açık, "kapalı" = kapalı
  dictation_goster: string     // isteğe bağlı: Dictation'da isim olarak gösterilecek kelimeler (virgülle)
  dictation_sor: string        // isteğe bağlı: Dictation'da öğrenciden beklenecek kelimeler (virgülle)
  dictation_bosluk: string     // çocuk Dictation'ı: boşluk olacak kelimeler (virgülle; boşsa hepsi tam cümle)
  dictation_tam: string        // çocuk Dictation'ı: son kaç cümle tam cümle (boşsa 2)
  // Kart kilitleri — true = kilitli (kart öğrenciye hiç gösterilmez)
  grammar_locked: boolean
  audio_locked: boolean
  dictation_locked: boolean
  shadowing_locked: boolean
  drill_locked: boolean
  scene_locked: boolean
  // Çocuk paneli konuları (seviye "Çocuk"; bkz. KidsTopics.tsx). Diğer seviyelerde boş.
  cocuk: string
  tarih: string
  kitap_kodu: string
  simge: string
  renk: string
  elle_ac: string              // çocuk konusu: akışı beklemeden aç — TRUE/ikisi = iki çocuğa, omur/oztug = yalnız o çocuğa (20 Aralık)
  onay: string                 // çocuk konusu: öğretmen onayı – onay kutusu (TRUE/evet/1/doğru) ya da eski "tamam"; başka her şey = bekliyor
}

export interface UnitsSheetData {
  unitsByLevel: Record<string, UnitRow[]>
}

// Drill sheet ayrı — level | unit_id | topic_id | topic_label | target_structure |
// substitution_model | substitution_cues | transformation_types | expansion_cues |
// cue_response_items | question_prompts | notes |
// model_audio_url | substitution_audio_urls | transformation_audio_urls |
// expansion_audio_urls | cue_response_audio_urls
export type DrillSheetData = Record<string, DrillTopic[]>  // unit_id → DrillTopic[]
