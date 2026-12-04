import { useState, useRef, useEffect, useLayoutEffect, useMemo, forwardRef, useImperativeHandle, lazy, Suspense } from 'react'
import type { ReactNode } from 'react'
import PrivateShadowing from './PrivateShadowing'
import PrivateDictation from './PrivateDictation'
import SceneView, { parseSceneRows, parseCharacterRows, FALLBACK_SCENE_DATA } from './SceneView'
import type { Scene, SceneCharacter } from './SceneView'
import { UnitMemorySection } from './memoryShared'
import type { MemoryItem } from './memoryShared'
import { fetchBrain, listBrainPeople, addBrainItems } from './brainStore'
import type { BrainPerson } from './brainStore'
import { useUnutmama, useSampleUnutmama, UnutmamaView, UnutmamaStrip, UNUTMAMA_STUDENT_NAME } from './UnutmamaView'
import {
  loadDrillProgressLocal, saveDrillProgressLocal, loadDrillTopicsLocal, saveDrillTopicsLocal,
  migrateLegacyDrill, syncDrillUnit, flushDrillPending, adoptNumericDrillProgress, mergeNewerDrill,
} from './memoryStore'
import { restoreSession, getCachedAccount, signOut, canUseArea, getAccessToken } from './auth'
import type { Account, AreaId } from './auth'
import LoginScreen from './LoginScreen'
import InstallButton from './InstallButton'
import StudentAdmin from './StudentAdmin'
import ChildReaderApp from './Reader'
import { useChildBrain, ChildBrainView } from './ChildBrain'
import KitaplikReport from './KitaplikReport'
import { loadContent } from './readerData'
import { loadCachedThenFresh, readCachedText, fetchFreshText, writeCachedText } from './sheetCache'
import LiveTeacher, { clearLiveTeacherNav } from './LiveTeacher'
import { useLiveStatus, LiveBanner, LiveOnlyHome, LiveStudentScreen } from './LiveStudent'
import { useActivityTracker, useActivityPlace, activityStat, activityMiss, activitySpeech, bump } from './activityStore'
import { checkDictation, buildNameSet, namesInSentence, parseNameCell } from './dictationCheck'
import { DictNamesBar, DictChips, DictNotes, DictHintLine } from './DictationReview'
import { readSpeechColumn, readSpeechSwitch, speechSupported, useDrillSpeech, DrillSpeechNotice, MicButton, useShadowSpeech, ShadowSpeechBox } from './speechInput'
import type { SpeechStageKey } from './speechInput'
import { KidsArea, normTr, parseKidsDate, kidsColor, parseKidsChoices } from './KidsTopics'
import type { KidsScenario } from './KidsTopics'
import type { KidsTopic, KidsDeps, KDrillItem, KState, KSeg, KMascotRow, KGiftRow } from './KidsTopics'

// Hafıza beyni (three.js içerir) — sadece Memory sayfası açılınca yüklenir.
const MemoryBrain = lazy(() => import('./MemoryBrain'))

// ─── Types ────────────────────────────────────────────────────────────────────

type Level = 'A1' | 'A2' | 'B1' | 'B2' | 'P'
type View = 'dashboard' | 'unit' | 'grammar' | 'audio' | 'dictation' | 'shadowing' | 'dictationAll' | 'shadowingAll' | 'drill' | 'scene' | 'memory' | 'unutmama' | 'dialogue'

interface DictationSegment {
  start: number
  end: number
  text: string
}

interface GrammarBlock {
  kind: 'box' | 'list' | 'sentence'
  label: string
  en?: string
  tr?: string
  items?: { term: string; explanation: string }[]
}

interface QuestionItem {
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
interface DialogueItem {
  title: string
  description: string
  url: string  // örn. '/lunchroom-talk.html' — dosya public klasörüne konur
}

interface Unit {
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

interface DrillCueItem {
  cue: string
  expected: string | null // null = free production, self-graded only
  audioUrl?: string       // ses desteği için — şimdilik boş, ilerisi için hazır
  modelOverride?: string  // sadece isMarker=true satırlarda dolu olur
  isMarker?: boolean      // true ise bu bir cue değil, model değiştirme işaretidir
}

interface DrillTopic {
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

interface DrillProgress {
  reviewStage: number // -1 = never completed a pass
  nextReview: number | null
}

// ─── Data ─────────────────────────────────────────────────────────────────────

function buildUnits(level: Level): Unit[] {
  const sets: Record<Level, Omit<Unit, 'id' | 'completed' | 'locked' | 'progress'>[]> = {
    A1: [
      { title: 'Who am I', topic: 'Requests', grammar: 'To Be', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Who Are You?', topic: 'Self & Others', grammar: 'To Be & Have', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'What Is This?', topic: 'Pointing', grammar: 'Demonstratives', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Where Am I?', topic: 'Places', grammar: 'There Is / Are', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'A Normal Day', topic: 'Routines', grammar: 'Simple Present', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'What Time Is It?', topic: 'Time', grammar: 'Prepositions of Time', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Let\'s Go', topic: 'Movement', grammar: 'Go / Come', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'I Love This', topic: 'Preferences', grammar: 'Like + Noun / -ing', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'My Family', topic: 'Family', grammar: 'Possessives & Plurals', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'What Are They Like?', topic: 'Description', grammar: 'Adjectives', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'How Do I Feel?', topic: 'Feelings', grammar: 'Feel + Adjective', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'I\'d Like This', topic: 'Shopping', grammar: 'Quantifiers', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'I\'m Lost', topic: 'Directions', grammar: 'Imperatives', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'I Don\'t Feel Well', topic: 'Health', grammar: 'Have Got', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Staying in Touch', topic: 'Communication', grammar: 'Can / Could (requests)', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'What Happened Yesterday?', topic: 'Past', grammar: 'Simple Past', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'What\'s Happening Now?', topic: 'Present', grammar: 'Present Continuous', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'What\'s Next?', topic: 'Future', grammar: 'Going To', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Let Me Tell You...', topic: 'Storytelling', grammar: 'Sequencing Words', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Which Is Better?', topic: 'Comparison', grammar: 'Comparatives', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'What I Can Do', topic: 'Ability', grammar: 'Can / Can\'t', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Could You Help Me?', topic: 'Polite Requests', grammar: 'Can / Could / Let\'s', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Putting It All Together', topic: 'Review', grammar: 'Mixed Review', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
    ],
    A2: [
      { title: 'I Want This', topic: 'Requests', grammar: 'Want / Would Like', grammarPlaceholder: true, readingTitle: "Jessica's First Day of School", dictationSentence: "Today is Jessica's first day of kindergarten.", translation: 'Bugün Jessica\'nın anaokulundaki ilk günü.', transcript: "Jessica's first day of school. Today is Jessica's first day of kindergarten, and her parents walk to school. Jessica's mom walks with her to her classroom. Jessica meets her teacher. His name is Mr. Parker. The school bell rings at 8:45 a.m. Jessica hugs and kisses her mom goodbye. Jessica's mom says, \"I love you.\" At 9:00 a.m., Jessica stands for the national anthem. Mr. Parker calls out children's names. Each child yells back, \"Here\". Mr. Parker teaches them about letters. Mr. Parker teaches them about numbers. At 10:15 a.m., the students have recess. Recess is fun. The students get to play and eat. At 10:30 a.m., the students go to gym class. At 11:15 a.m., the students return to Mr. Parker's classroom. Mr. Parker tells the students to sit on the carpet. Mr. Parker reads the students a story. Mr. Parker teaches the students a song. The lunch bell rings.", audioUrl: '/jessicas-first-day.mp3', dictationSegments: [
        {"start":0.48,"end":4.0,"text":"Jessica's first day of school."},
        {"start":4.0,"end":8.33,"text":"Today is Jessica's first day of kindergarten."},
        {"start":8.5,"end":12.0,"text":"and her parents walk to school."},
        {"start":12.0,"end":16.67,"text":"Jessica's mom walks with her to her classroom."},
        {"start":16.83,"end":20.0,"text":"Jessica meets her teacher."},
        {"start":20.17,"end":23.17,"text":"His name is Mr. Parker."},
        {"start":23.17,"end":28.33,"text":"The school bell rings at 8:45 a.m."},
        {"start":30.56,"end":33.0,"text":"Jessica hugs and kisses her mom goodbye."},
        {"start":33.0,"end":37.5,"text":"Jessica's mom says, \"I love you.\""},
        {"start":37.5,"end":43.67,"text":"At 9:00 a.m., Jessica stands for the national anthem."},
        {"start":43.67,"end":47.83,"text":"Mr. Parker calls out children's names."},
        {"start":47.83,"end":51.5,"text":"Each child yells back, \"Here\"."},
        {"start":51.67,"end":56.17,"text":"Mr. Parker teaches them about letters."},
        {"start":56.17,"end":60.83,"text":"Mr. Parker teaches them about numbers."},
        {"start":61.0,"end":66.5,"text":"At 10:15 a.m., the students have recess."},
        {"start":66.5,"end":69.33,"text":"Recess is fun."},
        {"start":69.5,"end":73.0,"text":"The students get to play and eat."},
        {"start":73.17,"end":79.17,"text":"At 10:30 a.m., the students go to gym class."},
        {"start":79.17,"end":85.67,"text":"At 11:15 a.m., the students return to Mr. Parker's classroom."},
        {"start":85.83,"end":90.5,"text":"Mr. Parker tells the students to sit on the carpet."},
        {"start":90.5,"end":94.17,"text":"Mr. Parker reads the students a story."},
        {"start":94.17,"end":98.83,"text":"Mr. Parker teaches the students a song."},
        {"start":98.83,"end":101.67,"text":"The lunch bell rings."}
      ] },
      {
        title: 'Foundations and Rules',
        topic: 'Interview',
        grammar: 'Constitution, Principles and Rights / 1st - 12th',
        unitLabel: '100Q',
        hidePracticeSentence: true,
        dictationSentence: '',
        translation: '',
        transcript: '',
        questionChain: [
          {
            label: '1st Question',
            question: 'What is the supreme law of the land?',
            questionAudioUrl: '/civics-q1-question.mp3',
            questionTranslation: 'Ülkenin en yüksek kanunu nedir?',
            preDefinitionTitle: 'Supreme law of the land',
            preDefinitionText: 'Belirli bir ülkenin coğrafi/hukuki sınırları içindeki en üstün yasasını tanımlar.',
            preAnalogy: 'Hukuk sisteminde yasalar bir piramit gibidir. Piramidin en tepesinde yer alan metin supreme lawdur.',
            answerEn: 'The Constitution',
            answerTr: 'Anayasa',
            answerAudioUrl: '/civics-q1-answer.mp3',
            postAnalogy: 'Devletin gücünü sınırlandıran, vatandaşların temel haklarını güvenceye alan ve ülkedeki diğer tüm kuralları bağlayan en yetkili, en üstün yasa anlamına gelir. Eğer meclis, Anayasa\'ya aykırı bir yasa çıkarırsa, o yasa geçersiz sayılır veya iptal edilir. Onu bir "Ana Kural Kitabı" olarak düşünürsek, ülkede yazılan hiçbir alt kural, bu ana kitabın kurallarına aykırı olamaz.',
            videoUrl: '/civics-q1.mp4',
          },
          { label: '2nd Question', question: 'Content will be added soon.' },
          { label: '3rd Question', question: 'Content will be added soon.' },
          { label: '4th Question', question: 'Content will be added soon.' },
          { label: '5th Question', question: 'Content will be added soon.' },
        ],
      },
      { title: 'Introducing Myself, Extended', topic: 'Self', grammar: 'Present Simple vs Continuous', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Comparing Things', topic: 'Comparison', grammar: 'Comparatives & Superlatives', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Personality & Character', topic: 'Personality', grammar: 'Adverbs of Frequency', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'My Opinions', topic: 'Opinions', grammar: 'Because & So', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Likes & Preferences', topic: 'Preferences', grammar: 'Prefer / Would rather', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'What I Was Doing', topic: 'Past Continuous', grammar: 'Past Continuous', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Have You Ever...?', topic: 'Present Perfect', grammar: 'Present Perfect', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Since & For', topic: 'Duration', grammar: 'Since / For', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'My Life Experiences', topic: 'Life Experiences', grammar: 'Present Perfect vs Past Simple', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'My Future Plans', topic: 'Future Plans', grammar: 'Will vs Going to', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Requests & Permission', topic: 'Requests', grammar: 'Can / Could / May', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Advice & Obligation', topic: 'Advice', grammar: 'Should / Must / Have to', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Travel & Trips', topic: 'Travel', grammar: 'Travel Prepositions', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Phone & Email', topic: 'Communication', grammar: 'Reported Speech (basic)', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Appointments & Plans', topic: 'Appointments', grammar: 'Future Time Clauses', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Telling a Story', topic: 'Storytelling', grammar: 'Sequencing Words', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'If This Happens', topic: 'Conditionals', grammar: 'First Conditional', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Rules & Permission', topic: 'Obligation', grammar: "Must / Mustn't / Don't have to", grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'News & Media', topic: 'Media', grammar: 'Passive Voice (intro)', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Technology & Daily Life', topic: 'Technology', grammar: 'Present Perfect Continuous (intro)', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Working Life', topic: 'Work Life', grammar: 'Question Tags', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Formal Situations', topic: 'Formal Situations', grammar: 'Formal vs Informal Language', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Solving Problems', topic: 'Problem Solving', grammar: 'Modal Verbs of Deduction', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'Culture & Traditions', topic: 'Culture', grammar: 'Relative Clauses', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
      { title: 'A2 Complete Review & Bridge to B1', topic: 'Review', grammar: 'Mixed Review', grammarPlaceholder: true, dictationSentence: 'Example sentence.', translation: 'Example sentence.', transcript: 'Unit content will be added after this lesson is taught.' },
    ],
    B1: [
      { title: 'Present Perfect vs Past', topic: 'Tense comparison', grammar: 'Present Continuous', dictationSentence: 'I have lived in this city since I was a child.', translation: 'Çocukluğumdan beri bu şehirde yaşıyorum.', transcript: 'Tell me about where you live. I have lived in this city since I was a child. I know every street very well.' },
      { title: 'Passive Voice', topic: 'Passive structures', grammar: 'Simple Present', dictationSentence: 'The report was written by the team leader.', translation: 'Rapor ekip lideri tarafından yazıldı.', transcript: 'Who wrote the report? The report was written by the team leader. It was submitted before the deadline.' },
      { title: 'Reported Speech', topic: 'Indirect speech', grammar: 'Past Simple', dictationSentence: 'She said that she would call me in the morning.', translation: 'Sabah beni arayacağını söyledi.', transcript: 'Did she leave a message? She said that she would call me in the morning. I am still waiting for her call.' },
      { title: 'Second Conditional', topic: 'Hypothetical situations', grammar: 'Future Plans', dictationSentence: 'If I won the lottery, I would travel the world.', translation: 'Piyangoyu kazansaydım dünyayı gezerdi.', transcript: 'What would you do? If I won the lottery, I would travel the world for at least a year. Everywhere I dream about.' },
      { title: 'Third Conditional', topic: 'Unreal past', grammar: 'Past Simple', dictationSentence: 'If she had studied harder, she would have passed.', translation: 'Daha çok çalışsaydı geçebilirdi.', transcript: 'What a shame about the exam. If she had studied harder, she would have passed. It was a close result though.' },
      { title: 'Modal Perfect', topic: 'Modals in past', grammar: 'Simple Present', dictationSentence: 'He should have arrived by now.', translation: 'O şimdiye kadar gelmiş olmalıydı.', transcript: 'Where is he? He should have arrived by now. He left home three hours ago. I hope everything is alright.' },
      { title: 'Relative Clauses', topic: 'Who, which, that', grammar: 'Simple Present', dictationSentence: 'The woman who called this morning was my aunt.', translation: 'Bu sabah arayan kadın teyzimdi.', transcript: 'Did you speak to the caller? The woman who called this morning was my aunt. She wanted to invite us for dinner.' },
      { title: 'Gerunds & Infinitives', topic: 'Verb patterns', grammar: 'Present Continuous', dictationSentence: 'She enjoys listening to classical music while studying.', translation: 'Ders çalışırken klasik müzik dinlemeyi seviyor.', transcript: 'What does she like? She enjoys listening to classical music while studying. She says it helps her concentrate better.' },
      { title: 'Expressing Regret', topic: 'I wish / If only', grammar: 'Past Simple', dictationSentence: 'I wish I had taken that job opportunity.', translation: 'Keşke o iş fırsatını kaçırmasaydım.', transcript: 'Do you have any regrets? I wish I had taken that job opportunity. It would have changed my life completely.' },
      { title: 'Formal Writing', topic: 'Academic register', grammar: 'Simple Present', dictationSentence: 'The results indicate a significant improvement.', translation: 'Sonuçlar önemli bir iyileşmeye işaret ediyor.', transcript: 'What do the data show? The results indicate a significant improvement in students\' performance over the term.' },
      { title: 'Cause & Effect', topic: 'Linking words', grammar: 'Simple Present', dictationSentence: 'Due to heavy traffic, the bus arrived late.', translation: 'Yoğun trafik nedeniyle otobüs geç geldi.', transcript: 'Why were you late? Due to heavy traffic, the bus arrived forty minutes late. I apologise for the inconvenience.' },
      { title: 'Expressing Opinions', topic: 'Discourse markers', grammar: 'Simple Present', dictationSentence: 'In my opinion, reading is the best way to improve.', translation: 'Bana göre okumak gelişmenin en iyi yoludur.', transcript: 'What do you think? In my opinion, reading is the best way to improve your vocabulary and comprehension.' },
      { title: 'Describing Trends', topic: 'Data language', grammar: 'Present Continuous', dictationSentence: 'The number of online learners is increasing rapidly.', translation: 'Çevrimiçi öğrenci sayısı hızla artıyor.', transcript: 'What does the graph show? The number of online learners is increasing rapidly, especially among adults over thirty.' },
      { title: 'Narrative Tenses', topic: 'Telling stories', grammar: 'Past Simple', dictationSentence: 'While she was walking home, she found a wallet.', translation: 'Eve yürürken bir cüzdan buldu.', transcript: 'Tell me what happened. While she was walking home, she found a wallet on the pavement near the park.' },
      { title: 'Concession', topic: 'Although, however', grammar: 'Simple Present', dictationSentence: 'Although it was raining, they continued playing.', translation: 'Yağmur yağmasına rağmen oynamaya devam ettiler.', transcript: 'Why did they keep playing? Although it was raining, they continued playing because the match was almost over.' },
      { title: 'Academic Vocabulary', topic: 'IELTS word bank', grammar: 'Simple Present', dictationSentence: 'The study demonstrates a clear correlation.', translation: 'Çalışma açık bir korelasyon ortaya koyuyor.', transcript: 'Summarise the research. The study demonstrates a clear correlation between sleep quality and academic performance.' },
      { title: 'Presentations', topic: 'Formal speaking', grammar: 'Present Continuous', dictationSentence: 'I would like to begin by explaining the background.', translation: 'Arka planı açıklayarak başlamak istiyorum.', transcript: 'Please start your presentation. I would like to begin by explaining the background of our research project.' },
      { title: 'Negotiation', topic: 'Business English', grammar: 'Future Plans', dictationSentence: 'We would be willing to lower the price slightly.', translation: 'Fiyatı biraz düşürmeye razı oluruz.', transcript: 'Can we reach an agreement? We would be willing to lower the price slightly if you increase your order volume.' },
      { title: 'Culture & Values', topic: 'Intercultural topics', grammar: 'Simple Present', dictationSentence: 'Different cultures have different approaches to time.', translation: 'Farklı kültürlerin zamana farklı yaklaşımları vardır.', transcript: 'Let us discuss cultural differences. Different cultures have different approaches to time and punctuality.' },
      { title: 'B1 Final Review', topic: 'B1 Complete review', grammar: 'Present Continuous', dictationSentence: 'My English is getting better every single day.', translation: 'İngilizcim her geçen gün daha da iyileşiyor.', transcript: 'You have completed B1! My English is getting better every single day. I am proud of all the progress I have made.' },
    ],
    // B2 üniteler Sheets'ten yüklenir (bkz. B2_SHEET_CSV_URL sabiti ve useEffect).
    // Bu dizi, Sheets yüklenene kadar gösterilecek fallback — B2.J müfredatına göre.
    // Sheets yüklenince buildB2UnitsFromSheet() bu listeyi tamamen ezer.
    // Fallback'te tüm üniteler locked:true — return'de B2 için daima true atanır.
    B2: [
      { title: 'Nerede Kaldık',             topic: 'Konsolidasyon', grammar: 'B1 konsolidasyonu + tanılama',                       dictationSentence: '', translation: '', transcript: '' },
      { title: 'Keşke Öyle Yapsaydım',      topic: 'Koşullar',      grammar: '3. koşul · I wish · Past perfect',                  dictationSentence: '', translation: '', transcript: '' },
      { title: 'Olsaydı Şimdi Şöyle Olurdu', topic: 'Koşullar',    grammar: 'Karışık koşullar',                                   dictationSentence: '', translation: '', transcript: '' },
      { title: 'Olmuş Olmalı',              topic: 'Kiplik',        grammar: "must have / might have / can't have",                dictationSentence: '', translation: '', transcript: '' },
      { title: 'Yapmamalıydım',             topic: 'Kiplik',        grammar: "should have / needn't have ↔ didn't need to",       dictationSentence: '', translation: '', transcript: '' },
      { title: 'Yapılmış Oldu',             topic: 'Edilgen',       grammar: 'Tüm zamanlarda edilgen',                             dictationSentence: '', translation: '', transcript: '' },
      { title: 'Deniliyor ki',              topic: 'Edilgen',       grammar: 'Edilgen bildirim (It is said that / He is said to)', dictationSentence: '', translation: '', transcript: '' },
      { title: 'Yaptırdım',                topic: 'Ettirgen',      grammar: 'have / get something done',                          dictationSentence: '', translation: '', transcript: '' },
      { title: 'Aslında Ben Söyledim',      topic: 'Vurgu',         grammar: 'do/does/did vurgu + yarma cümleler',                 dictationSentence: '', translation: '', transcript: '' },
      { title: 'Asıl Mesele Şu',           topic: 'Bilgi yapısı',  grammar: 'What I need is... / It was X who...',                dictationSentence: '', translation: '', transcript: '' },
      { title: 'Ne O Ne Bu',               topic: 'Bağlaçlar',     grammar: 'neither...nor / not only...but also',                dictationSentence: '', translation: '', transcript: '' },
      { title: 'Raporu Bitirince',          topic: 'Cümlecikler',   grammar: 'Ortaç cümlecikleri (participle clauses)',            dictationSentence: '', translation: '', transcript: '' },
      { title: 'Orada Duran Adam',          topic: 'Cümlecikler',   grammar: 'İndirgenmiş sıfat cümlecikleri',                    dictationSentence: '', translation: '', transcript: '' },
      { title: 'Ki Bu da...',              topic: 'Cümlecikler',   grammar: 'Cümle-geneli which + edatlı sıfat cümlecikleri',    dictationSentence: '', translation: '', transcript: '' },
      { title: 'Kesin Değil ama',          topic: 'Çekince',       grammar: 'Hedging + kesinlik ölçeği',                         dictationSentence: '', translation: '', transcript: '' },
      { title: 'Eğilim Gösteriyor',        topic: 'Akademik',      grammar: 'tend to / appear to / be likely to',                dictationSentence: '', translation: '', transcript: '' },
      { title: 'Ne Dedi, Nasıl Dedi',      topic: 'Aktarım',       grammar: 'Bildirim fiilleri + kalıpları',                     dictationSentence: '', translation: '', transcript: '' },
      { title: 'Sormak Ayrı Bir İş',      topic: 'Aktarım',       grammar: 'ask rica ↔ dolaylı soru ailesi',                    dictationSentence: '', translation: '', transcript: '' },
      { title: 'O Zaman Gelecekti',        topic: 'Zamanlar',      grammar: 'future perfect/continuous + was going to / would',   dictationSentence: '', translation: '', transcript: '' },
      { title: 'Düşünüyorum ve Düşünürüm', topic: 'Zamanlar',     grammar: 'Durum/eylem fiillerinde continuous anlam farkı',     dictationSentence: '', translation: '', transcript: '' },
      { title: 'Resmî Dille Söylersek',    topic: 'Kayıt',         grammar: 'İsimleştirme + resmî/gayrı resmî eşdeğerlik',       dictationSentence: '', translation: '', transcript: '' },
      { title: 'Öte Yandan',              topic: 'Bağdaşıklık',   grammar: 'whereas / nonetheless / admittedly + paragraf bağdaşıklığı', dictationSentence: '', translation: '', transcript: '' },
      { title: 'Bu Kelime mi, Şu mu?',    topic: 'Kelime',        grammar: 'Yakın eşanlamlıların açımlanması (NSM)',             dictationSentence: '', translation: '', transcript: '' },
      { title: 'Doğal Duran Hangisi',      topic: 'Kelime',        grammar: 'Eşdizim + dilbilgisel eşdizim yoğunlaştırma',       dictationSentence: '', translation: '', transcript: '' },
      { title: 'Aynı Şeyi Başka Türlü',   topic: 'Dönüşüm',       grammar: 'Anahtar kelime dönüşümü (key word transformation)', dictationSentence: '', translation: '', transcript: '' },
      { title: 'Tez ve Karşı Tez',        topic: 'Konsolidasyon', grammar: 'Konsolidasyon + B2 First deneme yapısı',            dictationSentence: '', translation: '', transcript: '' },
    ],
    // 'P' (Kişisel) sekmesi — üniteleri yalnızca Units tablosundan gelir
    // (diğer seviyeler gibi: dosya adları tablodan, dosyalar GitHub'dan).
    // Tablo yüklenemezse burada ünite yok; en baştaki "Free Module" kartı
    // (withFreeModule) her zaman görünür.
    P: [],
  }

  return sets[level].map((u, i) => ({
    ...u,
    id: i + 1,
    completed: false,
    // B2 fallback listesinde tüm üniteler kilitli başlar.
    // Sheets yüklenince buildB2UnitsFromSheet() bu listeyi tamamen ezer.
    locked: level === 'A1' ? i > 0
          : level === 'A2' ? i > 1
          : level === 'P'  ? false
          : level === 'B2' ? true
          : true,
    progress: 0,
  }))
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function fmt(s: number) {
  return `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
}

type HintPart = { word: string; kind: 'ok' | 'hint' | 'mask' }

// ─── Shared small components ──────────────────────────────────────────────────

const MODULE_META = {
  grammar:   { label: 'Grammar',     icon: '📖', color: '#6366F1', bg: '#EEF2FF' },
  audio:     { label: 'Audio/Video', icon: '🎧', color: '#0EA5E9', bg: '#E0F2FE' },
  dictation: { label: 'Dictation',   icon: '✍️',  color: '#F59E0B', bg: '#FEF3C7' },
  shadowing: { label: 'Shadowing',   icon: '🎙️', color: '#10B981', bg: '#D1FAE5' },
  drill:     { label: 'Drill',       icon: '🎯', color: '#8B5CF6', bg: '#F5F3FF' },
  scene:     { label: 'Scene',       icon: '🏰', color: '#B45309', bg: '#FEF3C7' },
}

function Chip({ label, color, bg }: { label: string; color: string; bg: string }) {
  return (
    <span style={{
      fontSize: '10px', fontFamily: 'var(--font-mono)', fontWeight: 500,
      letterSpacing: '0.06em', textTransform: 'uppercase',
      color, background: bg, padding: '2px 7px', borderRadius: '4px',
    }}>{label}</span>
  )
}

// ─── Daily Dialogues (H / English Group B) ──────────────────────────────────
// Sabit (hardcode) kart: Sheet'e bağlı değil, 100Q kartının hemen arkasında durur.
// Yeni diyalog eklemek için: HTML dosyasını public klasörüne yükle, aşağıdaki
// dialogueChain listesine bir satır ekle.
// id 900: diğer kartların numaralarını kaydırmamak için ayrı bir numara.
const DIALOGUES_UNIT: Unit = {
  id: 900,
  title: 'Daily Dialogues',
  topic: 'Real Life',
  grammar: 'Everyday conversations',
  completed: false,
  locked: false,
  progress: 0,
  dictationSentence: '',
  translation: '',
  transcript: '',
  unitLabel: 'Dialogues',
  hidePracticeSentence: true,
  dialogueChain: [
    { title: 'Lunchroom Talk', description: 'Four short scenes from the school kitchen', url: '/lunchroom-talk.html' },
    { title: 'Lunchroom Talk 2', description: 'Four more scenes from the school kitchen', url: '/lunchroom-talk-2.html' },
  ],
}
// P (Kişisel) sekmesinin en başındaki sabit kart: Dictation ve Shadowing,
// bugünkü "cihazdan dosya seç" ekranlarıyla (PrivateDictation / PrivateShadowing).
// Tabloya bağlı değil; tablodaki P üniteleri ondan sonra Unit 1, Unit 2… diye gelir.
const FREE_MODULE_UNIT: Unit = {
  id: 901,
  title: 'My Dictation & Shadowing',
  topic: 'Kendi dosyaların',
  grammar: 'Cihazından ses ve altyazı seçerek serbest çalış',
  completed: false,
  locked: false,
  progress: 0,
  dictationSentence: '',
  translation: '',
  transcript: '',
  unitLabel: 'Free Module',
  unitId: 'P-FREE',
  hidePracticeSentence: true,
  hiddenModules: ['grammar', 'audio', 'drill', 'scene'],
  freeSourceSelect: true,
  freeModule: true,
}
function withFreeModule(lv: Level, list: Unit[]): Unit[] {
  if (lv !== 'P') return list
  return [FREE_MODULE_UNIT, ...list.filter(u => !u.freeModule)]
}
function withDialogues(lv: Level, list: Unit[]): Unit[] {
  if (lv !== 'A2' || list.some(u => u.id === DIALOGUES_UNIT.id)) return list
  const i = list.findIndex(u => u.unitLabel === '100Q')
  const at = i >= 0 ? i + 1 : list.length
  return [...list.slice(0, at), DIALOGUES_UNIT, ...list.slice(at)]
}

function DialogueView({ item, onBack }: { item: DialogueItem; onBack: () => void }) {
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

function BackBtn({ onClick, label = 'Back' }: { onClick: () => void; label?: string }) {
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

// ─── Local file source (kişisel alan — serbest ses/altyazı seçimi) ────────────
// Robust SRT parser: scans line-by-line for timecodes instead of relying on
// blank-line block splitting, so it tolerates missing blank lines between
// blocks, a BOM at the start of the file, CRLF endings, and captions that
// happen to start with a bare number. Ported from the standalone shadowing
// tool after real-world testing turned up all of these edge cases.
const SRT_TIME_RE = /(\d{1,2}):(\d\d):(\d\d)[,.](\d{1,3})\s*-->\s*(\d{1,2}):(\d\d):(\d\d)[,.](\d{1,3})/

function parseSRT(text: string): DictationSegment[] {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r/g, '').split('\n')
  const result: DictationSegment[] = []
  let i = 0
  while (i < lines.length) {
    const m = lines[i].match(SRT_TIME_RE)
    if (m) {
      const start = (+m[1]) * 3600 + (+m[2]) * 60 + (+m[3]) + (+m[4]) / Math.pow(10, m[4].length)
      const end = (+m[5]) * 3600 + (+m[6]) * 60 + (+m[7]) + (+m[8]) / Math.pow(10, m[8].length)
      i++
      const textLines: string[] = []
      while (i < lines.length && lines[i].trim() !== '') {
        if (/^\d+$/.test(lines[i].trim()) && SRT_TIME_RE.test(lines[i + 1] || '')) break
        textLines.push(lines[i])
        i++
      }
      const text2 = textLines.join(' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
      if (text2) result.push({ start, end, text: text2 })
    } else {
      i++
    }
  }
  return result
}

// Cümle sonunu hassas yakalar: timeupdate saniyede yalnızca ~4 kez geldiği için ses
// bir sonraki cümlenin ilk hecesine taşabiliyordu. Bu izleyici her ekran karesinde
// (saniyede ~60 kez) bakar; sekme arka plandayken timeupdate yedek olarak çalışır.
// isCurrent false dönerse (başka cümleye geçildi) sessizce kendini kapatır.
function watchSegmentEnd(audio: HTMLMediaElement, end: number, isCurrent: () => boolean, onReached: () => void): () => void {
  let raf = 0
  let stopped = false
  const cleanup = () => { stopped = true; cancelAnimationFrame(raf); audio.removeEventListener('timeupdate', check) }
  function check() {
    if (stopped) return
    if (!isCurrent()) { cleanup(); return }
    if (audio.currentTime >= end) { cleanup(); onReached() }
  }
  const tick = () => { check(); if (!stopped) raf = requestAnimationFrame(tick) }
  audio.addEventListener('timeupdate', check)
  raf = requestAnimationFrame(tick)
  return cleanup
}

// ─── MiniPlayer ───────────────────────────────────────────────────────────────

interface MiniPlayerHandle {
  playSegment: (start: number, end: number) => void
  seekAndPlay: (t: number) => void   // altyazı cümlesine dokununca o saniyeden çalmaya başlar
}

const MiniPlayer = forwardRef<MiniPlayerHandle, {
  audioUrl?: string
  duration?: number
  showTranscript: boolean
  onTime?: (t: number) => void      // çalma ilerledikçe/sarıldıkça güncel saniyeyi bildirir (senkron altyazı için)
  onToggleTranscript?: () => void   // verilmezse (gösterilecek metin yoksa) düğme hiç çıkmaz
  // Dikte: verilirse oynatıcı yalnızca bu aralıkta çalışır. Oynat, ileri/geri ve çubuk
  // hep bu cümlenin içinde kalır, ses cümle sonunda durur; süre ve çubuk cümleye göredir.
  segment?: { start: number; end: number } | null
}>(function MiniPlayer({ audioUrl, duration: fallbackDuration = 142, showTranscript, onToggleTranscript, onTime, segment }, ref) {
  const onTimeRef = useRef(onTime)
  onTimeRef.current = onTime
  const [playing, setPlaying] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [duration, setDuration] = useState(fallbackDuration)
  const [speed, setSpeed] = useState(1)
  const ivRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const segmentEndRef = useRef<number | null>(null)
  const seg = segment && segment.end > segment.start ? segment : null
  const segRef = useRef(seg)
  segRef.current = seg

  // Çalarken cümle sonunu her ekran karesinde kontrol et (yalnızca bir sınır varken).
  useEffect(() => {
    const audio = audioRef.current
    if (!audioUrl || !audio || !playing) return
    let raf = 0
    const tick = () => {
      const end = segmentEndRef.current
      if (end != null && audio.currentTime >= end) {
        audio.pause()
        segmentEndRef.current = null
        return
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, audioUrl])

  useImperativeHandle(ref, () => ({
    playSegment(start, end) {
      segmentEndRef.current = end
      const audio = audioRef.current
      if (audioUrl && audio) {
        // Tarayıcı sesin kendiliğinden başlamasını engellerse hata vermesin; öğrenci oynata basar.
        const seek = () => { audio.currentTime = start; audio.play().catch(() => {}) }
        if (audio.readyState >= 1) {
          seek()
        } else {
          const onMeta = () => { audio.removeEventListener('loadedmetadata', onMeta); seek() }
          audio.addEventListener('loadedmetadata', onMeta)
        }
      } else {
        setElapsed(start)
        setPlaying(true)
      }
    },
    seekAndPlay(t) {
      segmentEndRef.current = null
      const audio = audioRef.current
      if (audioUrl && audio) {
        audio.currentTime = t
        audio.play().catch(() => {})
      }
      setElapsed(t)
      onTimeRef.current?.(t)
    },
  }), [audioUrl])

  // Force a fresh metadata load whenever the source changes — matters for the
  // personal area, where audioUrl can switch between different locally-picked
  // blob URLs while this component stays mounted.
  useEffect(() => {
    if (audioUrl && audioRef.current) audioRef.current.load()
  }, [audioUrl])

  // Real playback: drive elapsed/duration/playing off the <audio> element.
  useEffect(() => {
    const audio = audioRef.current
    if (!audioUrl || !audio) return
    const onTimeUpdate = () => {
      setElapsed(audio.currentTime)
      onTimeRef.current?.(audio.currentTime)
      if (segmentEndRef.current != null && audio.currentTime >= segmentEndRef.current) {
        audio.pause()
        segmentEndRef.current = null
      }
    }
    const onLoadedMetadata = () => setDuration(audio.duration || fallbackDuration)
    const onPlay = () => setPlaying(true)
    const onPause = () => setPlaying(false)
    audio.addEventListener('timeupdate', onTimeUpdate)
    audio.addEventListener('loadedmetadata', onLoadedMetadata)
    audio.addEventListener('play', onPlay)
    audio.addEventListener('pause', onPause)
    return () => {
      audio.removeEventListener('timeupdate', onTimeUpdate)
      audio.removeEventListener('loadedmetadata', onLoadedMetadata)
      audio.removeEventListener('play', onPlay)
      audio.removeEventListener('pause', onPause)
    }
  }, [audioUrl, fallbackDuration])

  useEffect(() => {
    if (audioRef.current) audioRef.current.playbackRate = speed
  }, [speed])

  // Fallback simulated progress when no real audio source is wired up.
  useEffect(() => {
    if (audioUrl) return
    if (playing) {
      ivRef.current = setInterval(() => {
        setElapsed(e => {
          if (e >= duration) { setPlaying(false); return duration }
          return e + 0.5 * speed
        })
      }, 500)
    } else if (ivRef.current) clearInterval(ivRef.current)
    return () => { if (ivRef.current) clearInterval(ivRef.current) }
  }, [playing, speed, duration, audioUrl])

  function togglePlay() {
    const audio = audioRef.current
    if (audioUrl && audio) {
      if (playing) { audio.pause(); return }
      const sg = segRef.current
      if (sg) {
        // Cümlenin içinde duraklatıldıysa oradan devam; değilse (ya da sona geldiyse) cümle başından.
        if (audio.currentTime < sg.start || audio.currentTime >= sg.end - 0.05) audio.currentTime = sg.start
        segmentEndRef.current = sg.end
      } else {
        segmentEndRef.current = null
      }
      audio.play().catch(() => {})
    } else {
      setPlaying(p => !p)
    }
  }

  // t: gösterilen süreye göre (cümle varsa cümlenin başından itibaren saniye).
  function seek(t: number) {
    const sg = segRef.current
    if (sg) {
      const abs = Math.max(sg.start, Math.min(sg.end, sg.start + t))
      if (audioUrl && audioRef.current) {
        audioRef.current.currentTime = abs
        segmentEndRef.current = sg.end
      }
      setElapsed(abs)
      onTimeRef.current?.(abs)
      return
    }
    const clamped = Math.max(0, Math.min(duration, t))
    if (audioUrl && audioRef.current) {
      segmentEndRef.current = null
      audioRef.current.currentTime = clamped
    }
    setElapsed(clamped)
    onTimeRef.current?.(clamped)
  }

  // Cümle sınırı varsa ekrandaki süre, çubuk ve atlama adımları cümleye göredir.
  const shownDuration = seg ? seg.end - seg.start : duration
  const shownElapsed = seg ? Math.max(0, Math.min(shownDuration, elapsed - seg.start)) : elapsed
  const jump = seg ? 3 : 10
  const pct = shownDuration > 0 ? (shownElapsed / shownDuration) * 100 : 0

  return (
    <div style={{
      background: 'var(--card)', border: '1px solid var(--border)',
      borderRadius: '14px', padding: '14px 18px',
      display: 'flex', flexDirection: 'column', gap: '10px',
      boxShadow: '0 1px 6px rgba(15,23,42,0.06)',
    }}>
      {audioUrl && <audio ref={audioRef} src={audioUrl} preload="metadata" />}
      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
        {/* Rewind */}
        <button onClick={() => seek(shownElapsed - jump)} title={seg ? '3 s back' : '10 s back'} style={{ ...iconBtn }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M11 18V6l-8.5 6 8.5 6zm.5-6 8.5 6V6l-8.5 6z" /></svg>
        </button>
        {/* Play/Pause */}
        <button onClick={togglePlay} style={{
          width: '38px', height: '38px', borderRadius: '50%',
          background: 'var(--primary)', color: '#fff',
          border: 'none', cursor: 'pointer',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          flexShrink: 0, transition: 'transform 0.15s, box-shadow 0.15s',
          boxShadow: '0 2px 10px rgba(79,70,229,0.35)',
        }}
          onMouseEnter={e => { e.currentTarget.style.transform = 'scale(1.07)' }}
          onMouseLeave={e => { e.currentTarget.style.transform = 'scale(1)' }}
        >
          {playing
            ? <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M6 19h4V5H6zm8-14v14h4V5z" /></svg>
            : <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z" /></svg>}
        </button>
        {/* Forward */}
        <button onClick={() => seek(shownElapsed + jump)} title={seg ? '3 s forward' : '10 s forward'} style={{ ...iconBtn }}>
          <svg width="17" height="17" viewBox="0 0 24 24" fill="currentColor"><path d="M4 18l8.5-6L4 6v12zm9-12v12l8.5-6L13 6z" /></svg>
        </button>

        {/* Scrubber */}
        <div style={{ flex: 1, cursor: 'pointer' }}
          onClick={e => {
            const r = e.currentTarget.getBoundingClientRect()
            seek(((e.clientX - r.left) / r.width) * shownDuration)
          }}>
          <div style={{ height: '4px', background: 'var(--muted)', borderRadius: '4px', position: 'relative' }}>
            <div style={{ width: `${pct}%`, height: '100%', background: 'var(--primary)', borderRadius: '4px', position: 'relative', transition: 'width 0.3s linear' }}>
              <div style={{ position: 'absolute', right: '-5px', top: '-3px', width: '10px', height: '10px', borderRadius: '50%', background: 'var(--primary)' }} />
            </div>
          </div>
        </div>

        {/* Time */}
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: 'var(--muted-foreground)', flexShrink: 0 }}>
          {fmt(shownElapsed)} / {fmt(shownDuration)}
        </span>

        {/* Speed */}
        <select value={speed} onChange={e => setSpeed(Number(e.target.value))} style={{
          fontFamily: 'var(--font-mono)', fontSize: '11px',
          background: 'var(--secondary)', border: '1px solid var(--border)',
          color: 'var(--foreground)', borderRadius: '6px',
          padding: '4px 6px', cursor: 'pointer', outline: 'none', flexShrink: 0,
        }}>
          {[0.75, 1, 1.25, 1.5].map(s => <option key={s} value={s}>{s}×</option>)}
        </select>

        {/* Transcript toggle — yalnızca gösterilecek metin varsa */}
        {onToggleTranscript && <button onClick={onToggleTranscript} style={{
          padding: '6px 12px', borderRadius: '8px',
          border: `1px solid ${showTranscript ? 'rgba(79,70,229,0.4)' : 'var(--border)'}`,
          background: showTranscript ? 'rgba(79,70,229,0.08)' : 'var(--secondary)',
          color: showTranscript ? 'var(--primary)' : 'var(--muted-foreground)',
          fontSize: '12px', fontWeight: 600, cursor: 'pointer', flexShrink: 0,
          transition: 'all 0.15s', whiteSpace: 'nowrap',
        }}>
          {showTranscript ? 'Hide Transcript' : 'Show Transcript'}
        </button>}
      </div>
    </div>
  )
})

const iconBtn: React.CSSProperties = {
  background: 'var(--secondary)', border: '1px solid var(--border)',
  borderRadius: '8px', padding: '6px', cursor: 'pointer',
  color: 'var(--foreground)', display: 'flex', alignItems: 'center', justifyContent: 'center',
  transition: 'background 0.15s', flexShrink: 0,
}

// ─── Views ────────────────────────────────────────────────────────────────────

// Çocuk paneli önizlemesinin durumu (yalnızca öğretmen; bu sekme boyunca hatırlanır)
const KIDS_SCENARIOS: [KidsScenario, string][] = [['start', 'Yeni başlamış'], ['waiting', 'Hepsi bitti · öğretmen bakıyor'], ['approved', 'Öğretmen onayladı'], ['long', 'Örnek: 8 ünite']]
function readKidsScenario(): KidsScenario {
  try { const v = sessionStorage.getItem('nc_kids_scenario'); if (KIDS_SCENARIOS.some(([k]) => k === v)) return v as KidsScenario } catch { /* yok */ }
  return 'start'
}
function writeKidsScenario(v: KidsScenario) { try { sessionStorage.setItem('nc_kids_scenario', v) } catch { /* yok */ } }
// Önizlemede görünüm (P47): öğretmen görünümü ya da "Çocuğun gözüyle" (ekran çocuğunkiyle aynı)
function readKidsChildView(): boolean { try { return sessionStorage.getItem('nc_kids_childview') === '1' } catch { return false } }
function writeKidsChildView(v: boolean) { try { sessionStorage.setItem('nc_kids_childview', v ? '1' : '0') } catch { /* yok */ } }

function EntryScreen({ onPickProfile, onPickOwner, canUse, greetingName, isTeacher, onLogout, onAdmin, live, onLive }: {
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

function DashboardView({ level, units, loading, onSelectUnit, onMemory, memoryCounts, unutmama }: {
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

function UnitDetailView({ unit, level, onBack, onModule, onGrammar, onQuestion, onDialogue, onDictationAll, onShadowingAll, onDrill, onScene, grammarSlots, memoryItems }: {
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

const PLACEHOLDER_RULE = {
  rule: 'Unit content will be added after this lesson is taught.',
  ruleTr: '',
  examples: [{ en: 'Example sentence.', tr: 'Example sentence.', highlight: '' }],
}

function HighlightedSentence({ text, highlight }: { text: string; highlight: string }) {
  if (!highlight) return <>{text}</>
  const idx = text.indexOf(highlight)
  if (idx === -1) return <>{text}</>
  return (
    <>
      {text.slice(0, idx)}
      <span style={{ color: '#2563EB', fontWeight: 700 }}>{text.slice(idx, idx + highlight.length)}</span>
      {text.slice(idx + highlight.length)}
    </>
  )
}

function renderGrammarBlocks(blocks: GrammarBlock[]) {
  return blocks.map((block, i) => {
    if (block.kind === 'box') {
      return (
        <div key={i} style={{ background: '#EEF2FF', border: '1px solid rgba(99,102,241,0.2)', borderRadius: '14px', padding: '20px 24px' }}>
          <p style={{ margin: '0 0 6px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#6366F1', textTransform: 'uppercase', letterSpacing: '0.1em' }}>{block.label}</p>
          {block.en && <p style={{ margin: 0, fontSize: '15px', lineHeight: 1.7, color: '#1E1B4B' }}>{block.en}</p>}
          {block.tr && <p style={{ margin: '6px 0 0', fontSize: '13px', lineHeight: 1.6, color: '#4F46E5', fontStyle: 'italic' }}>({block.tr})</p>}
        </div>
      )
    }
    if (block.kind === 'list') {
      return (
        <div key={i} style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <p style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>{block.label}</p>
          {block.items?.map((item, j) => (
            <div key={j} style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px 20px' }}>
              <p style={{ margin: '0 0 5px', fontSize: '15px', fontWeight: 500, lineHeight: 1.5 }}>{item.term}</p>
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)', lineHeight: 1.6 }}>{item.explanation}</p>
            </div>
          ))}
        </div>
      )
    }
    return (
      <div key={i} style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '14px', padding: '20px 24px' }}>
        <p style={{ margin: '0 0 6px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>{block.label}</p>
        {block.en && <p style={{ margin: '0 0 6px', fontSize: '16px', fontWeight: 500 }}>{block.en}</p>}
        {block.tr && <p style={{ margin: 0, fontSize: '14px', color: 'var(--muted-foreground)', lineHeight: 1.7, fontStyle: block.en ? 'italic' : 'normal' }}>{block.tr}</p>}
      </div>
    )
  })
}

function AudioIconButton({ src, bg }: { src: string; bg?: string }) {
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

// Splits a Sheet cell's text into multiple sections wherever a line contains
// only "---" (Alt+Enter within the cell to create the separator line). Lets
// one field render as several stacked cards instead of a single block.
function splitSections(text?: string): string[] {
  if (!text) return []
  const lines = text.split('\n')
  const sections: string[] = []
  let current: string[] = []
  for (const line of lines) {
    // Google Sheets' "smart dashes" autocorrect turns --- into a single
    // en/em dash character, so accept one dash-like char, or 2+ literal
    // hyphens (avoids false-matching a lone "-" used in normal text).
    if (/^(-{2,}|[–—]+)$/.test(line.trim())) {
      sections.push(current.join('\n').trim())
      current = []
    } else {
      current.push(line)
    }
  }
  sections.push(current.join('\n').trim())
  return sections.filter(s => s.length > 0)
}

// Renders one or more stacked cards from a Sheet text field, splitting on
// --- (or Sheets' autocorrected em/en dash) into separate cards, and turning
// a leading "#" line within any section into that card's bold title.
// leadingTitle (from a separate *Title column) becomes the first card's
// title when that first section doesn't already start with its own #.
function renderTextCards(text?: string, opts?: { italic?: boolean; leadingTitle?: string }) {
  const italic = !!opts?.italic
  const sections = splitSections(text)
  if (sections.length === 0 && !opts?.leadingTitle) return null
  if (sections.length === 0) {
    return (
      <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '14px', padding: '20px 24px' }}>
        <p style={{ margin: 0, fontSize: italic ? '15px' : '16px', fontWeight: 700, color: 'var(--foreground)' }}>{opts?.leadingTitle}</p>
      </div>
    )
  }
  return (
    <>
      {sections.map((sec, i) => {
        const lines = sec.split('\n')
        let title: string | undefined
        let body = sec
        if (lines[0].trim().startsWith('#')) {
          title = lines[0].trim().replace(/^#+\s*/, '')
          body = lines.slice(1).join('\n').trim()
        } else if (i === 0 && opts?.leadingTitle) {
          title = opts.leadingTitle
        }
        return (
          <div key={i} style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '14px', padding: '20px 24px' }}>
            {title && <p style={{ margin: body ? '0 0 6px' : 0, fontSize: italic ? '15px' : '16px', fontWeight: 700, color: 'var(--foreground)' }}>{title}</p>}
            {body && <p style={{ margin: 0, fontSize: '14px', color: italic ? 'var(--foreground)' : 'var(--muted-foreground)', lineHeight: 1.7, fontStyle: italic ? 'italic' : 'normal', whiteSpace: 'pre-wrap' }}>{body}</p>}
          </div>
        )
      })}
    </>
  )
}

function GrammarView({ unit, question, onBack, grammarBlocks, grammarSlotLabel, slideMode }: { unit: Unit; question?: QuestionItem; onBack: () => void; grammarBlocks?: GrammarSheetBlock[] | null; grammarSlotLabel?: string; slideMode?: boolean }) {
  const [showAnswer, setShowAnswer] = useState(false)
  const rule = PLACEHOLDER_RULE
  return (
    <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '680px' }}>
      <BackBtn onClick={onBack} label={unit.title} />

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: MODULE_META.grammar.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>📖</div>
        <div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '26px', fontWeight: 700, margin: 0 }}>
            {question ? `${question.sectionTitle || unit.grammar.split(' / ')[0]} / ${question.label}` : (grammarSlotLabel ?? unit.grammar)}
          </h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)' }}>Grammar · {unit.title}</p>
        </div>
      </div>

      {grammarBlocks && grammarBlocks.length > 0 && !question ? (
        slideMode ? (
          <>
            {grammarBlocks.filter(b => b.type === 'HEADER').map((block, i) => (
              <GrammarSheetBlockView key={`h${i}`} block={block} />
            ))}
            {grammarBlocks.filter(b => b.type !== 'HEADER').length > 0 && (
              <GrammarSlideshow key={`${unit.unitId ?? unit.title}::${grammarSlotLabel ?? ''}`} blocks={grammarBlocks.filter(b => b.type !== 'HEADER')} />
            )}          </>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
            {grammarBlocks.map((block, i) => (
              <GrammarSheetBlockView key={i} block={block} />
            ))}
          </div>
        )
      ) : question ? (
        <>
          {/* Question box, with listen icon */}
          <div style={{ background: '#EEF2FF', border: '1px solid #B20909', borderRadius: '14px', padding: '20px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
            <div>
              <p style={{ margin: '0 0 6px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#B20909', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Question</p>
              <p style={{ margin: 0, fontSize: '15px', fontWeight: 700, lineHeight: 1.7, color: '#1E1B4B', whiteSpace: 'pre-wrap' }}>{question.question}</p>
            </div>
            {question.questionAudioUrl && <AudioIconButton src={question.questionAudioUrl} bg="#B20909" />}
          </div>

          {/* Translation box */}
          {question.questionTranslation && (
            <div style={{ background: '#EEF2FF', border: '1px solid rgba(99,102,241,0.2)', borderRadius: '14px', padding: '20px 24px' }}>
              <p style={{ margin: '0 0 6px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#6366F1', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Translation</p>
              <p style={{ margin: 0, fontSize: '15px', lineHeight: 1.7, color: '#1E1B4B', whiteSpace: 'pre-wrap' }}>{question.questionTranslation}</p>
            </div>
          )}

          {/* Question explanation, shown before the answer is revealed */}
          {question.explanation && (
            <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px 20px' }}>
              <p style={{ margin: 0, fontSize: '14px', color: 'var(--muted-foreground)', lineHeight: 1.7, whiteSpace: 'pre-wrap' }}>{question.explanation}</p>
            </div>
          )}

          {/* Pre-answer definition + analogy */}
          {renderTextCards(question.preDefinitionText, { leadingTitle: question.preDefinitionTitle })}
          {renderTextCards(question.preAnalogy, { italic: true })}

          {!showAnswer && (question.answerEn || question.postDefinitionText || question.postAnalogy) && (
            <button
              onClick={() => setShowAnswer(true)}
              style={{
                alignSelf: 'flex-start', background: 'var(--primary)', color: '#fff', border: 'none',
                borderRadius: '10px', padding: '10px 22px', fontSize: '14px', fontWeight: 600, cursor: 'pointer',
              }}
            >
              Cevabı gör
            </button>
          )}

          {showAnswer && (
            <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
              {question.answerEn && (
                <div style={{ background: '#EEF2FF', border: '1px solid #33710F', borderRadius: '14px', padding: '20px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '16px' }}>
                  <div>
                    <p style={{ margin: '0 0 6px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#33710F', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Answer</p>
                    <p style={{ margin: 0, fontSize: '15px', fontWeight: 700, color: '#1E1B4B', whiteSpace: 'pre-wrap' }}>{question.answerEn}</p>
                  </div>
                  {question.answerAudioUrl && <AudioIconButton src={question.answerAudioUrl} bg="#33710F" />}
                </div>
              )}
              {question.answerTr && (
                <div style={{ background: '#EEF2FF', border: '1px solid rgba(99,102,241,0.2)', borderRadius: '14px', padding: '20px 24px' }}>
                  <p style={{ margin: '0 0 6px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#6366F1', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Translation</p>
                  <p style={{ margin: 0, fontSize: '15px', lineHeight: 1.7, color: '#1E1B4B', whiteSpace: 'pre-wrap' }}>{question.answerTr}</p>
                </div>
              )}
              {renderTextCards(question.postDefinitionText, { leadingTitle: question.postDefinitionTitle })}
              {renderTextCards(question.postAnalogy, { italic: true })}
            </div>
          )}
        </>
      ) : unit.customGrammarBlocks ? (
        renderGrammarBlocks(unit.customGrammarBlocks)
      ) : (
        <>
          {/* Rule box */}
          <div style={{ background: '#EEF2FF', border: '1px solid rgba(99,102,241,0.2)', borderRadius: '14px', padding: '20px 24px' }}>
            <p style={{ margin: '0 0 6px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#6366F1', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Rule</p>
            <p style={{ margin: 0, fontSize: '15px', lineHeight: 1.7, color: '#1E1B4B' }}>{rule.rule}</p>
            {rule.ruleTr && <p style={{ margin: '6px 0 0', fontSize: '13px', lineHeight: 1.6, color: '#4F46E5', fontStyle: 'italic' }}>({rule.ruleTr})</p>}
          </div>

          {/* Examples */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <p style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Examples</p>
            {rule.examples.map((ex, i) => (
              <div key={i} style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px 20px' }}>
                <p style={{ margin: '0 0 5px', fontSize: '15px', fontWeight: 500, lineHeight: 1.5 }}><HighlightedSentence text={ex.en} highlight={ex.highlight} /></p>
                <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)', fontStyle: 'italic' }}>{ex.tr}</p>
              </div>
            ))}
          </div>

        </>
      )}
    </div>
  )
}

// ─── Kilidi açık ama içeriği olmayan kart ─────────────────────────────────────
// Sheet'te kart kilidi FALSE ama içerik (ses, altyazı, grammar, drill, sahne)
// henüz eklenmemişse boş ekran yerine bu görünür. 'loading' = altyazı dosyası
// hâlâ indiriliyor.
function ModuleNoticeView({ unit, moduleKey, loading, onBack }: {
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

// ─── Klip listesi uyarısı ─────────────────────────────────────────────────────
// Sheet'te dosya sayısı ile cümle sayısı tutmazsa yanlış eşleştirme yapmak
// yerine bunu gösteriyoruz (drill'deki eksik model uyarısı gibi).
function ClipMismatchWarning({ fileCount, textCount, filesColumn, textsColumn }: { fileCount: number; textCount: number; filesColumn: string; textsColumn: string }) {
  return (
    <div style={{ background: '#FFFBEB', border: '1px solid #FCD34D', borderRadius: '14px', padding: '18px 20px', color: '#92400E', fontSize: '14px', lineHeight: 1.6 }}>
      ⚠️ Ses dosyası sayısı ({fileCount}) ile cümle sayısı ({textCount}) eşit değil. Sheet'te <b>{filesColumn}</b> ve <b>{textsColumn}</b> sütunlarını kontrol et — her ses dosyasının karşısında, aynı sırada bir cümle olmalı.
    </div>
  )
}

// ─── Senkron altyazı (Audio/Video kartı) ─────────────────────────────────────
// audio_video_srt_url doluysa ses ya da video çalarken altta o an söylenen cümle
// büyük görünür, altında tüm cümleler listelenir; çalan cümle vurgulanır ve bir
// cümleye dokununca ses/video o saniyeden devam eder.
function activeSegmentIndex(segments: DictationSegment[], t: number): number {
  let idx = -1
  for (let i = 0; i < segments.length; i++) {
    if (segments[i].start <= t + 0.05 && (idx === -1 || segments[i].start >= segments[idx].start)) idx = i
  }
  return idx
}

function SyncedSubtitles({ segments, currentTime, onSeek }: {
  segments: DictationSegment[]
  currentTime: number
  onSeek: (t: number) => void
}) {
  const [showSubs, setShowSubs] = useState(true)
  const listRef = useRef<HTMLDivElement>(null)
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])
  const active = activeSegmentIndex(segments, currentTime)

  // Listeyi yalnızca kendi içinde kaydır — sayfanın kendisi zıplamasın.
  useEffect(() => {
    const box = listRef.current
    const el = active >= 0 ? itemRefs.current[active] : null
    if (!box || !el) return
    if (el.offsetTop < box.scrollTop) box.scrollTo({ top: Math.max(0, el.offsetTop - 8), behavior: 'smooth' })
    else if (el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTo({ top: el.offsetTop + el.offsetHeight - box.clientHeight + 8, behavior: 'smooth' })
  }, [active])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <p style={{ margin: 0, fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Subtitles</p>
        <button onClick={() => setShowSubs(v => !v)} style={{
          padding: '6px 12px', borderRadius: '8px', border: '1px solid var(--border)', background: 'var(--secondary)',
          color: 'var(--foreground)', fontSize: '12px', fontWeight: 600, cursor: 'pointer',
        }}>{showSubs ? 'Hide subtitles' : 'Show subtitles'}</button>
      </div>

      {showSubs && (
        <>
          <div style={{
            background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '16px', padding: '22px 20px',
            minHeight: '84px', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center',
          }}>
            <p style={{ margin: 0, fontSize: '20px', lineHeight: 1.5, fontWeight: 600, color: 'var(--foreground)' }}>
              {active >= 0 ? segments[active].text : '…'}
            </p>
          </div>

          <div ref={listRef} style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '340px', overflowY: 'auto', paddingRight: '4px' }}>
            {segments.map((sg, i) => (
              <button key={i} ref={el => { itemRefs.current[i] = el }} onClick={() => onSeek(sg.start)} style={{
                textAlign: 'left', padding: '12px 16px', borderRadius: '12px', flexShrink: 0, cursor: 'pointer',
                border: `1.5px solid ${i === active ? 'rgba(14,165,233,0.5)' : 'var(--border)'}`,
                background: i === active ? MODULE_META.audio.bg : 'var(--card)',
                display: 'flex', alignItems: 'flex-start', gap: '12px',
              }}>
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: i === active ? MODULE_META.audio.color : 'var(--muted-foreground)', marginTop: '3px' }}>{i + 1}</span>
                <span style={{ fontSize: '15px', lineHeight: 1.6, color: 'var(--foreground)', fontWeight: i === active ? 600 : 400 }}>{sg.text}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function AudioView({ unit, onBack }: { unit: Unit; onBack: () => void }) {
  const [showTranscript, setShowTranscript] = useState(false)
  // Senkron altyazı için çalma zamanı + oynatıcıya erişim (ses: MiniPlayer, video: <video>)
  const [time, setTime] = useState(0)
  const videoRef = useRef<HTMLVideoElement>(null)
  const playerRef = useRef<MiniPlayerHandle>(null)
  const subtitleSegments = unit.mediaSegments ?? []

  // Kaynak sırası: önce bağımsız mediaUrl (sheet'ten), yoksa eski
  // videoUrl/passiveVideo alanları — böylece daha önce elle girilmiş
  // hiçbir ünite bozulmuyor.
  const src = unit.mediaUrl || (unit.passiveVideo ? unit.videoUrl : undefined)
  const isVideo = unit.mediaUrl
    ? /\.(mp4|mov|webm)$/i.test(unit.mediaUrl)
    : !!(unit.passiveVideo && unit.videoUrl)

  if (isVideo && src) {
    return (
      <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '720px' }}>
        <BackBtn onClick={onBack} label={unit.title} />

        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: MODULE_META.audio.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>🎧</div>
          <div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '26px', fontWeight: 700, margin: 0 }}>Audio / Video</h2>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)' }}>{unit.title} · Watch the video</p>
          </div>
        </div>

        <video
          ref={videoRef}
          src={src}
          controls
          controlsList="nodownload noplaybackrate"
          onTimeUpdate={e => setTime(e.currentTarget.currentTime)}
          style={{ width: '100%', borderRadius: '16px', background: '#000' }}
        />

        {subtitleSegments.length > 0 && (
          <SyncedSubtitles
            segments={subtitleSegments}
            currentTime={time}
            onSeek={t => { const v = videoRef.current; if (v) { v.currentTime = t; v.play().catch(() => {}) } }}
          />
        )}
      </div>
    )
  }

  return (
    <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '720px' }}>
      <BackBtn onClick={onBack} label={unit.title} />

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: MODULE_META.audio.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>🎧</div>
        <div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '26px', fontWeight: 700, margin: 0 }}>Audio / Video</h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)' }}>{unit.title} · Listening practice</p>
        </div>
      </div>

      {/* Visual player card — gerçek süre aşağıdaki oynatıcıda, dosya
          yüklenince kendiliğinden görünüyor; burada sabit bir süre yazmıyoruz. */}
      <div style={{
        background: 'linear-gradient(135deg, #1E3A8A, #3730A3)',
        borderRadius: '20px', padding: '32px', color: '#fff',
        display: 'flex', flexDirection: 'column', gap: '8px', alignItems: 'center',
      }}>
        <div style={{ fontSize: '36px', marginBottom: '8px' }}>🎧</div>
        <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 600 }}>{unit.title}</p>
        <p style={{ margin: 0, fontSize: '13px', opacity: 0.65, fontFamily: 'var(--font-mono)' }}>Listening</p>
      </div>

      <MiniPlayer ref={playerRef} audioUrl={src} onTime={setTime} showTranscript={showTranscript} onToggleTranscript={unit.transcript ? () => setShowTranscript(t => !t) : undefined} />

      {showTranscript && unit.transcript && (
        <div className="anim-slide-down" style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '14px', padding: '20px 24px' }}>
          <p style={{ margin: '0 0 8px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Transcript</p>
          <p style={{ margin: 0, fontSize: '15px', lineHeight: 1.8, color: 'var(--foreground)' }}>{unit.transcript}</p>
        </div>
      )}

      {subtitleSegments.length > 0 && (
        <SyncedSubtitles
          segments={subtitleSegments}
          currentTime={time}
          onSeek={t => playerRef.current?.seekAndPlay(t)}
        />
      )}
    </div>
  )
}

// Ünitelerin dikte ekranı: ses ve cümleler yalnızca Units tablosundan gelir (dosya seçme yok;
// Private alanın kendi ekranı PrivateDictation.tsx'tedir).
function DictationView({ unit, onBack }: { unit: Unit; onBack: () => void }) {
  const activeAudioUrl = unit.audioUrl

  const segments = useMemo<DictationSegment[]>(() => {
    // Sheet'ten gelen ünite: yalnızca dictation_srt_url'den okunan cümleler (tek cümlelik yedek yok)
    if (unit.fromSheet) return unit.dictationSegments ?? []
    return (unit.dictationSegments && unit.dictationSegments.length > 0)
      ? unit.dictationSegments
      : [{ start: 0, end: 0, text: unit.dictationSentence }]
  }, [unit.fromSheet, unit.dictationSegments, unit.dictationSentence])

  const [showTranscript, setShowTranscript] = useState(false)
  const [typed, setTyped] = useState('')
  const [curIndex, setCurIndex] = useState(0)
  const [checked, setChecked] = useState(false)
  const [readyForNext, setReadyForNext] = useState(false)
  const [answered, setAnswered] = useState<boolean[]>(() => new Array(segments.length).fill(false))
  const [correctCount, setCorrectCount] = useState(0)
  const [hintOnWrong, setHintOnWrong] = useState(true)
  const [fullOnWrong, setFullOnWrong] = useState(false)
  const [showSettings, setShowSettings] = useState(false)
  const [pastListOpen, setPastListOpen] = useState(false)
  // Reset 1. cümledeyken de kutuyu açıp cümleyi baştan çalsın diye (cümle numarası değişmese de)
  const [resetTick, setResetTick] = useState(0)
  const playerRef = useRef<MiniPlayerHandle>(null)
  const textareaRef = useRef<HTMLTextAreaElement>(null)
  // Öğrenci etkinliği: ilk denemede yanlış yazılan cümleler (sonra doğru tamamlanırsa "ipucuyla")
  const wrongFirstRef = useRef<Set<number>>(new Set())

  const done = curIndex >= segments.length
  const currentSegment = done ? null : segments[curIndex]
  // Transcript ipucu: ünitede ayrı bir transcript yoksa altyazı dosyasındaki cümlelerden kendiliğinden oluşur
  const hintText = unit.transcript || segments.map(sg => sg.text).filter(Boolean).join(' ')

  // Oynatıcının sınırı: o anki cümle. Hepsi bitince altyazıda konuşmanın başladığı yerden
  // bittiği yere kadar — baştaki müzik/efekt hiçbir durumda çalınmaz.
  const speechRange = useMemo(() => {
    const timed = segments.filter(sg => sg.end > sg.start)
    if (timed.length === 0) return null
    return { start: Math.min(...timed.map(sg => sg.start)), end: Math.max(...timed.map(sg => sg.end)) }
  }, [segments])
  const playerSegment = currentSegment
    ? (currentSegment.end > currentSegment.start ? { start: currentSegment.start, end: currentSegment.end } : null)
    : speechRange

  // Reset practice state whenever a different unit's segments load in.
  useEffect(() => {
    setCurIndex(0)
    setAnswered(new Array(segments.length).fill(false))
    setCorrectCount(0)
    wrongFirstRef.current = new Set()
  }, [segments])

  // Load a fresh segment: reset the answer box, and play the new audio range.
  useEffect(() => {
    setTyped('')
    setChecked(false)
    setReadyForNext(false)
    if (currentSegment) {
      playerRef.current?.playSegment(currentSegment.start, currentSegment.end)
      textareaRef.current?.focus()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curIndex, segments, resetTick])

  // Ünitedeki özel isimler (bütün cümlelerden; Units'teki dictation_goster / dictation_sor istisnaları)
  const nameSet = useMemo(
    () => buildNameSet(segments.map(sg => sg.text), { show: unit.dictationNamesShow, ask: unit.dictationNamesAsk }),
    [segments, unit.dictationNamesShow, unit.dictationNamesAsk]
  )
  const sentenceNames = currentSegment ? namesInSentence(currentSegment.text, nameSet) : []
  const check = useMemo(() => (checked && currentSegment ? checkDictation(currentSegment.text, typed, nameSet) : null), [checked, currentSegment, typed, nameSet])
  const allCorrect = check?.allOk ?? false

  function checkAnswer() {
    if (!currentSegment || !typed.trim()) return
    const result = checkDictation(currentSegment.text, typed, nameSet)
    setChecked(true)
    setReadyForNext(result.allOk)
    if (!answered[curIndex]) {
      setAnswered(a => { const next = [...a]; next[curIndex] = true; return next })
      if (result.allOk) setCorrectCount(c => c + 1)
      activityStat('dictation', st => { bump(st, 'written'); if (result.allOk) bump(st, 'first') })
      if (!result.allOk) { wrongFirstRef.current.add(curIndex); activityMiss('dictation', currentSegment.text, typed) }
    } else if (result.allOk && wrongFirstRef.current.has(curIndex)) {
      wrongFirstRef.current.delete(curIndex)
      activityStat('dictation', st => bump(st, 'hinted'))
    }
  }

  function goNext() {
    setCurIndex(i => Math.min(segments.length, i + 1))
  }

  function goPrev() {
    setCurIndex(i => Math.max(0, i - 1))
  }

  // Yalnızca geçilmiş (mevcut dahil) cümlelere atlanabilir — dictation'da
  // öğrenci henüz duymadığı bir cümleyi görmemeli.
  function goToPast(i: number) {
    if (i > curIndex) return
    setCurIndex(i)
  }

  function replay() {
    if (currentSegment) playerRef.current?.playSegment(currentSegment.start, currentSegment.end)
  }

  function handleReset() {
    setCurIndex(0)
    setAnswered(new Array(segments.length).fill(false))
    setCorrectCount(0)
    wrongFirstRef.current = new Set()
    setShowTranscript(false)
    setResetTick(t => t + 1)
  }

  // Keyboard shortcuts: Enter checks/advances, Ctrl+R replays, ←/→ navigate segments.
  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const inTextarea = document.activeElement === textareaRef.current
      if (inTextarea && e.key === 'Enter') {
        e.preventDefault()
        if (readyForNext) goNext(); else checkAnswer()
      }
      if (e.ctrlKey && e.key.toLowerCase() === 'r') {
        e.preventDefault()
        replay()
      }
      if (e.key === 'ArrowLeft' && !inTextarea) { if (curIndex > 0) goPrev() }
      if (e.key === 'ArrowRight' && !inTextarea) { if (curIndex < segments.length - 1) goNext() }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [curIndex, readyForNext, typed, answered, segments])

  return (
    <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '680px' }}>
      <BackBtn onClick={onBack} label={unit.title} />

      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: MODULE_META.dictation.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>✍️</div>
          <div>
            <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '26px', fontWeight: 700, margin: 0 }}>Dictation</h2>
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)' }}>{unit.title} · Type what you hear</p>
            {unit.readingTitle && <p style={{ margin: '2px 0 0', fontSize: '12px', color: 'var(--primary)', fontWeight: 500 }}>📖 {unit.readingTitle}</p>}
          </div>
        </div>
        <button onClick={() => setShowSettings(s => !s)} title="Settings" style={{ ...iconBtn, borderRadius: '50%' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M19.14 12.94a7.14 7.14 0 0 0 .06-.94 7.14 7.14 0 0 0-.06-.94l2.03-1.58a.5.5 0 0 0 .12-.64l-1.92-3.32a.5.5 0 0 0-.6-.22l-2.39.96a7.03 7.03 0 0 0-1.62-.94l-.36-2.54a.5.5 0 0 0-.5-.42h-3.84a.5.5 0 0 0-.5.42l-.36 2.54c-.59.24-1.13.56-1.62.94l-2.39-.96a.5.5 0 0 0-.6.22L2.71 8.84a.5.5 0 0 0 .12.64l2.03 1.58a7.14 7.14 0 0 0-.06.94c0 .32.02.63.06.94l-2.03 1.58a.5.5 0 0 0-.12.64l1.92 3.32c.14.24.42.32.6.22l2.39-.96c.49.38 1.03.7 1.62.94l.36 2.54c.05.24.25.42.5.42h3.84c.25 0 .45-.18.5-.42l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.24.1.5 0 .6-.22l1.92-3.32a.5.5 0 0 0-.12-.64zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7" /></svg>
        </button>
      </div>

      {showSettings && (
        <div className="anim-slide-down" style={{ background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: '12px', padding: '14px 18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
            <input type="checkbox" checked={hintOnWrong} onChange={e => setHintOnWrong(e.target.checked)} />
            Yanlışta ipucu göster
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', cursor: 'pointer' }}>
            <input type="checkbox" checked={fullOnWrong} onChange={e => setFullOnWrong(e.target.checked)} />
            Yanlışta tam cevabı göster
          </label>
        </div>
      )}

      {/* Segment progress */}
      {!done && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', color: 'var(--muted-foreground)', marginBottom: '6px' }}>
            <span>Segment {curIndex + 1} / {segments.length}</span>
            <span>{correctCount} correct</span>
          </div>
          <div style={{ height: '4px', background: 'var(--muted)', borderRadius: '4px', overflow: 'hidden' }}>
            <div style={{ width: `${(curIndex / segments.length) * 100}%`, height: '100%', background: 'var(--primary)', transition: 'width 0.2s' }} />
          </div>
        </div>
      )}

      {/* Player */}
      <MiniPlayer ref={playerRef} audioUrl={activeAudioUrl} segment={playerSegment} showTranscript={showTranscript} onToggleTranscript={hintText ? () => setShowTranscript(t => !t) : undefined} />

      {showTranscript && hintText && (
        <div className="anim-slide-down" style={{ background: '#FFFBEB', border: '1px solid rgba(245,158,11,0.25)', borderRadius: '12px', padding: '16px 20px' }}>
          <p style={{ margin: '0 0 6px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#F59E0B', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Transcript (Hint)</p>
          <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.7 }}>{hintText}</p>
        </div>
      )}

      {done ? (
        /* ── Completion State ── */
        <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <div style={{
            background: '#ECFDF5', border: '1px solid rgba(16,185,129,0.3)',
            borderRadius: '14px', padding: '18px 22px',
            display: 'flex', alignItems: 'center', gap: '14px',
          }}>
            <div style={{
              width: '44px', height: '44px', borderRadius: '50%',
              background: 'var(--success)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
            }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="white"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" /></svg>
            </div>
            <div>
              <p style={{ margin: '0 0 2px', fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 700, color: '#065F46' }}>Tebrikler, dersi tamamladın! 🎉</p>
              <p style={{ margin: 0, fontSize: '13px', color: '#047857' }}>{correctCount}/{segments.length} doğru</p>
            </div>
          </div>

          <button onClick={handleReset} style={{
            padding: '12px', borderRadius: '10px',
            border: '1px solid var(--border)', background: 'transparent',
            color: 'var(--muted-foreground)', fontSize: '14px', fontWeight: 500,
            cursor: 'pointer', transition: 'all 0.15s',
          }}>Restart</button>

        </div>
      ) : (
        <>
          <DictNamesBar names={sentenceNames} />

          {/* Input area */}
          <div style={{ position: 'relative' }}>
            <textarea
              ref={textareaRef}
              value={typed}
              onChange={e => { setTyped(e.target.value); setChecked(false); setReadyForNext(false) }}
              placeholder="Type the sentence you hear from the audio…"
              rows={4}
              readOnly={checked && allCorrect}
              style={{
                width: '100%', resize: 'vertical',
                padding: '16px 18px',
                fontFamily: 'var(--font-body)', fontSize: '16px', lineHeight: 1.7,
                color: 'var(--foreground)',
                background: 'var(--card)',
                border: `1.5px solid ${checked ? (allCorrect ? 'rgba(16,185,129,0.5)' : 'rgba(239,68,68,0.4)') : 'var(--border)'}`,
                borderRadius: '14px', outline: 'none',
                boxShadow: '0 1px 4px rgba(15,23,42,0.06)',
                transition: 'border-color 0.2s',
              }}
              onFocus={e => { if (!checked) e.target.style.borderColor = 'rgba(79,70,229,0.5)' }}
              onBlur={e => { if (!checked) e.target.style.borderColor = 'var(--border)' }}
            />
          </div>

          {/* Buttons row */}
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              onClick={() => { if (readyForNext) goNext(); else checkAnswer() }}
              disabled={!typed.trim()}
              style={{
                flex: 1, padding: '12px', borderRadius: '10px', border: 'none',
                background: typed.trim() ? 'var(--primary)' : 'var(--muted)',
                color: typed.trim() ? '#fff' : 'var(--muted-foreground)',
                fontSize: '14px', fontWeight: 600, cursor: typed.trim() ? 'pointer' : 'not-allowed',
                letterSpacing: '0.02em', transition: 'all 0.15s',
              }}
            >{readyForNext ? 'Next →' : 'Check Answer'}</button>
            <button onClick={replay} style={{
              padding: '12px 16px', borderRadius: '10px',
              border: '1px solid var(--border)', background: 'transparent',
              color: 'var(--muted-foreground)', fontSize: '14px', fontWeight: 500,
              cursor: 'pointer', transition: 'all 0.15s',
            }}>Replay ↻</button>
            <button onClick={handleReset} style={{
              padding: '12px 16px', borderRadius: '10px',
              border: '1px solid var(--border)', background: 'transparent',
              color: 'var(--muted-foreground)', fontSize: '14px', fontWeight: 500,
              cursor: 'pointer', transition: 'all 0.15s',
            }}>Reset</button>
          </div>

          {/* Segment nav row */}
          <div style={{ display: 'flex', gap: '10px' }}>
            <button onClick={goPrev} disabled={curIndex === 0} style={{
              flex: 1, padding: '10px', borderRadius: '10px',
              border: '1px solid var(--border)', background: 'transparent',
              color: curIndex === 0 ? 'var(--muted)' : 'var(--muted-foreground)', fontSize: '13px', fontWeight: 500,
              cursor: curIndex === 0 ? 'not-allowed' : 'pointer', transition: 'all 0.15s',
            }}>← Previous</button>
            <button onClick={goNext} style={{
              flex: 1, padding: '10px', borderRadius: '10px',
              border: '1px solid var(--border)', background: 'transparent',
              color: 'var(--muted-foreground)', fontSize: '13px', fontWeight: 500,
              cursor: 'pointer', transition: 'all 0.15s',
            }}>Next →</button>
          </div>
          <p style={{ margin: 0, fontSize: '11px', color: 'var(--muted-foreground)' }}>
            <kbd>Enter</kbd> check · correct then <kbd>Enter</kbd> again for next &nbsp; <kbd>Ctrl+R</kbd> replay &nbsp; <kbd>←</kbd>/<kbd>→</kbd> segments
          </p>

          {/* Geçilen cümleler — sadece o ana kadar gelinen (mevcut dahil) cümleler
              listelenir; henüz duyulmamış cümleler dictation'ın mantığını bozacağı
              için hiç gösterilmez. */}
          {curIndex > 0 && (
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: '14px' }}>
              <button
                onMouseDown={e => e.preventDefault()}
                onClick={() => setPastListOpen(o => !o)}
                style={{
                  background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                  fontSize: '13px', fontWeight: 600, color: MODULE_META.dictation.color,
                  display: 'flex', alignItems: 'center', gap: '6px',
                }}
              >
                Geçilen cümleler {pastListOpen ? '▴' : '▾'}
              </button>
              {pastListOpen && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '300px', overflowY: 'auto', marginTop: '10px' }}>
                  {segments.slice(0, curIndex + 1).map((s, i) => (
                    <button
                      key={i}
                      onClick={() => goToPast(i)}
                      style={{
                        display: 'flex', gap: '10px', textAlign: 'left', width: '100%',
                        padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
                        border: `1px solid ${i === curIndex ? MODULE_META.dictation.color : 'var(--border)'}`,
                        background: i === curIndex ? `${MODULE_META.dictation.color}12` : 'var(--card)',
                      }}
                    >
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: i === curIndex ? MODULE_META.dictation.color : 'var(--muted-foreground)', minWidth: '20px', paddingTop: '1px' }}>{i + 1}</span>
                      <span style={{ fontSize: '13px', lineHeight: 1.5, color: i === curIndex ? 'var(--foreground)' : 'var(--muted-foreground)', fontWeight: i === curIndex ? 600 : 400 }}>{s.text}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ── Error State ── */}
          {checked && !allCorrect && (
            <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
              {/* Word-by-word review */}
              <div style={{ background: '#FFF5F5', border: '1px solid rgba(239,68,68,0.2)', borderRadius: '14px', padding: '18px 20px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
                  <span style={{ fontSize: '18px' }}>⚠️</span>
                  <p style={{ margin: 0, fontWeight: 600, fontSize: '14px', color: '#B91C1C' }}>Some words need correction</p>
                </div>
                <div style={{ marginBottom: check && (hintOnWrong || fullOnWrong || check.notes.length > 0) ? '14px' : 0 }}>
                  {check && <DictChips ops={check.ops} />}
                </div>
                {check && check.notes.length > 0 && <div style={{ marginBottom: hintOnWrong || fullOnWrong ? '14px' : 0 }}><DictNotes notes={check.notes} /></div>}
                {/* Masked/full hint */}
                {fullOnWrong && currentSegment && (
                  <div style={{ background: '#fff', border: '1px dashed rgba(239,68,68,0.3)', borderRadius: '10px', padding: '12px 16px' }}>
                    <p style={{ margin: '0 0 4px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#EF4444', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Correct sentence</p>
                    <p style={{ margin: 0, fontSize: '15px', lineHeight: 1.6, color: '#374151' }}>{currentSegment.text}</p>
                  </div>
                )}
                {!fullOnWrong && hintOnWrong && check && (check.hintParts.length > 0 || check.extras.length > 0) && (
                  <div style={{ background: '#fff', border: '1px dashed rgba(239,68,68,0.3)', borderRadius: '10px', padding: '12px 16px' }}>
                    <p style={{ margin: '0 0 4px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#EF4444', textTransform: 'uppercase', letterSpacing: '0.1em' }}>Hint</p>
                    <DictHintLine parts={check.hintParts} extras={check.extras} />
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ── Success State ── */}
          {checked && allCorrect && (
            <div className="anim-slide-down" style={{
              background: '#ECFDF5', border: '1px solid rgba(16,185,129,0.3)',
              borderRadius: '14px', padding: '18px 22px',
              display: 'flex', alignItems: 'center', gap: '14px',
            }}>
              <div style={{
                width: '44px', height: '44px', borderRadius: '50%',
                background: 'var(--success)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
              }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="white"><path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z" /></svg>
              </div>
              <div>
                <p style={{ margin: '0 0 2px', fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 700, color: '#065F46' }}>Doğru! 🎉</p>
                <p style={{ margin: 0, fontSize: '13px', color: '#047857' }}>Press Enter or Next to continue.</p>
              </div>
            </div>
          )}
          {checked && allCorrect && check && check.notes.length > 0 && <DictNotes notes={check.notes} />}

        </>
      )}
    </div>
  )
}

// İngilizce kısaltmaları açık haline çevirir, sadece cevap KONTROLÜ için
// (ekranda gösterilen metni değiştirmez). Böylece "hadn't" ile "had not",
// "don't" ile "do not" vb. öğrencinin cevabı doğru olduğu halde sırf
// kısaltma yazmadığı/yazdığı için yanlış sayılmaz. "'d" (had/would) ve "'s"
// (is/has) belirsiz olduğu için kasıtlı olarak bu listeye alınmadı.
function expandContractions(s: string): string {
  let out = s.replace(/[’‘]/g, "'")
  out = out.replace(/\bwon't\b/g, 'will not')
  out = out.replace(/\bcan't\b/g, 'can not')
  out = out.replace(/\bcannot\b/g, 'can not')
  out = out.replace(/\bshan't\b/g, 'shall not')
  out = out.replace(/n't\b/g, ' not')
  out = out.replace(/'re\b/g, ' are')
  out = out.replace(/'ve\b/g, ' have')
  out = out.replace(/'ll\b/g, ' will')
  out = out.replace(/'m\b/g, ' am')
  return out
}

function normalizeAnswer(s: string) {
  return expandContractions(s.toLowerCase())
    .replace(/[.,!?;:"'`()\-_/\\]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// Bir beklenen-cevap metninde "//" varsa, bunu birden fazla geçerli cevaba
// ayırır (ör. "Yes she would have.//No she wouldn't have."). Öğrencinin
// yazdığı bu alternatiflerden HERHANGİ biriyle eşleşirse doğru sayılır.
// Sitede her cevap kontrolü bu fonksiyonu kullanır (Drill Sheet aşamaları ve
// 100Q Dictation All dahil).
function splitAcceptedAnswers(expected: string): string[] {
  if (!expected.includes('//')) return [expected]
  const parts = expected.split('//').map(s => s.trim()).filter(Boolean)
  return parts.length > 0 ? parts : [expected]
}

// "Beklenen cevap" / "Doğru cevap" kutularında öğrenciye gösterirken "//"
// ayracını okunaklı bir " / " haline getirir — kontrol mantığını etkilemez,
// sadece ekrandaki görünümü düzeltir.
function formatExpectedForDisplay(expected: string): string {
  return splitAcceptedAnswers(expected).join(' / ')
}

// Shadowing All / Dictation All gibi "tüm sorular" ekranlarındaki konumu
// (kaçıncı soruda olunduğunu) adres satırına yazıp okumak için. Bu iki ekran
// kendi konumunu kendisi yönetir, App bileşenindeki ana adres senkronuna
// karışmaz — sadece 'ai' (all-index) parametresini ekler/günceller.
function readAllIndexFromUrl(): number {
  try {
    const v = new URLSearchParams(window.location.search).get('ai')
    const n = v ? parseInt(v, 10) : NaN
    return Number.isFinite(n) && n >= 0 ? n : 0
  } catch { return 0 }
}
function writeAllIndexToUrl(index: number) {
  try {
    const params = new URLSearchParams(window.location.search)
    params.set('ai', String(index))
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`)
  } catch {}
}

// Soru kartları diktesi (Dictation All) için ipucu: ünite diktesindeki gibi
// doğru yazılan kısım + bir ipucu kelimesi + kalanı gizli. Karşılaştırma,
// cevap kontrolüyle aynı kurala göre yapılır (normalizeAnswer: büyük-küçük
// harf, noktalama ve kısaltmalar – "I'm" = "I am" – fark etmez); ekranda
// ise cevabın kendi yazımı görünür. Birden çok kabul edilen cevap varsa
// öğrencinin yazdığına en uzun baştan uyan seçilir.
function answerHint(expected: string, typedText: string): { allOk: boolean; parts: HintPart[]; extra: boolean; target: string } {
  const typedTok = normalizeAnswer(typedText).split(' ').filter(Boolean)
  let best: { allOk: boolean; parts: HintPart[]; extra: boolean; target: string } | null = null
  let bestK = -1
  for (const alt of splitAcceptedAnswers(expected)) {
    const words = alt.trim().split(/\s+/).filter(Boolean)
    const tok: { t: string; w: number }[] = []
    words.forEach((w, wi) => { for (const t of normalizeAnswer(w).split(' ').filter(Boolean)) tok.push({ t, w: wi }) })
    let k = 0
    while (k < tok.length && k < typedTok.length && tok[k].t === typedTok[k]) k++
    const allOk = k === tok.length && typedTok.length === tok.length
    // k simgesinin hepsini kapsayan kelimeler "doğru"
    let okWords = 0
    for (let wi = 0; wi < words.length; wi++) {
      const last = tok.reduce((m, x, i) => (x.w === wi ? i : m), -1)
      if (last >= 0 && last < k) okWords = wi + 1; else if (last >= 0) break; else okWords = wi + 1
    }
    const parts: HintPart[] = []
    for (let i = 0; i < okWords; i++) parts.push({ word: words[i], kind: 'ok' })
    if (okWords < words.length) parts.push({ word: words[okWords], kind: 'hint' })
    for (let i = okWords + 1; i < words.length; i++) parts.push({ word: '*'.repeat(words[i].length), kind: 'mask' })
    const res = { allOk, parts, extra: !allOk && okWords >= words.length, target: alt }
    if (allOk) return res
    if (k > bestK) { bestK = k; best = res }
  }
  return best ?? { allOk: false, parts: [], extra: false, target: expected }
}

function DictationAllView({ unit, onBack }: { unit: Unit; onBack: () => void }) {
  const items = useMemo(
    () => (unit.questionChain ?? []).filter(q => q.questionAudioUrl && q.answerEn),
    [unit.questionChain]
  )
  const [index, setIndex] = useState<number>(readAllIndexFromUrl)
  const [typed, setTyped] = useState('')
  // checked: son "Kontrol Et"in sonucu ekranda (öğrenci yazmaya başlayınca kalkar, ünite diktesindeki gibi)
  const [checked, setChecked] = useState(false)
  const [solved, setSolved] = useState(false)       // bu soru doğru tamamlandı
  const [tried, setTried] = useState(false)         // bu soruda ilk deneme yapıldı
  const [wrongFirst, setWrongFirst] = useState(false) // ilk denemede yanlıştı
  const [revealed, setRevealed] = useState(false)   // "Cevabı göster"e basıldı
  const [score, setScore] = useState(0)             // yalnızca ilk denemede doğrular
  const [finished, setFinished] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  // Kaçıncı soruda olunduğunu adres satırına yaz — sayfa yenilenince kaldığın
  // yerde kalman için.
  useEffect(() => { writeAllIndexToUrl(index) }, [index])

  function resetQuestion() {
    setTyped('')
    setChecked(false)
    setSolved(false)
    setTried(false)
    setWrongFirst(false)
    setRevealed(false)
  }

  // Ünite gerçekten değiştiğinde (aynı ekran açık kalıp arkadan ünite
  // değişse bile) konumu sıfırla — geri/ileri ile başka ünitenin
  // Dictation All'ına geçildiğinde önceki ünitenin konumunda kalmasın.
  const unitKey = unit.unitId ?? `${unit.title}::${unit.id}`
  useEffect(() => {
    setIndex(0)
    resetQuestion()
    setScore(0)
    setFinished(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitKey])

  // Adresten gelen konum, veriler henüz (Sheet'ten) tam yüklenmeden önceki
  // geçici/kısa listeden uzun olabilir — bu durumda listenin son sorusuna
  // sabitliyoruz ki sayfa çökmesin. Gerçek veri yüklenince (items uzayınca)
  // kayıtlı konum tekrar geçerli olur.
  const safeIndex = items.length > 0 ? Math.min(index, items.length - 1) : 0
  const current = items[safeIndex]
  const hint = checked && !solved && current ? answerHint(current.answerEn || '', typed) : null

  function check() {
    if (!current || solved || !typed.trim()) return
    const res = answerHint(current.answerEn || '', typed)
    const ok = res.allOk
    setChecked(true)
    if (!tried) {
      setTried(true)
      if (ok) setScore(s => s + 1)
      else setWrongFirst(true)
      activityStat('dictationAll', st => { bump(st, 'written'); if (ok) bump(st, 'first') })
      if (!ok) activityMiss('dictationAll', res.target, typed)
    } else if (ok && wrongFirst) {
      activityStat('dictationAll', st => bump(st, 'hinted'))
    }
    if (ok) setSolved(true)
    else setTimeout(() => inputRef.current?.focus(), 0)
  }

  function next() {
    if (index + 1 >= items.length) {
      setFinished(true)
      return
    }
    setIndex(i => i + 1)
    resetQuestion()
    setTimeout(() => inputRef.current?.focus(), 0)
  }

  function restart() {
    setIndex(0)
    resetQuestion()
    setScore(0)
    setFinished(false)
    setTimeout(() => inputRef.current?.focus(), 0)
  }

  const showWrong = checked && !solved
  const canCheck = !solved && !!typed.trim()
  const isLast = index + 1 >= items.length
  const ghostBtn: React.CSSProperties = {
    flex: 1, padding: '10px', borderRadius: '10px',
    border: '1px solid var(--border)', background: 'transparent',
    color: 'var(--muted-foreground)', fontSize: '13px', fontWeight: 500,
    cursor: 'pointer', transition: 'all 0.15s',
  }

  return (
    <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '560px' }}>
      <BackBtn onClick={onBack} label={unit.title} />

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: MODULE_META.dictation.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>✍️</div>
        <div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '26px', fontWeight: 700, margin: 0 }}>Dictation All</h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)' }}>{unit.title} · soruyu dinle, cevabı yaz</p>
        </div>
      </div>

      {items.length === 0 ? (
        <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '14px', padding: '24px', textAlign: 'center' }}>
          <p style={{ margin: 0, fontSize: '14px', color: 'var(--muted-foreground)' }}>Henüz içerik eklenmemiş, sorular Sheet'e girildikçe burada görünecek.</p>
        </div>
      ) : finished ? (
        <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '16px', padding: '32px 24px', textAlign: 'center', display: 'flex', flexDirection: 'column', gap: '16px', alignItems: 'center' }}>
          <p style={{ margin: 0, fontSize: '15px', color: 'var(--muted-foreground)' }}>Tamamlandı</p>
          <p style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: '40px', fontWeight: 800, color: score === items.length ? 'var(--success)' : 'var(--foreground)' }}>
            {score} / {items.length}
          </p>
          <p style={{ margin: '-8px 0 0', fontSize: '13px', color: 'var(--muted-foreground)' }}>ilk denemede doğru</p>
          <button onClick={restart} style={{
            padding: '10px 24px', borderRadius: '10px', border: 'none',
            background: MODULE_META.dictation.color, color: '#fff', fontSize: '14px', fontWeight: 600, cursor: 'pointer',
          }}>Tekrar başla</button>
        </div>
      ) : (
        <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted-foreground)', fontFamily: 'var(--font-mono)' }}>Soru {safeIndex + 1} / {items.length}</p>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted-foreground)' }}>Skor: {score}</p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '14px', justifyContent: 'center', padding: '12px 0' }}>
            {current.questionAudioUrl && <AudioIconButton src={current.questionAudioUrl} bg={MODULE_META.dictation.color} />}
            <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)' }}>Soruyu dinle</p>
          </div>

          <input
            ref={inputRef}
            type="text"
            value={typed}
            onChange={e => { setTyped(e.target.value); setChecked(false) }}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); solved ? next() : check() } }}
            readOnly={solved}
            placeholder="Cevabı buraya yaz…"
            style={{
              width: '100%', boxSizing: 'border-box', padding: '14px 16px', borderRadius: '12px',
              border: `1.5px solid ${solved ? 'rgba(16,185,129,0.5)' : showWrong ? 'rgba(239,68,68,0.5)' : 'var(--border)'}`,
              background: solved ? '#ECFDF5' : showWrong ? '#FEF2F2' : '#fff',
              fontSize: '15px', color: 'var(--foreground)', outline: 'none',
            }}
          />

          {solved && (
            <div style={{ padding: '14px 16px', borderRadius: '12px', background: '#ECFDF5', border: '1px solid rgba(16,185,129,0.3)' }}>
              <p style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: '#059669' }}>{wrongFirst ? 'Doğru! ✓ Düzelttin.' : 'Doğru! ✓'}</p>
            </div>
          )}

          {showWrong && hint && (
            <div className="anim-slide-down" style={{ padding: '14px 16px', borderRadius: '12px', background: '#FEF2F2', border: '1px solid rgba(239,68,68,0.3)', display: 'flex', flexDirection: 'column', gap: '10px' }}>
              <p style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: '#DC2626' }}>Tam değil. Düzelt ve yeniden kontrol et.</p>
              {hint.parts.length > 0 && (
                <div style={{ background: '#fff', border: '1px dashed rgba(239,68,68,0.3)', borderRadius: '10px', padding: '12px 16px' }}>
                  <p style={{ margin: '0 0 4px', fontFamily: 'var(--font-mono)', fontSize: '10px', color: '#EF4444', textTransform: 'uppercase', letterSpacing: '0.1em' }}>İpucu</p>
                  <p style={{ margin: 0, fontSize: '15px', lineHeight: 1.6, fontFamily: 'var(--font-mono)', overflowWrap: 'anywhere' }}>
                    {hint.parts.map((p, i) => {
                      if (p.kind === 'ok') return <span key={i} style={{ color: '#374151' }}>{p.word} </span>
                      if (p.kind === 'hint') return <span key={i} style={{ color: '#15803D', fontWeight: 700 }}>{p.word} </span>
                      return <span key={i} style={{ color: 'var(--muted-foreground)' }}>{p.word} </span>
                    })}
                  </p>
                  {hint.extra && <p style={{ margin: '6px 0 0', fontSize: '13px', color: '#B91C1C' }}>Cümlenin sonunda fazladan kelime var.</p>}
                </div>
              )}
            </div>
          )}

          {revealed && !solved && (
            <div style={{ padding: '14px 16px', borderRadius: '12px', background: '#FFFBEB', border: '1px solid rgba(245,158,11,0.3)' }}>
              <p style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: '#B45309' }}>Doğru cevap:</p>
              <p style={{ margin: '4px 0 0', fontSize: '14px', color: '#78350F' }}>{formatExpectedForDisplay(current.answerEn || '')}</p>
              <p style={{ margin: '6px 0 0', fontSize: '12px', color: '#92400E' }}>Şimdi kendin yaz ve kontrol et.</p>
            </div>
          )}

          <button
            onClick={solved ? next : check}
            disabled={!solved && !canCheck}
            style={{
              padding: '12px', borderRadius: '10px', border: 'none',
              background: (!solved && !canCheck) ? 'var(--muted)' : MODULE_META.dictation.color,
              color: (!solved && !canCheck) ? 'var(--muted-foreground)' : '#fff',
              fontSize: '14px', fontWeight: 600,
              cursor: (!solved && !canCheck) ? 'not-allowed' : 'pointer',
            }}
          >
            {solved ? (isLast ? 'Bitir' : 'Sonraki') : 'Kontrol Et'}
          </button>

          {!solved && (
            <div style={{ display: 'flex', gap: '10px' }}>
              {wrongFirst && !revealed && (
                <button onClick={() => { setRevealed(true); setTimeout(() => inputRef.current?.focus(), 0) }} style={ghostBtn}>Cevabı göster</button>
              )}
              <button onClick={next} style={ghostBtn}>{isLast ? 'Bitir' : 'Sonraki →'}</button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

function ShadowingAllView({ unit, onBack }: { unit: Unit; onBack: () => void }) {
  const items = useMemo(
    () => (unit.questionChain ?? []).filter(q => q.questionAudioUrl && q.answerEn),
    [unit.questionChain]
  )
  const [index, setIndex] = useState<number>(readAllIndexFromUrl)
  const [revealed, setRevealed] = useState(false)
  const [listOpen, setListOpen] = useState(false)

  // Kaçıncı soruda olunduğunu adres satırına yaz — sayfa yenilenince kaldığın
  // yerde kalman için.
  useEffect(() => { writeAllIndexToUrl(index) }, [index])

  // Ünite gerçekten değiştiğinde (aynı ekran açık kalıp arkadan ünite
  // değişse bile) konumu sıfırla — geri/ileri ile başka ünitenin
  // Shadowing All'ına geçildiğinde önceki ünitenin konumunda kalmasın.
  const unitKey = unit.unitId ?? `${unit.title}::${unit.id}`
  useEffect(() => {
    setIndex(0)
    setRevealed(false)
    setListOpen(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unitKey])

  const safeIndex = items.length > 0 ? Math.min(index, items.length - 1) : 0
  const current = items[safeIndex]
  const isLast = safeIndex + 1 >= items.length

  function jumpTo(i: number) {
    setIndex(i)
    setRevealed(false)
  }

  function next() {
    if (isLast) return
    setIndex(i => i + 1)
    setRevealed(false)
  }

  function prev() {
    if (index === 0) return
    setIndex(i => i - 1)
    setRevealed(false)
  }

  function restart() {
    setIndex(0)
    setRevealed(false)
  }

  return (
    <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '24px', maxWidth: '560px' }}>
      <BackBtn onClick={onBack} label={unit.title} />

      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
        <div style={{ width: '44px', height: '44px', borderRadius: '12px', background: MODULE_META.shadowing.bg, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '20px' }}>🎙️</div>
        <div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '26px', fontWeight: 700, margin: 0 }}>Shadowing All</h2>
          <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)' }}>{unit.title} · soruyu dinle, yüksek sesle tekrar et</p>
        </div>
      </div>

      {items.length === 0 ? (
        <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '14px', padding: '24px', textAlign: 'center' }}>
          <p style={{ margin: 0, fontSize: '14px', color: 'var(--muted-foreground)' }}>Henüz içerik eklenmemiş, sorular Sheet'e girildikçe burada görünecek.</p>
        </div>
      ) : (
        <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '16px', padding: '24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted-foreground)', fontFamily: 'var(--font-mono)' }}>Soru {safeIndex + 1} / {items.length}</p>
          </div>

          {/* Soruyu dinle */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
              {current.questionAudioUrl && <AudioIconButton src={current.questionAudioUrl} bg={MODULE_META.shadowing.color} />}
              <p style={{ margin: 0, fontSize: '13px', color: 'var(--muted-foreground)' }}>Soruyu dinle, yüksek sesle tekrar et</p>
            </div>
            <p style={{ margin: 0, fontSize: '15px', fontWeight: 600, color: 'var(--foreground)', lineHeight: 1.5 }}>{current.question}</p>
          </div>

          {/* Cevabı gör */}
          {!revealed ? (
            <button
              onClick={() => setRevealed(true)}
              style={{
                padding: '12px', borderRadius: '10px', border: `1.5px solid ${MODULE_META.shadowing.color}55`,
                background: `${MODULE_META.shadowing.color}0d`,
                color: MODULE_META.shadowing.color, fontSize: '14px', fontWeight: 600, cursor: 'pointer',
              }}
            >
              👁 Cevabı Gör
            </button>
          ) : (
            <div style={{
              padding: '14px 16px', borderRadius: '12px',
              background: '#ECFDF5', border: '1px solid rgba(16,185,129,0.3)',
              display: 'flex', flexDirection: 'column', gap: '6px',
            }}>
              <p style={{ margin: 0, fontSize: '14px', fontWeight: 600, color: '#059669' }}>Cevap</p>
              <p style={{ margin: 0, fontSize: '15px', color: 'var(--foreground)' }}>{current.answerEn}</p>
              {current.answerAudioUrl && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px' }}>
                  <AudioIconButton src={current.answerAudioUrl} bg={MODULE_META.shadowing.color} />
                  <p style={{ margin: 0, fontSize: '12px', color: 'var(--muted-foreground)' }}>Cevabı da dinle</p>
                </div>
              )}
            </div>
          )}

          {/* Önceki / Sonraki / Tekrar başla */}
          <div style={{ display: 'flex', gap: '10px' }}>
            <button
              onClick={prev}
              disabled={index === 0}
              style={{
                flex: 1, padding: '12px', borderRadius: '10px',
                border: `1.5px solid ${MODULE_META.shadowing.color}55`,
                background: 'transparent',
                color: index === 0 ? 'var(--muted-foreground)' : MODULE_META.shadowing.color,
                borderColor: index === 0 ? 'var(--border)' : `${MODULE_META.shadowing.color}55`,
                fontSize: '14px', fontWeight: 600,
                cursor: index === 0 ? 'not-allowed' : 'pointer',
              }}
            >
              ← Önceki
            </button>
            {isLast ? (
              <button
                onClick={restart}
                style={{
                  flex: 1, padding: '12px', borderRadius: '10px', border: 'none',
                  background: MODULE_META.shadowing.color, color: '#fff',
                  fontSize: '14px', fontWeight: 600, cursor: 'pointer',
                }}
              >
                Tekrar başla
              </button>
            ) : (
              <button
                onClick={next}
                style={{
                  flex: 1, padding: '12px', borderRadius: '10px', border: 'none',
                  background: MODULE_META.shadowing.color, color: '#fff',
                  fontSize: '14px', fontWeight: 600, cursor: 'pointer',
                }}
              >
                Sonraki →
              </button>
            )}
          </div>

          {/* Soru listesi — istediğin soruya direkt atla */}
          <div style={{ borderTop: '1px solid var(--border)', paddingTop: '14px' }}>
            <button
              onClick={() => setListOpen(o => !o)}
              style={{
                background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                fontSize: '13px', fontWeight: 600, color: MODULE_META.shadowing.color,
                display: 'flex', alignItems: 'center', gap: '6px',
              }}
            >
              Soru listesi {listOpen ? '▴' : '▾'}
            </button>
            {listOpen && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', maxHeight: '300px', overflowY: 'auto', marginTop: '10px' }}>
                {items.map((q, i) => (
                  <button
                    key={i}
                    onClick={() => jumpTo(i)}
                    style={{
                      display: 'flex', gap: '10px', textAlign: 'left', width: '100%',
                      padding: '10px 12px', borderRadius: '10px', cursor: 'pointer',
                      border: `1px solid ${i === index ? MODULE_META.shadowing.color : 'var(--border)'}`,
                      background: i === index ? `${MODULE_META.shadowing.color}12` : 'var(--card)',
                    }}
                  >
                    <span style={{ fontFamily: 'var(--font-mono)', fontSize: '11px', color: i === index ? MODULE_META.shadowing.color : 'var(--muted-foreground)', minWidth: '20px', paddingTop: '1px' }}>{i + 1}</span>
                    <span style={{ fontSize: '13px', lineHeight: 1.5, color: i === index ? 'var(--foreground)' : 'var(--muted-foreground)', fontWeight: i === index ? 600 : 400 }}>{q.question}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

// Video ekranın üstünde sabit kalır; sayfa kaysa bile görünür. Arkasındaki düz renk,
// altından kayan içeriğin videonun üstünde görünmesini engeller.
const shadowingVideoStyle: React.CSSProperties = {
  width: '100%', borderRadius: '16px', background: '#000', display: 'block',
  position: 'sticky', top: 0, zIndex: 20, maxHeight: '40vh', objectFit: 'contain',
  boxShadow: '0 0 0 8px var(--background)',
}

// Ünitelerin shadowing ekranı — Private'daki koyu ekranın düzeni, açık renklerle.
// Ses/video ve cümleler yalnızca Units tablosundan gelir (dosya seçme yok; Private alanın
// kendi ekranı PrivateShadowing.tsx'tedir). Stiller yalnızca .ncsu-root içinde geçerlidir.
const SHADOW_UNIT_STYLES = `
.ncsu-root {
  --ncsu-bg: #F1F5F9;
  --ncsu-card: #FFFFFF;
  --ncsu-accent: #6366F1;
  --ncsu-accent-dark: #4F46E5;
  --ncsu-accent-soft: #EEF2FF;
  --ncsu-text: #0F172A;
  --ncsu-dim: #64748B;
  --ncsu-border: #E2E8F0;
  background: var(--ncsu-bg);
  color: var(--ncsu-text);
  border-radius: 20px;
  padding: 24px 16px 28px;
  display: flex; flex-direction: column; align-items: center;
}
.ncsu-root * { box-sizing: border-box; }
.ncsu-root .ncsu-head { text-align: center; margin-bottom: 18px; }
.ncsu-root .ncsu-title { font-family: var(--font-display); font-size: 22px; font-weight: 700; margin: 0; display: flex; align-items: center; justify-content: center; gap: 8px; }
.ncsu-root .ncsu-sub { font-size: 13px; color: var(--ncsu-dim); margin: 4px 0 0; }
.ncsu-root .ncsu-reading { font-size: 12px; color: var(--ncsu-accent-dark); font-weight: 500; margin: 2px 0 0; }
.ncsu-root .ncsu-player { width: 100%; max-width: 480px; display: flex; flex-direction: column; gap: 16px; }
.ncsu-root .ncsu-progress { text-align: center; color: var(--ncsu-dim); font-size: 14px; }
.ncsu-root .ncsu-sentence {
  background: var(--ncsu-card); border: 1px solid var(--ncsu-border); border-radius: 16px;
  padding: 32px 24px; min-height: 140px;
  display: flex; align-items: center; justify-content: center; text-align: center;
  font-size: 22px; line-height: 1.5; font-weight: 600; color: var(--ncsu-text);
  box-shadow: 0 6px 24px rgba(15, 23, 42, 0.07);
  transition: border-color 0.2s, box-shadow 0.2s;
}
.ncsu-root .ncsu-sentence.playing { border-color: rgba(99, 102, 241, 0.45); box-shadow: 0 6px 28px rgba(99, 102, 241, 0.16); }
.ncsu-root .ncsu-btn { cursor: pointer; font-family: inherit; -webkit-tap-highlight-color: transparent; }
.ncsu-root .ncsu-btn:active:not(:disabled) { transform: scale(0.97); }
.ncsu-root .ncsu-btn:focus-visible { outline: 2px solid var(--ncsu-accent); outline-offset: 2px; }
.ncsu-root .ncsu-rowctl { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; justify-content: center; }
.ncsu-root .ncsu-loop {
  padding: 8px 14px; border-radius: 9px; border: 1px solid var(--ncsu-border);
  background: var(--ncsu-card); color: var(--ncsu-text); font-size: 13px; font-weight: 600;
  display: flex; align-items: center; gap: 6px;
}
.ncsu-root .ncsu-loop.on { background: var(--ncsu-accent-soft); color: var(--ncsu-accent-dark); border-color: rgba(99, 102, 241, 0.5); }
.ncsu-root .ncsu-speedgroup { display: flex; border: 1px solid var(--ncsu-border); border-radius: 9px; overflow: hidden; }
.ncsu-root .ncsu-speed { padding: 8px 12px; border: none; font-size: 12px; font-weight: 700; background: var(--ncsu-card); color: var(--ncsu-dim); }
.ncsu-root .ncsu-speed.on { background: var(--ncsu-accent); color: #fff; }
.ncsu-root .ncsu-play {
  width: 72px; height: 72px; border-radius: 50%; border: none; background: var(--ncsu-accent);
  color: #fff; display: flex; align-items: center; justify-content: center; align-self: center;
  box-shadow: 0 6px 22px rgba(99, 102, 241, 0.35); transition: background 0.15s;
}
.ncsu-root .ncsu-play:hover { background: var(--ncsu-accent-dark); }
.ncsu-root .ncsu-controls { display: flex; gap: 12px; }
.ncsu-root .ncsu-controls button {
  flex: 1; padding: 16px 0; border-radius: 12px; border: none; font-size: 15px; font-weight: 700;
  background: #E2E8F0; color: var(--ncsu-text); transition: background 0.15s;
}
.ncsu-root .ncsu-controls button:hover:not(:disabled) { background: #CBD5E1; }
.ncsu-root .ncsu-controls button:disabled { opacity: 0.4; cursor: default; }
.ncsu-root .ncsu-listcard { background: var(--ncsu-card); border: 1px solid var(--ncsu-border); border-radius: 16px; padding: 12px 16px; }
.ncsu-root .ncsu-list-toggle {
  background: none; border: none; color: var(--ncsu-dim); font-size: 13px; font-weight: 600;
  padding: 6px 0; text-align: left; width: 100%;
}
.ncsu-root .ncsu-list { display: flex; flex-direction: column; gap: 8px; max-height: 300px; overflow-y: auto; margin-top: 4px; position: relative; }
.ncsu-root .ncsu-item {
  text-align: left; padding: 12px 16px; border-radius: 12px; border: 1.5px solid var(--ncsu-border);
  background: var(--ncsu-bg); display: flex; gap: 10px; align-items: flex-start; width: 100%; flex-shrink: 0;
}
.ncsu-root .ncsu-item.current { border-color: rgba(99, 102, 241, 0.55); background: var(--ncsu-accent-soft); }
.ncsu-root .ncsu-num { font-family: var(--font-mono); font-size: 10px; color: var(--ncsu-dim); min-width: 16px; padding-top: 3px; }
.ncsu-root .ncsu-item.current .ncsu-num { color: var(--ncsu-accent-dark); }
.ncsu-root .ncsu-txt { font-size: 14px; line-height: 1.5; color: var(--ncsu-text); }
.ncsu-root .ncsu-item.current .ncsu-txt { color: #3730A3; font-weight: 600; }
.ncsu-root .ncsu-hint {
  font-size: 11px; color: var(--ncsu-dim); text-align: center; line-height: 1.6;
  border-top: 1px solid var(--ncsu-border); padding-top: 10px; margin-top: 4px;
}
@media (prefers-reduced-motion: reduce) {
  .ncsu-root .ncsu-btn:active:not(:disabled) { transform: none; }
}
`

function ShadowingView({ unit, onBack }: { unit: Unit; onBack: () => void }) {
  const [listOpen, setListOpen] = useState(false)  // Cümle listesi: varsayılan kapalı, istenince açılır
  // Ses dosyası yerine video dosyası verilmişse (uzantıdan anlaşılır) aynı akışta
  // kesintisiz izlenebilsin diye <audio> yerine <video> render edilir.
  // Klip modu: Sheet'te shadowing_clips doluysa her cümle kendi ses dosyasından
  // çalar (süre bilgisi gerekmez). Boşsa altyazı (shadowing_srt_url) yolu çalışır.
  const clips = unit.shadowingClips ?? []
  const clipTexts = unit.shadowingClipTexts ?? []
  const clipMode = clips.length > 0
  const clipMismatch = clipMode && clips.length !== clipTexts.length
  const activeAudioUrl = unit.fromSheet ? unit.shadowingAudioUrl : (unit.shadowingAudioUrl ?? unit.audioUrl)
  const isVideoSrc = (u?: string) => !!u && /\.(mp4|mov|webm)$/i.test(u)
  // Klip modunda ilk klibin uzantısına bakılır (bir ünitede ses/video karışık olmaz, hepsi aynı kaynaktan gelir)
  const isVideo = clipMode ? isVideoSrc(clips[0]) : isVideoSrc(activeAudioUrl)

  const clipTextsKey = clipTexts.join('|')
  const segments = useMemo<DictationSegment[]>(() => {
    if (clipMode) return clipTextsKey.split('|').map(text => ({ start: 0, end: 0, text }))
    // Sheet'ten gelen ünite: yalnızca shadowing_srt_url (Dictation'dan ödünç alınmaz)
    if (unit.fromSheet) return unit.shadowingSegments ?? []
    const shadowingOrShared = (unit.shadowingSegments && unit.shadowingSegments.length > 0)
      ? unit.shadowingSegments
      : unit.dictationSegments
    return (shadowingOrShared && shadowingOrShared.length > 0)
      ? shadowingOrShared
      : [{ start: 0, end: 0, text: unit.dictationSentence }]
  }, [clipMode, clipTextsKey, unit.fromSheet, unit.shadowingSegments, unit.dictationSegments, unit.dictationSentence])

  const [current, setCurrent] = useState(0)
  const [isPlaying, setIsPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [loop, setLoop] = useState(false)
  const audioRef = useRef<HTMLMediaElement>(null)  // <audio> ya da <video> — ikisi de aynı oynatma API'sini paylaşır
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([])
  const listRef = useRef<HTMLDivElement>(null)  // Cümle listesi kutusu — kaydırma yalnızca bunun içinde olur
  const loopRef = useRef(loop)
  loopRef.current = loop
  const speedRef = useRef(speed)
  speedRef.current = speed
  // Her geçişte/durdurmada artar; önceki cümleden kalan izleyiciler ve zamanlayıcılar
  // eski olduklarını anlayıp hiçbir şey yapmaz.
  const playTokenRef = useRef(0)

  useEffect(() => {
    setCurrent(0)
    playTokenRef.current++
    setIsPlaying(false)
  }, [segments])

  useEffect(() => {
    // Sayfayı değil, yalnızca liste kutusunun içini kaydır: video yerinde kalır, sayfa oynamaz.
    if (!listOpen) return
    const box = listRef.current
    const el = itemRefs.current[current]
    if (!box || !el) return
    if (el.offsetTop < box.scrollTop) box.scrollTo({ top: Math.max(0, el.offsetTop - 8), behavior: 'smooth' })
    else if (el.offsetTop + el.offsetHeight > box.scrollTop + box.clientHeight) box.scrollTo({ top: el.offsetTop + el.offsetHeight - box.clientHeight + 8, behavior: 'smooth' })
  }, [current, listOpen])

  // Stop everything cleanly on unmount.
  useEffect(() => () => { playTokenRef.current++; audioRef.current?.pause() }, [])

  // Konuşma: öğrenci cümleyi mikrofona söyler, söylediği kelimeler yeşil olur.
  // Units tablosundaki "shadowing_konusma" sütunu boşsa açık, "kapalı"ysa kapalı.
  // Tarayıcı desteklemiyorsa mikrofon hiç görünmez. Her deneme Konuşma
  // cevaplarına yazılır (bütün kelimeler söylendiyse doğru, değilse yanlış).
  const [canSpeak] = useState(() => speechSupported())
  const speechOn = canSpeak && unit.shadowingSpeech !== false
  const shadowUnitKey = unit.unitId ?? unit.unitLabel ?? unit.title
  const shadowSpeech = useShadowSpeech(segments[current]?.text ?? '', (heard, r) => {
    const sentence = (segments[current]?.text ?? '').trim()
    activitySpeech({
      question_id: `${shadowUnitKey}|shadowing|${current + 1}`,
      question_text: `Shadowing: ${sentence}`,
      question_type: 'fixed',
      raw_text: heard,
      confirmed_text: heard,
      input_mode: 'voice',
      result: r.complete ? 'correct' : 'wrong',
    })
  })
  // Mikrofona basınca ses ve döngü durur (öğrenci kendi sesini kaydettirirken çalmasın)
  function stopForMic() {
    playTokenRef.current++
    audioRef.current?.pause()
    setIsPlaying(false)
    setLoop(false)
  }

  // Klip modunda bir cümleyi çalar: o cümlenin kendi dosyası baştan sona.
  // Öğrenci etkinliği: çalışılan cümle, tekrar dinleme ve kullanılan hız (ses kaydı yok)
  function trackShadowPlay(index: number) {
    activityStat('shadowing', st => {
      const seen: number[] = Array.isArray(st.s) ? st.s : (st.s = [])
      if (seen.includes(index)) bump(st, 'replays'); else if (seen.length < 500) seen.push(index)
      const sp = st.speeds && typeof st.speeds === 'object' ? st.speeds : (st.speeds = {})
      const k = String(speedRef.current)
      sp[k] = (Number(sp[k]) || 0) + 1
    })
  }

  function playClip(index: number) {
    const audio = audioRef.current
    const url = clips[index]
    if (!audio || !url) return
    trackShadowPlay(index)
    playTokenRef.current++
    const token = playTokenRef.current
    audio.pause()
    const fullUrl = new URL(url, window.location.href).href
    if (audio.src !== fullUrl) audio.src = url
    else audio.currentTime = 0
    audio.defaultPlaybackRate = speedRef.current
    audio.playbackRate = speedRef.current
    const onEnded = () => {
      audio.removeEventListener('ended', onEnded)
      if (token !== playTokenRef.current) return
      setIsPlaying(false)
      if (loopRef.current) {
        setTimeout(() => { if (token === playTokenRef.current) playClip(index) }, 400)
      }
    }
    audio.addEventListener('ended', onEnded)
    audio.play().catch(() => { if (token === playTokenRef.current) setIsPlaying(false) })
    setIsPlaying(true)
  }

  function playSegment(index: number) {
    // Ses çalmaya başlarken açık dinleme kapanır (tanıyıcı kaydı duymasın)
    if (shadowSpeech.rec.listening) shadowSpeech.rec.abort()
    if (clipMode) { playClip(index); return }
    const audio = audioRef.current
    const seg = segments[index]
    if (!audio || !activeAudioUrl || !seg) return
    trackShadowPlay(index)
    playTokenRef.current++
    const token = playTokenRef.current
    audio.pause()
    audio.playbackRate = speedRef.current

    const startWatch = () => {
      if (token !== playTokenRef.current) return
      // Ses her zaman cümlenin başından başlar; böylece altyazıdaki ilk konuşmadan önceki
      // müzik/efekt hiç çalınmaz. Cümle sonu her ekran karesinde yakalanır.
      audio.currentTime = seg.start
      if (seg.end > seg.start) {
        watchSegmentEnd(audio, seg.end, () => token === playTokenRef.current, () => {
          audio.pause()
          setIsPlaying(false)
          if (loopRef.current) {
            setTimeout(() => { if (token === playTokenRef.current) playSegment(index) }, 400)
          }
        })
      }
      audio.play().catch(() => { if (token === playTokenRef.current) setIsPlaying(false) })
    }

    // Süre bilgisi henüz gelmediyse konumlandırma bazı telefon tarayıcılarında sessizce
    // yok sayılıyor; bu yüzden bekleniyor.
    if (audio.readyState >= 1) startWatch()
    else {
      const onMeta = () => { audio.removeEventListener('loadedmetadata', onMeta); startWatch() }
      audio.addEventListener('loadedmetadata', onMeta)
    }
    setIsPlaying(true)
  }

  function goTo(index: number) {
    const clamped = Math.max(0, Math.min(segments.length - 1, index))
    setCurrent(clamped)
    playSegment(clamped)
  }

  function togglePlayPause() {
    const audio = audioRef.current
    if (!audio) return
    if (isPlaying) {
      playTokenRef.current++
      audio.pause()
      setIsPlaying(false)
    } else {
      playSegment(current)
    }
  }

  function changeSpeed(r: number) {
    setSpeed(r)
    const audio = audioRef.current
    if (audio) { audio.defaultPlaybackRate = r; audio.playbackRate = r }
  }

  // Klavye kısayolları — bir yazı alanına yazılmıyorken çalışır; ekrandan çıkınca kalkar.
  useEffect(() => {
    if (clipMismatch || segments.length === 0) return
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return
      if (e.ctrlKey || e.metaKey || e.altKey) return
      switch (e.key) {
        case ' ': e.preventDefault(); togglePlayPause(); break
        case 'ArrowLeft': e.preventDefault(); if (current > 0) goTo(current - 1); break
        case 'ArrowRight': e.preventDefault(); if (current < segments.length - 1) goTo(current + 1); break
        case 'r': case 'R': playSegment(current); break
        case 'l': case 'L': setLoop(l => !l); break
        case '1': changeSpeed(0.75); break
        case '2': changeSpeed(1); break
        case '3': changeSpeed(1.25); break
        case 'h': case 'H': setListOpen(o => !o); break
      }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  })

  const sentences = segments.map(s => s.text)

  return (
    <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '20px', maxWidth: '680px' }}>
      <style>{SHADOW_UNIT_STYLES}</style>
      <BackBtn onClick={onBack} label={unit.title} />
      {clipMode
        ? (isVideo
            ? <video ref={audioRef as React.RefObject<HTMLVideoElement>} preload="none" playsInline controls={false} style={shadowingVideoStyle} />
            : <audio ref={audioRef} preload="none" />)
        : activeAudioUrl && (isVideo
            ? <video ref={audioRef as React.RefObject<HTMLVideoElement>} src={activeAudioUrl} preload="metadata" playsInline controls={false} style={shadowingVideoStyle} />
            : <audio ref={audioRef} src={activeAudioUrl} preload="metadata" />)}

      <div className="ncsu-root">
        <div className="ncsu-head">
          <h2 className="ncsu-title"><span aria-hidden="true">🎙️</span> Shadowing</h2>
          <p className="ncsu-sub">{unit.title} · {sentences.length} sentences — play it, then shadow it out loud</p>
          {unit.readingTitle && <p className="ncsu-reading">📖 {unit.readingTitle}</p>}
        </div>

        {clipMismatch ? (
          <ClipMismatchWarning fileCount={clips.length} textCount={clipTexts.length} filesColumn="shadowing_clips" textsColumn="shadowing_texts" />
        ) : (
          <div className="ncsu-player">
            <div className="ncsu-progress">Sentence {current + 1} / {sentences.length}</div>
            <div className={`ncsu-sentence${isPlaying ? ' playing' : ''}`}>{sentences[current]}</div>

            <div className="ncsu-rowctl">
              <button className={`ncsu-loop ncsu-btn${loop ? ' on' : ''}`} onClick={() => setLoop(l => !l)} title="Repeat this sentence automatically" aria-pressed={loop}>
                <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17 17H7v-4l-5 5 5 5v-4h12v-6h-2v4zM7 7h10v4l5-5-5-5v4H5v6h2V7z" /></svg>
                Loop
              </button>
              <div className="ncsu-speedgroup">
                {[0.75, 1, 1.25].map(r => (
                  <button key={r} className={`ncsu-speed ncsu-btn${speed === r ? ' on' : ''}`} onClick={() => changeSpeed(r)} aria-pressed={speed === r}>{r}x</button>
                ))}
              </div>
            </div>

            <button className="ncsu-play ncsu-btn" onClick={togglePlayPause} aria-label={isPlaying ? 'Pause' : 'Play'}>
              {isPlaying
                ? <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h4v14H6zM14 5h4v14h-4z" /></svg>
                : <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" style={{ marginLeft: '4px' }}><path d="M8 5v14l11-7z" /></svg>}
            </button>

            <div className="ncsu-controls">
              <button className="ncsu-btn" onClick={() => goTo(current - 1)} disabled={current === 0}>⏮ Previous</button>
              <button className="ncsu-btn" onClick={() => goTo(current + 1)} disabled={current === sentences.length - 1}>Next ⏭</button>
            </div>

            {speechOn && sentences.length > 0 && <ShadowSpeechBox sp={shadowSpeech} onBeforeListen={stopForMic} />}

            {/* Cümle listesi — varsayılan kapalı; düğmeyle açılır. Açıkken sabit yükseklikte, kendi içinde kayar */}
            <div className="ncsu-listcard">
              <button className="ncsu-list-toggle ncsu-btn" onClick={() => setListOpen(o => !o)} aria-expanded={listOpen}>
                Cümle listesi {listOpen ? '▴' : '▾'}
              </button>
              {listOpen && (
                <div className="ncsu-list" ref={listRef}>
                  {sentences.map((s, i) => (
                    <button
                      key={i}
                      ref={el => { itemRefs.current[i] = el }}
                      className={`ncsu-item ncsu-btn${i === current ? ' current' : ''}`}
                      onClick={() => goTo(i)}
                    >
                      <span className="ncsu-num">{i + 1}</span>
                      <span className="ncsu-txt">{s}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="ncsu-hint">
              Space: play/pause &nbsp;·&nbsp; ← →: sentence &nbsp;·&nbsp; R: replay &nbsp;·&nbsp; L: loop &nbsp;·&nbsp; 1/2/3: speed &nbsp;·&nbsp; H: list
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

// ─── Root App ─────────────────────────────────────────────────────────────────

const LEVELS: Level[] = ['A1', 'A2', 'B1', 'B2', 'P']
const LEVEL_META: Record<Level, { code: string; label: string; color: string; disabled?: boolean; private?: boolean }> = {
  A1: { code: 'AF', label: 'English Group A', color: '#10B981' },
  A2: { code: 'H',  label: 'English Group B', color: '#0EA5E9' },
  B1: { code: 'B1', label: 'Others',          color: '#8B5CF6', disabled: true },
  B2: { code: 'B2', label: 'Coming soon',     color: '#94A3B8', disabled: true },
  // 'P': başkalarına her zaman kilitli görünür (🔒). Yalnızca öğretmen
  // hesabına açılır — bkz. isTabAvailable.
  P:  { code: 'P',  label: 'Kişisel',          color: '#F59E0B', disabled: true, private: true },
}

// ─── Giriş ───────────────────────────────────────────────────────────────────
// Eski sabit şifreler (kart şifreleri ve Kişisel alan şifresi) kaldırıldı.
// Artık herkes kendi giriş adı ve şifresiyle girer (bkz. auth.ts). Hangi
// kartlara girebileceği Supabase'deki profilinin alan listesinden gelir;
// öğretmen hesabı her şeye erişir. Kişisel (P) alan yalnızca öğretmene açık.

// ─── Giriş ekranı (EntryScreen) ────────────────────────────────────────────────
// Dashboard'dan önce gösterilen "kim çalışıyor" ekranı. Seçim sessionStorage'da
// tutulur — yani sekme kapanmadan tekrar sorulmaz, ama yeni sekme/oturumda
// (veya tarayıcı tamamen kapatılıp açıldığında) tekrar EntryScreen görünür.
type EntryProfile = 'A1' | 'A2' | 'owner' | 'child_omur' | 'child_oztug' | 'library'
const ENTRY_PROFILE_KEY = 'nc_entry_profile'

// ─── Sheets-backed content loading (100Q) ──────────────────────────────────────
// The "Foundations and Rules" (100Q) unit's questions live in a published
// Google Sheet, not in this file. To add/edit a question, edit the Sheet —
// no code change needed. This file only knows how to fetch + parse it.

const QUESTIONS_SHEET_CSV_URL = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRAB45RBWdRWxtKNj-qaIZePkgTD4y8HXNkc7h4wb_VnjVRETobN-uSQi8osDEIqusZKiamvu_qL40I/pub?output=csv'

// ─── Tüm seviyeler Google Sheets'ten besleniyor ───────────────────────────────
// Her sheet ayrı bir Google Sheets CSV publish URL'i — birbirinden bağımsız.
const UNITS_SHEET_CSV_URL: string = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSqjbIPf0_33AXc_2qxpVVsL75IRGWAnLaAy6hNym7_GtQcVz4YIhcy6aUHYYw0soHRFDWvFqhULLPZ/pub?output=csv'
const DRILL_SHEET_CSV_URL: string = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSv3MoLyAe0-NNNRyTB5roJYgQ1p0jBt1RTc50HEUp-pSMGMqK8Ljr13rRonh_XxTvrAIIlT9a3aV_S/pub?output=csv'
const GRAMMAR_SHEET_CSV_URL: string = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vQs8nSbxvuXAVcTFobf4sY-wjZzpE-VhGAyggHDcnG6ZXTubCYWw7cH6ApyhiZzBccuFFIPup-MHaXX/pub?output=csv'

// SAHNE TABLOSU — Sahneler sekmesi ve Karakterler sekmesi ayri ayri publish edilir.
// Bos birakilirsa kod SceneView icindeki Tesla sahnesini kullanir (test icin).
const SCENE_SHEET_CSV_URL: string = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRaUcai7WmP71DGXSTRXK95Tw1TLG0LlPvwM6Om7B5jq3wZPEdk3HimYd0hMTTgSw/pub?gid=1604637706&single=true&output=csv'
// MY BRAIN beyinleri veritabanında (brainStore.ts; öğretmen ekranı: Öğrencileri yönet >
// öğrenci > Öğrenme sayfası). "Neurocosmos - Students Profiles" ve hafıza tabloları
// (Group A / Group B) arşivdir; site onları okumaz.
const EMPTY_MEMORY_ITEMS: MemoryItem[] = []
// Owner'ın My Brain listesinde öğretmenin kendi Unutmama beyni için iç kimlik
const UNUT_BRAIN_ID = '__unutmama__'

// UNUTMAMA kartları artık veritabanında (memoryStore.ts; öğretmen ekranı:
// Öğrencileri yönet > Unutmama kartları). "Neurocosmos - My Memory Cards"
// tablosu arşivdir; site onu okumaz.

// Çocuk paneli: maskot hâlleri ve hediyeler (3A, 1 Aralık). Hatice iki sekmeyi
// "Web'de yayınla"yınca CSV adresleri buraya yazılır. Boşken (ya da okunamazsa)
// KidsTopics.tsx'teki hazır listeler (Excel'le aynı) kullanılır.
const KIDS_MASCOT_SHEET_CSV_URL: string = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSqjbIPf0_33AXc_2qxpVVsL75IRGWAnLaAy6hNym7_GtQcVz4YIhcy6aUHYYw0soHRFDWvFqhULLPZ/pub?gid=1860835309&single=true&output=csv'
const KIDS_GIFTS_SHEET_CSV_URL: string = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vSqjbIPf0_33AXc_2qxpVVsL75IRGWAnLaAy6hNym7_GtQcVz4YIhcy6aUHYYw0soHRFDWvFqhULLPZ/pub?gid=1208504193&single=true&output=csv'
const SCENE_CHARACTERS_SHEET_CSV_URL: string = 'https://docs.google.com/spreadsheets/d/e/2PACX-1vRaUcai7WmP71DGXSTRXK95Tw1TLG0LlPvwM6Om7B5jq3wZPEdk3HimYd0hMTTgSw/pub?gid=943347820&single=true&output=csv'

// ─── Grammar Sheet types & parser ────────────────────────────────────────────

interface GrammarSheetBlock {
  type: 'HEADER' | 'BLOCK' | 'NOTE'
  content: string
}

// Bir slot'un kart başlığı ve açıklaması — sheet'teki ilk satırdan okunur
interface GrammarSlotMeta {
  slot: number
  label: string        // slot_label sütunu — boşsa fallback üretilir
  description: string  // slot_description sütunu — boşsa varsayılan
  blocks: GrammarSheetBlock[]
}

// Dönen yapı: unitKey → GrammarSlotMeta[]
// unitKey formatı: "${level}-${unitId}"  (örn. "A1-A1-U01")
// Her slot kendi meta'sı + block listesiyle gelir.
// grammar_slot sütunu yoksa veya boşsa → slot 1 sayılır (geriye uyumlu).
function parseGrammarSheet(rows: Record<string, string>[]): Record<string, GrammarSlotMeta[]> {
  // Önce ham veriyi topla: unitKey → slot → { meta alanları, blocks }
  const raw: Record<string, Record<number, { label: string; description: string; blocks: GrammarSheetBlock[] }>> = {}

  rows.forEach(r => {
    const level = r.level?.trim()
    const unitId = r.unit_id?.trim()
    const blockType = r.block_type?.trim() as GrammarSheetBlock['type']
    const content = r.content?.trim()
    if (!level || !unitId || !blockType || !content) return

    const slot = parseInt(r.grammar_slot?.trim() || '1', 10) || 1
    const unitKey = `${level}-${unitId}`

    if (!raw[unitKey]) raw[unitKey] = {}
    if (!raw[unitKey][slot]) {
      raw[unitKey][slot] = { label: '', description: '', blocks: [] }
    }

    // slot_label ve slot_description sadece ilk satırda dolu gelir
    if (r.slot_label?.trim()) raw[unitKey][slot].label = r.slot_label.trim()
    if (r.slot_description?.trim()) raw[unitKey][slot].description = r.slot_description.trim()

    raw[unitKey][slot].blocks.push({ type: blockType, content })
  })

  // Slot numaralarına göre sıralı GrammarSlotMeta dizisine çevir
  const result: Record<string, GrammarSlotMeta[]> = {}
  Object.entries(raw).forEach(([unitKey, slotMap]) => {
    const totalSlots = Object.keys(slotMap).length
    result[unitKey] = Object.entries(slotMap)
      .sort(([a], [b]) => Number(a) - Number(b))
      .map(([slotStr, data]) => {
        const slot = Number(slotStr)
        return {
          slot,
          label: data.label || (totalSlots === 1 ? 'Grammar' : `Grammar ${slot}`),
          description: data.description || 'Rules, patterns, and examples explained clearly.',
          blocks: data.blocks,
        }
      })
  })
  return result
}

// Renders inline markup: **bold**, *italic*, ~~accent~~, ^small^
function speakEnglish(text: string) {
  try {
    const clean = text.replace(/\*\*/g, '').replace(/\*/g, '').replace(/~~/g, '').replace(/\^/g, '')
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(clean)
    u.lang = 'en-US'
    window.speechSynthesis.speak(u)
  } catch { /* Konuşma sentezi desteklenmiyorsa sessizce hiçbir şey yapma */ }
}

function renderInlineMarkup(text: string): React.ReactNode[] {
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

function GrammarSheetBlockView({ block }: { block: GrammarSheetBlock }) {
  const isHeader = block.type === 'HEADER'
  const isNote = block.type === 'NOTE'
  const bg = isHeader ? '#EEF2FF' : isNote ? 'var(--secondary)' : 'var(--card)'
  const border = isHeader ? '1px solid rgba(99,102,241,0.3)' : '1px solid var(--border)'

  const sections = block.content.split('\n---\n')

  return (
    <div style={{ background: bg, border, borderRadius: '14px', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {sections.map((section, si) => (
        <div key={si} style={{ borderTop: si > 0 ? '1px solid var(--border)' : 'none', paddingTop: si > 0 ? '10px' : '0' }}>
          {section.split('\n').map((line, li) => {
            if (!line.trim()) return <br key={li} />
            const imgMatch = line.trim().match(/^\(\(([^\s()]+)\)\)$/)
            if (imgMatch) {
              // Kart genişliğine göre sabit 3:2 oranlı bir kutu: her görsel bu
              // orana göre kırpılıp (object-fit: cover) yerleştirilir, hiçbir
              // zaman esnetilip bozulmaz. 3:2 dışındaki oranlar (yüklenen
              // görsel daha dar/geniş olursa) kenarlardan kırpılır.
              return (
                <div
                  key={li}
                  style={{ width: '100%', aspectRatio: '3 / 2', borderRadius: '12px', margin: '6px 0', overflow: 'hidden' }}
                >
                  <img
                    src={imgMatch[1]}
                    alt=""
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                </div>
              )
            }
            return (
              <p key={li} style={{
                margin: '0 0 4px',
                fontSize: isNote ? '12px' : '14px',
                lineHeight: 1.75,
                color: isNote ? 'var(--muted-foreground)' : 'var(--foreground)',
                fontStyle: isNote ? 'italic' : 'normal',
              }}>
                {renderInlineMarkup(line)}
              </p>
            )
          })}
        </div>
      ))}
    </div>
  )
}

// Sadece A1'in ilk ünitesinde deneme amaçlı: gramer parçalarını tek tek,
// "İleri/Geri" ile gezilen slayt olarak gösterir. Diğer her yerde eski,
// hepsi-tek-sayfada görünüm kullanılmaya devam eder.
function GrammarSlideshow({ blocks }: { blocks: GrammarSheetBlock[] }) {
  const [i, setI] = useState(0)
  const total = blocks.length
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
      <GrammarSheetBlockView block={blocks[i]} />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '16px', marginTop: '4px' }}>
        <button
          onClick={() => setI(p => Math.max(0, p - 1))}
          disabled={i === 0}
          style={{
            padding: '10px 20px', borderRadius: '10px', border: '1px solid var(--border)',
            background: i === 0 ? 'var(--muted)' : 'var(--card)', color: i === 0 ? 'var(--muted-foreground)' : 'var(--foreground)',
            fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '14px', cursor: i === 0 ? 'default' : 'pointer',
          }}
        >
          ← Geri
        </button>
        <span style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', color: 'var(--muted-foreground)' }}>{i + 1} / {total}</span>
        <button
          onClick={() => setI(p => Math.min(total - 1, p + 1))}
          disabled={i === total - 1}
          style={{
            padding: '10px 20px', borderRadius: '10px', border: 'none',
            background: i === total - 1 ? 'var(--muted)' : '#7C5CFC', color: i === total - 1 ? 'var(--muted-foreground)' : '#fff',
            fontFamily: 'var(--font-display)', fontWeight: 600, fontSize: '14px', cursor: i === total - 1 ? 'default' : 'pointer',
          }}
        >
          İleri →
        </button>
      </div>
    </div>
  )
}

interface UnitRow {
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
  onay: string                 // çocuk konusu: öğretmen onayı – onay kutusu (TRUE/evet/1/doğru) ya da eski "tamam"; başka her şey = bekliyor
}

interface UnitsSheetData {
  unitsByLevel: Record<string, UnitRow[]>
}

// Drill sheet ayrı — level | unit_id | topic_id | topic_label | target_structure |
// substitution_model | substitution_cues | transformation_types | expansion_cues |
// cue_response_items | question_prompts | notes |
// model_audio_url | substitution_audio_urls | transformation_audio_urls |
// expansion_audio_urls | cue_response_audio_urls
type DrillSheetData = Record<string, DrillTopic[]>  // unit_id → DrillTopic[]

// ─── Tek cümlelik klip listeleri (Units Sheet) ─────────────────────────────────
// shadowing_clips: dosya adları | ile ayrılır (satır sonu ayırıcı değildir).
// shadowing_texts: cümleler aynı sırayla | ile ayrılır.
// Dosya yolları: Sheet'e yalnızca dosya adı yazılır (örn. A1-U01_Dictation_01.mp3).
// Başında / yoksa site kendisi ekler, böylece dosya her zaman public klasörünün
// kökünden aranır. Tam web adresi (https://...) ya da zaten / ile başlayan yol
// olduğu gibi bırakılır.
function normalizeFileUrl(v: string | undefined): string {
  const x = (v ?? '').trim()
  if (!x) return ''
  return (/^(https?:)?\/\//i.test(x) || x.startsWith('/')) ? x : `/${x}`
}

function splitClipList(str: string): string[] {
  if (!str) return []
  return str.split('|').map(x => x.trim()).filter(Boolean).map(normalizeFileUrl)
}
// Kart kilidi sütunları (grammar_locked, audio_locked, dictation_locked,
// shadowing_locked, drill_locked, scene_locked) için ortak kural — ünite
// kartlarındaki "locked" sütunuyla aynı: yalnızca FALSE / 0 / hayır / yanlış
// "açık" demektir. TRUE ya da boş hücre kilitli sayılır.
// Hücredeki yazı hem Türkçe hem İngilizce kurala göre küçültülür: "YANLIŞ",
// "HAYIR", "Yanlış", "yanlis" hepsi tanınır (eskiden "YANLIŞ" tanınmıyordu).
function cellWordIs(v: string | undefined, words: string[]): boolean {
  const a = (v ?? '').trim()
  if (!a) return false
  return [a.toLocaleLowerCase('tr'), a.toLowerCase()].some(f => words.includes(f))
}
const OPEN_WORDS = ['false', '0', 'hayır', 'hayir', 'yanlış', 'yanlis']
const YES_WORDS = ['true', '1', 'evet', 'doğru', 'dogru']
function isLockedCell(v: string | undefined): boolean {
  return !cellWordIs(v, OPEN_WORDS)
}

// Çocuk Sahne'si (3A, 1 Aralık): İngilizce cümlelere Türkçe altyazıyı, anahtar
// kelimeyi ve resmi ekler. Türkçe .srt aynı zamanlamalıdır: cümle sayısı aynıysa
// sırayla, değilse zamanı en çok örtüşen Türkçe cümle alınır. sahne_kelimeler /
// sahne_gorseller: cümle sırasıyla "|" ile (boş parça = o cümlede yok).
function kidsSceneSegs(en: DictationSegment[], tr: DictationSegment[], kwCell: string, picCell: string): KSeg[] {
  const split = (c: string) => (c ? c.split(/\||\n/).map(x => x.trim()) : [])
  const kws = split(kwCell), pics = split(picCell)
  const trFor = (s: DictationSegment, i: number): string | undefined => {
    if (!tr.length) return undefined
    if (tr.length === en.length) return tr[i].text
    let best: DictationSegment | null = null, bestO = 0
    for (const t of tr) {
      const o = Math.min(s.end, t.end) - Math.max(s.start, t.start)
      if (o > bestO) { bestO = o; best = t }
    }
    return best?.text
  }
  return en.map((s, i) => ({ ...s, tr: trFor(s, i), kw: kws[i] || undefined, pic: pics[i] || undefined }))
}

function splitClipTexts(str: string): string[] {
  if (!str) return []
  return str.split('|').map(x => x.trim()).filter(Boolean)
}

function parseUnitsSheet(rows: Record<string, string>[]): UnitsSheetData {
  const unitsMap = new Map<string, UnitRow>()

  rows.forEach(r => {
    const uid = r.unit_id?.trim()
    if (!uid) return
    if (!unitsMap.has(uid)) {
      unitsMap.set(uid, {
        unit_id: uid,
        level: r.level?.trim() || '',
        unit_title: r.title?.trim() || '',
        unit_topic: r.topic?.trim() || '',
        unit_grammar: r.grammar?.trim() || '',
        unit_locked: cellWordIs(r.locked, OPEN_WORDS) ? 'false' : 'true',
        dictation_audio_url: normalizeFileUrl(r.dictation_audio_url),
        dictation_srt_url: normalizeFileUrl(r.dictation_srt_url),
        shadowing_audio_url: normalizeFileUrl(r.shadowing_audio_url),
        shadowing_srt_url: normalizeFileUrl(r.shadowing_srt_url),
        audio_video_url: normalizeFileUrl(r.audio_video_url),
        audio_video_srt_url: normalizeFileUrl(r.audio_video_srt_url),
        audio_video_srt_tr_url: normalizeFileUrl(r.audio_video_srt_tr_url),
        sahne_kelimeler: r.sahne_kelimeler?.trim() || '',
        sahne_gorseller: r.sahne_gorseller?.trim() || '',
        shadowing_clips: r.shadowing_clips?.trim() || '',
        shadowing_texts: r.shadowing_texts?.trim() || '',
        shadowing_speech: readSpeechSwitch(r, 'shadowing_konusma'),
        dictation_goster: r.dictation_goster?.trim() || '',
        dictation_sor: r.dictation_sor?.trim() || '',
        dictation_bosluk: r.dictation_bosluk?.trim() || '',
        dictation_tam: r.dictation_tam?.trim() || '',
        grammar_locked: isLockedCell(r.grammar_locked),
        audio_locked: isLockedCell(r.audio_locked),
        dictation_locked: isLockedCell(r.dictation_locked),
        shadowing_locked: isLockedCell(r.shadowing_locked),
        drill_locked: isLockedCell(r.drill_locked),
        scene_locked: isLockedCell(r.scene_locked),
        cocuk: r.cocuk?.trim() || '',
        tarih: r.tarih?.trim() || '',
        kitap_kodu: r.kitap_kodu?.trim() || '',
        simge: r.simge?.trim() || '',
        renk: r.renk?.trim() || '',
        onay: r.onay?.trim() || '',
      })
    }
  })

  const unitsByLevel: Record<string, UnitRow[]> = {}
  unitsMap.forEach(u => {
    if (!unitsByLevel[u.level]) unitsByLevel[u.level] = []
    unitsByLevel[u.level].push(u)
  })

  return { unitsByLevel }
}

function parseDrillSheet(rows: Record<string, string>[]): DrillSheetData {
  const drillTopicsByUnit: DrillSheetData = {}
  rows.forEach(r => {
    const uid = r.unit_id?.trim()
    const tid = r.topic_id?.trim()
    if (!uid || !tid) return
    const topic = rowsToDrillTopics([r])[0]
    if (!drillTopicsByUnit[uid]) drillTopicsByUnit[uid] = []
    drillTopicsByUnit[uid].push(topic)
  })
  return drillTopicsByUnit
}

// Gelen metin gerçekten tablo mu? (Google bazen hata sayfası döndürür; o
// saklanmaz ve ekrana verilmez.)
function looksLikeCsv(text: string): boolean {
  return !/^\s*</.test(text) && parseCSV(text).length > 0
}

// Minimal CSV parser: handles quoted fields, commas/newlines inside quotes, and "" escaped quotes.
function parseCSV(text: string): Record<string, string>[] {
  const rows: string[][] = []
  let row: string[] = []
  let field = ''
  let inQuotes = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (inQuotes) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i++ }
        else inQuotes = false
      } else {
        field += c
      }
    } else {
      if (c === '"') inQuotes = true
      else if (c === ',') { row.push(field); field = '' }
      else if (c === '\n') { row.push(field); rows.push(row); row = []; field = '' }
      else if (c === '\r') { /* ignore, \n handles the line break */ }
      else field += c
    }
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row) }
  const [header, ...dataRows] = rows
  if (!header) return []
  return dataRows
    .filter(r => r.some(cell => cell.trim() !== ''))
    .map(r => {
      const obj: Record<string, string> = {}
      // {{ ... }} ile yazılan her şey kendine özel nottur — hangi sheet, hangi
      // sütun olursa olsun, siteye hiç yansımadan burada temizlenir.
      header.forEach((h, i) => { obj[h.trim()] = (r[i] ?? '').replace(/\{\{[\s\S]*?\}\}/g, '').trim() })
      return obj
    })
}

// ─── Drill engine — Sheet parsing (Private area only) ─────────────────────────
// Column names (case-sensitive): topic_id, topic_label, target_structure,
// substitution_model, substitution_cues, transformation_types, expansion_cues,
// cue_response_items, question_prompts, notes
// Cue/expected-answer fields use: cue:expected|cue2:expected2
// question_prompts has no expected answer: soru1|soru2

function parsePairedField(str: string | undefined, audioUrlStr?: string): DrillCueItem[] {
  if (!str) return []
  const audioUrls = audioUrlStr ? audioUrlStr.split('|').map(s => s.trim()) : []
  return str.split('|').map(s => s.trim()).filter(Boolean).map((item, i) => {
    const idx = item.indexOf(':')
    const audioUrl = audioUrls[i] || undefined
    if (idx === -1) return { cue: item, expected: null, audioUrl }
    return { cue: item.slice(0, idx).trim(), expected: item.slice(idx + 1).trim(), audioUrl }
  })
}
function parsePromptField(str: string | undefined): DrillCueItem[] {
  if (!str) return []
  return str.split('|').map(s => s.trim()).filter(Boolean).map(q => ({ cue: q, expected: null }))
}
// question_prompts için: gruplanmış (||) prompt listesi.
function parseGroupedPromptField(str: string | undefined): DrillCueItem[][] {
  if (!str) return []
  return str.split('||').map(g => parsePromptField(g))
}

// question stage'i, diğer aşamalarla aynı model+grup mantığıyla ama
// cue:beklenen değil, düz soru listesiyle çalışır.
function buildQuestionStageItems(modelListStr: string | undefined, promptsStr: string | undefined): { items: DrillCueItem[]; mismatch: boolean } {
  const models = parseModelList(modelListStr)
  const hasGroups = !!promptsStr && promptsStr.includes('||')
  const groups = hasGroups ? parseGroupedPromptField(promptsStr) : [parsePromptField(promptsStr)]
  const mismatch = models.length > 1 && groups.length > 1 && models.length !== groups.length
  const items: DrillCueItem[] = []
  groups.forEach((group, i) => {
    const model = models.length > 0 ? (models[i] ?? models[models.length - 1]) : undefined
    if (model) items.push({ cue: '', expected: null, modelOverride: model, isMarker: true })
    items.push(...group)
  })
  return { items, mismatch }
}

// Bir "_model" sütununu (alt alta, "|" ile ayrılmış model cümleleri) diziye çevirir.
function parseModelList(str: string | undefined): string[] {
  if (!str) return []
  return str.split('|').map(s => s.trim()).filter(Boolean)
}

// Bir cue sütununu "||" ile gruplara ayırır, her grubu kendi içinde normal
// şekilde ("|" ile) cue'lara çevirir.
function parseGroupedField(str: string | undefined): DrillCueItem[][] {
  if (!str) return []
  return str.split('||').map(g => parsePairedField(g))
}

// Bir aşamanın model listesini ve gruplanmış cue'larını birleştirip tek bir
// sıralı listeye çevirir — her grubun başına, kendi modelini gösteren görünmez
// bir işaret ekler. audioUrlStr sadece grup yoksa (tek model / tek grup) hizalanır.
function buildStageItems(modelListStr: string | undefined, cuesStr: string | undefined, audioUrlStr?: string): { items: DrillCueItem[]; mismatch: boolean } {
  const models = parseModelList(modelListStr)
  const hasGroups = !!cuesStr && cuesStr.includes('||')
  const groups = hasGroups ? parseGroupedField(cuesStr) : [parsePairedField(cuesStr, audioUrlStr)]
  const mismatch = models.length > 1 && groups.length > 1 && models.length !== groups.length
  const items: DrillCueItem[] = []
  groups.forEach((group, i) => {
    const model = models.length > 0 ? (models[i] ?? models[models.length - 1]) : undefined
    if (model) items.push({ cue: '', expected: null, modelOverride: model, isMarker: true })
    items.push(...group)
  })
  return { items, mismatch }
}

function rowsToDrillTopics(rows: Record<string, string>[]): DrillTopic[] {
  return rows.map(r => {
    const sub = buildStageItems(r.substitution_model, r.substitution_cues, r.substitution_audio_urls)
    const trans = buildStageItems(r.transformation_model, r.transformation_types, r.transformation_audio_urls)
    const exp = buildStageItems(r.expansion_model, r.expansion_cues, r.expansion_audio_urls)
    const cueResp = buildStageItems(r.cue_response_model, r.cue_response_items, r.cue_response_audio_urls)
    const question = buildQuestionStageItems(r.question_model, r.question_prompts)
    const mismatchWarning = [
      sub.mismatch && 'Substitution',
      trans.mismatch && 'Transformation',
      exp.mismatch && 'Expansion',
      cueResp.mismatch && 'Cue-Response',
      question.mismatch && 'Question-Answer',
    ].filter(Boolean).join(', ')
    // Model kutusu her aşamada sadece o aşamanın kendi model hücresinden gelir.
    // Substitution, Transformation ve Expansion'da ipucu olup model hücresi boşsa
    // uyarı verilir (hücre yanlışlıkla boş kalmış olabilir). Cue → Response ve
    // Serbest Üretim'de model bilerek boş bırakıldığı için uyarı yok.
    const hasCues = (items: DrillCueItem[]) => items.some(it => !it.isMarker)
    const missingModelWarning = [
      hasCues(sub.items) && parseModelList(r.substitution_model).length === 0 && 'Substitution',
      hasCues(trans.items) && parseModelList(r.transformation_model).length === 0 && 'Transformation',
      hasCues(exp.items) && parseModelList(r.expansion_model).length === 0 && 'Expansion',
    ].filter(Boolean).join(', ')
    const speechCol = readSpeechColumn(r)
    return {
      id: r.topic_id || `t_${Math.random().toString(36).slice(2, 8)}`,
      label: r.topic_label || r.target_structure || 'Adsız konu',
      target: r.target_structure || '',
      model: parseModelList(r.substitution_model)[0] || '',
      modelAudioUrl: r.model_audio_url?.trim() || undefined,
      stages: {
        substitution: sub.items,
        transformation: trans.items,
        expansion: exp.items,
        cue_response: cueResp.items,
        question: question.items,
      },
      notes: r.notes || '',
      aiEval: cellWordIs(r.ai_eval, YES_WORDS),
      modelMismatchWarning: mismatchWarning || undefined,
      missingModelWarning: missingModelWarning || undefined,
      hints: {
        substitution: r.substitution_hint?.trim() || undefined,
        transformation: r.transformation_hint?.trim() || undefined,
        expansion: r.expansion_hint?.trim() || undefined,
        cue_response: r.cue_response_hint?.trim() || undefined,
        question: r.question_hint?.trim() || undefined,
      },
      speech: speechCol.stages.length ? speechCol.stages : undefined,
      speechWarning: speechCol.unknown.length ? speechCol.unknown.join(', ') : undefined,
      kidsChoice: r.secmeli_items?.trim() || undefined,
      kidsDistract: r.ceviri_sasirtma?.trim() || undefined,
    }
  })
}

// Converts parsed Sheet rows into the QuestionItem shape the app already renders.
// Column names must match the Sheet header exactly (case-sensitive):
// label, question, questionAudioUrl, questionTranslation, preDefinitionTitle,
// preDefinitionText, preAnalogy, answerEn, answerTr, answerAudioUrl,
// postDefinitionTitle, postDefinitionText, postAnalogy, videoUrl
function rowsToQuestionChain(rows: Record<string, string>[]): QuestionItem[] {
  return rows.map(r => ({
    label: r.label || '',
    sectionTitle: r.sectionTitle || undefined,
    question: r.question || '',
    questionAudioUrl: r.questionAudioUrl || undefined,
    questionTranslation: r.questionTranslation || undefined,
    preDefinitionTitle: r.preDefinitionTitle || undefined,
    preDefinitionText: r.preDefinitionText || undefined,
    preAnalogy: r.preAnalogy || undefined,
    answerEn: r.answerEn || undefined,
    answerTr: r.answerTr || undefined,
    answerAudioUrl: r.answerAudioUrl || undefined,
    postDefinitionTitle: r.postDefinitionTitle || undefined,
    postDefinitionText: r.postDefinitionText || undefined,
    postAnalogy: r.postAnalogy || undefined,
    videoUrl: r.videoUrl || undefined,
  }))
}

// ─── Drill yardımcı bileşenleri ──────────────────────────────────────────────

// Yazma modu: giriş alanı + Kontrol et + Cevabı gör
function DrillInputArea({ answer, onAnswerChange, onCheck, onSkip, expected, micSlot }: {
  answer: string
  onAnswerChange: (v: string) => void
  onCheck: () => void | Promise<void>
  onSkip: () => void
  expected: string | null
  micSlot?: ReactNode // konuşması açık aşamada kutunun yanındaki mikrofon düğmesi
}) {
  const [revealed, setRevealed] = useState(false)

  // Cue değişince reveal'ı sıfırla
  useEffect(() => { setRevealed(false) }, [expected])

  return (
    <div>
      <div style={{ display: 'flex', gap: '8px', alignItems: 'center', marginBottom: '10px' }}>
        <input
          type="text" value={answer} autoFocus
          onChange={e => { onAnswerChange(e.target.value); setRevealed(false) }}
          onKeyDown={e => { if (e.key === 'Enter') onCheck() }}
          placeholder={micSlot ? 'Cümleni söyle ya da yaz...' : 'Cümleni yaz...'}
          style={{ flex: 1, minWidth: 0, width: '100%', border: '1px solid var(--border)', borderRadius: '8px', padding: '10px 12px', fontSize: '14px', background: 'var(--background)', color: 'var(--foreground)' }}
        />
        {micSlot}
      </div>
      <div style={{ display: 'flex', gap: '10px', marginBottom: expected ? '10px' : '0' }}>
        <button onClick={onCheck} style={{ background: '#8B5CF6', color: '#fff', border: 'none', borderRadius: '9px', padding: '10px 16px', fontSize: '13px', cursor: 'pointer' }}>Kontrol et</button>
        <button onClick={onSkip} style={{ background: 'none', border: '1px solid var(--border)', color: 'var(--muted-foreground)', borderRadius: '9px', padding: '10px 16px', fontSize: '13px', cursor: 'pointer' }}>Geç</button>
      </div>
      {/* Cevabı gör — sadece beklenen cevap varsa */}
      {expected && (
        <div style={{ marginTop: '4px' }}>
          {!revealed ? (
            <button
              onClick={() => setRevealed(true)}
              style={{
                background: 'none', border: '1px dashed var(--muted-foreground)',
                color: 'var(--muted-foreground)', borderRadius: '8px',
                padding: '7px 14px', fontSize: '12px', cursor: 'pointer',
                transition: 'all 0.15s',
              }}
            >▸ Beklenen cevabı gör</button>
          ) : (
            <div style={{
              background: '#F5F3FF', border: '1px solid rgba(139,92,246,0.3)',
              borderRadius: '8px', padding: '10px 14px',
            }}>
              <div style={{ fontSize: '10px', color: '#8B5CF6', textTransform: 'uppercase', letterSpacing: '0.07em', fontWeight: 600, marginBottom: '4px' }}>Beklenen</div>
              <div style={{ fontSize: '14px', color: '#1E1B4B', lineHeight: 1.5 }}>{renderInlineMarkup(formatExpectedForDisplay(expected))}</div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// Quick mod: önce cevabı gör, sonra değerlendir
function DrillRevealBlock({ expected, onCorrect, onWrong, accent }: {
  expected: string | null
  onCorrect: () => void
  onWrong: () => void
  accent: string
}) {
  const [revealed, setRevealed] = useState(false)

  useEffect(() => { setRevealed(false) }, [expected])

  if (!revealed) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
        <button
          onClick={() => setRevealed(true)}
          style={{
            background: 'none', border: `1.5px dashed ${accent}88`,
            color: accent, borderRadius: '9px',
            padding: '12px', fontSize: '13px', fontWeight: 600, cursor: 'pointer',
            transition: 'all 0.15s',
          }}
        >▸ Beklenen cevabı gör</button>
      </div>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {expected ? (
        <div style={{
          background: '#F5F3FF', border: '1px solid rgba(139,92,246,0.3)',
          borderRadius: '9px', padding: '12px 16px',
        }}>
          <div style={{ fontSize: '10px', color: accent, textTransform: 'uppercase', letterSpacing: '0.07em', fontWeight: 600, marginBottom: '5px' }}>Beklenen</div>
          <div style={{ fontSize: '15px', color: '#1E1B4B', lineHeight: 1.5 }}>{renderInlineMarkup(formatExpectedForDisplay(expected))}</div>
        </div>
      ) : (
        <div style={{ fontSize: '12px', color: 'var(--muted-foreground)' }}>Tek doğru cevap yok — kendi kendini değerlendir.</div>
      )}
      <div style={{ display: 'flex', gap: '10px' }}>
        <button onClick={onCorrect} style={{ flex: 1, background: accent, color: '#fff', border: 'none', borderRadius: '9px', padding: '12px', fontSize: '13px', cursor: 'pointer', fontWeight: 600 }}>Doğru üretebildim</button>
        <button onClick={onWrong} style={{ flex: 1, background: 'var(--secondary)', color: 'var(--foreground)', border: '1px solid var(--border)', borderRadius: '9px', padding: '12px', fontSize: '13px', cursor: 'pointer' }}>Yanlış / zorlandım</button>
      </div>
    </div>
  )
}

// Free production sonrası: beklenen cevap varsa satır içi gör butonu
function DrillRevealInline({ expected, accent }: { expected: string; accent: string }) {
  const [revealed, setRevealed] = useState(false)
  return (
    <div style={{ marginBottom: '4px' }}>
      {!revealed ? (
        <button
          onClick={() => setRevealed(true)}
          style={{
            background: 'none', border: '1px dashed var(--muted-foreground)',
            color: 'var(--muted-foreground)', borderRadius: '7px',
            padding: '6px 12px', fontSize: '12px', cursor: 'pointer',
          }}
        >▸ Örnek cevabı gör</button>
      ) : (
        <div style={{
          background: '#F5F3FF', border: `1px solid ${accent}44`,
          borderRadius: '8px', padding: '10px 14px',
        }}>
          <div style={{ fontSize: '10px', color: accent, textTransform: 'uppercase', letterSpacing: '0.07em', fontWeight: 600, marginBottom: '4px' }}>Örnek</div>
          <div style={{ fontSize: '14px', color: '#1E1B4B', lineHeight: 1.5 }}>{renderInlineMarkup(formatExpectedForDisplay(expected))}</div>
        </div>
      )}
    </div>
  )
}

// ─── DrillView (Private area only) ─────────────────────────────────────────────
// Retrieval-practice engine: reads DrillTopics from the unit's Sheet, runs a
// Substitution → Transformation → Expansion → Cue-Response → Question-Answer
// chain per topic, and schedules spaced review (8h/1d/2d/1w/2w/1m/3m) in
// localStorage, keyed per unit so different Private units don't collide.

// Serbest Üretim (question) aşamasında AI değerlendirmesinin hangi konularda
// açık olacağı Drill Sheet'teki ai_eval sütunundan gelir (TRUE = açık).

const DRILL_REVIEW_STAGES = [
  { label: '8 saat', ms: 8 * 3600 * 1000 },
  { label: '1 gün', ms: 24 * 3600 * 1000 },
  { label: '2 gün', ms: 2 * 24 * 3600 * 1000 },
  { label: '1 hafta', ms: 7 * 24 * 3600 * 1000 },
  { label: '2 hafta', ms: 14 * 24 * 3600 * 1000 },
  { label: '1 ay', ms: 30 * 24 * 3600 * 1000 },
  { label: '3 ay', ms: 90 * 24 * 3600 * 1000 },
]
const DRILL_STAGE_ORDER: { key: keyof DrillTopic['stages']; name: string }[] = [
  { key: 'substitution', name: 'Substitution' },
  { key: 'transformation', name: 'Transformation' },
  { key: 'expansion', name: 'Expansion' },
  { key: 'cue_response', name: 'Cue → Response' },
  { key: 'question', name: 'Serbest Üretim' },
]
function drillNormalize(s: string): string {
  return expandContractions((s || '').toLowerCase()).replace(/[.,!?;:"'""'']/g, '').replace(/\s+/g, ' ').trim()
}
function drillWordDiff(expected: string, given: string): { expectedHtml: string; givenHtml: string } {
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
function pickClosestAccepted(accepted: string[], given: string): string {
  if (accepted.length <= 1) return accepted[0] ?? ''
  const givenWords = drillNormalize(given).split(' ').filter(Boolean)
  let best = accepted[0]
  let bestScore = -1
  for (const alt of accepted) {
    const altWords = drillNormalize(alt).split(' ').filter(Boolean)
    let score = 0
    const len = Math.min(givenWords.length, altWords.length)
    for (let i = 0; i < len; i++) if (givenWords[i] === altWords[i]) score++
    if (score > bestScore) { bestScore = score; best = alt }
  }
  return best
}

type DrillQueueItem = { stageKey: keyof DrillTopic['stages']; stageName: string; cue: string; expected: string | null; resolvedModel?: string; no?: number }

// İlerleme veritabanında (memoryStore.ts); burada tarayıcıdaki hesap kopyası okunur/yazılır,
// değişenler veritabanına gönderilir. Eski (cihaz başına) kayıt bir kereye mahsus
// hesaba aktarılır ve yedek olarak tarayıcıda kalır.
// Anahtar ünitenin gerçek kimliğidir (örn. "A1-U02"); eskiden sıra numarasıydı.
function loadDrillProgress(drillKey: string): Record<string, DrillProgress> {
  return loadDrillProgressLocal(drillKey)
}
function saveDrillProgress(drillKey: string, data: Record<string, DrillProgress>) {
  saveDrillProgressLocal(drillKey, data)
}

// AI kullanımı için günlük giriş kotası: profil + o günün tarihine göre,
// cihazda tutuluyor. Owner profili sınırsızdır (ayrıca çağrılmaz).
const DAILY_AI_QUOTA = 3
function aiQuotaKey(profile: string) {
  const day = new Date().toISOString().slice(0, 10)
  return `nc_ai_quota_${profile}_${day}`
}
function loadAiQuotaUsed(profile: string): number {
  try { return parseInt(localStorage.getItem(aiQuotaKey(profile)) || '0', 10) || 0 } catch { return 0 }
}
function incrementAiQuotaUsed(profile: string) {
  try { localStorage.setItem(aiQuotaKey(profile), String(loadAiQuotaUsed(profile) + 1)) } catch {}
}

// Elle eklenen konular da veritabanında (ünite başına liste). sync=false: yalnızca
// bu tarayıcıda (ilk açılıştaki örnek konu başka cihazdaki gerçek listeyi ezmesin).
function loadDrillTopics(drillKey: string): DrillTopic[] {
  return loadDrillTopicsLocal(drillKey) as DrillTopic[]
}
function saveDrillTopicsToStorage(drillKey: string, topics: DrillTopic[], sync = true) {
  saveDrillTopicsLocal(drillKey, topics, sync)
}

// Bir ünite için Drill konularının hangi kaynaktan geleceğini belirler.
// Hem ilk açılışta hem de (aynı ekran açık kalıp arkadan ünite değiştiğinde)
// yeniden senkronize etmek için kullanılıyor — DrillView içinde iki yerden çağrılıyor.
function computeInitialDrillTopics(drillKey: string, sheetTopics?: DrillTopic[]): DrillTopic[] {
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

function DrillView({ unit, drillKey, onBack, sheetTopics, entryProfile }: { unit: Unit; drillKey: string; onBack: () => void; sheetTopics?: DrillTopic[]; entryProfile: string | null }) {
  const [topics, setTopics] = useState<DrillTopic[]>(() => computeInitialDrillTopics(drillKey, sheetTopics))
  const [progress, setProgress] = useState<Record<string, DrillProgress>>(() => loadDrillProgress(drillKey))
  const [activeTopicId, setActiveTopicId] = useState<string | null>(null)

  // "konu ekle" panel state
  const [addPanel, setAddPanel] = useState<null | 'import' | 'manual'>(null)
  const [csvUrl, setCsvUrl] = useState('')
  const [csvPaste, setCsvPaste] = useState('')
  const [importStatus, setImportStatus] = useState<null | { kind: 'ok' | 'err'; text: string }>(null)
  const [mLabel, setMLabel] = useState(''); const [mTarget, setMTarget] = useState(''); const [mModel, setMModel] = useState('')
  const [mSub, setMSub] = useState(''); const [mTrans, setMTrans] = useState(''); const [mExp, setMExp] = useState('')
  const [mCr, setMCr] = useState(''); const [mQ, setMQ] = useState('')

  // session state
  const [queue, setQueue] = useState<DrillQueueItem[] | null>(null)
  const [idx, setIdx] = useState(0)
  const [correct, setCorrect] = useState(0)
  const [wrong, setWrong] = useState(0)
  const [retryPool, setRetryPool] = useState<DrillQueueItem[]>([])
  const [usedRetry, setUsedRetry] = useState(false)
  const [answer, setAnswer] = useState('')
  const [feedback, setFeedback] = useState<null | { kind: 'good' | 'bad' | 'free'; expectedHtml?: string; givenHtml?: string }>(null)
  const [aiChecking, setAiChecking] = useState(false)
  const [aiResult, setAiResult] = useState<null | { karar: string; mesaj: string }>(null)
  const [aiWrongCount, setAiWrongCount] = useState(0)
  const [aiAvailableThisSession, setAiAvailableThisSession] = useState(true)
  const [quickMode, setQuickMode] = useState<boolean>(() => { try { return localStorage.getItem('nc_drill_quick_mode') === '1' } catch { return false } })
  const [summary, setSummary] = useState<null | { correct: number; wrong: number; stageLabel: string; nextReview: number }>(null)

  // Konuşmayla cevap: Drill tablosundaki "konusma" sütunu bu aşamayı açtıysa
  // kutunun yanında mikrofon çıkar. Tarayıcı desteklemiyorsa hiç çıkmaz.
  const [canSpeak] = useState(() => speechSupported())
  const drillSpeech = useDrillSpeech(t => setAnswer(t))
  // Soru değişince eski tanıma kapanır, "Bunu mu demek istedin?" kutusu temizlenir.
  useEffect(() => {
    drillSpeech.reset()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idx, queue])

  // Ünite gerçekten değiştiğinde (aynı Drill ekranı açık kalıp arkadan başka
  // seviye/üniteye geçilse bile — örn. geri/ileri ile) tüm kart içeriğini ve
  // ilerlemeyi o ünitenin kendi verisiyle yeniden yükle. Aksi halde başlık
  // güncellenip içindeki konu listesi bir önceki üniteden kalıyordu.
  const drillUnitKey = drillKey
  // Sheets'ten gelen gerçek liste bu ünite için zaten uygulandı mı — aşağıda
  // hem ünite değişince hem de liste geldiğinde kullanılıyor.
  const sheetTopicsAppliedRef = useRef(false)
  useEffect(() => {
    setTopics(computeInitialDrillTopics(drillKey, sheetTopics))
    setProgress(loadDrillProgress(drillKey))
    setActiveTopicId(null)
    setAddPanel(null)
    setQueue(null)
    setIdx(0)
    setCorrect(0)
    setWrong(0)
    setRetryPool([])
    setUsedRetry(false)
    setAnswer('')
    setFeedback(null)
    setSummary(null)
    setAiChecking(false)
    setAiResult(null)
    setAiWrongCount(0)
    sheetTopicsAppliedRef.current = false
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillUnitKey])

  // Veritabanıyla eşitleme: bu tarayıcıdaki eski Drill kaydı bir kereye mahsus
  // hesaba aktarılır, sonra ünitenin kayıtları okunur (her konuda en son
  // çalışılan geçerli). Sheets'ten konu gelen ünitede konu listesine dokunulmaz.
  const sheetTopicsRef = useRef(sheetTopics)
  sheetTopicsRef.current = sheetTopics
  useEffect(() => {
    let cancelled = false
    migrateLegacyDrill()
      .then(() => syncDrillUnit(drillKey))
      .then(r => {
        if (cancelled || !r) return
        setProgress(prev => mergeNewerDrill(prev, r.progress))
        const fromSheet = sheetTopicsRef.current && sheetTopicsRef.current.length > 0
        if (!fromSheet && r.topics && r.topics.length) setTopics(r.topics as DrillTopic[])
      })
      .catch(() => { /* tarayıcıdaki kopyayla devam edilir */ })
    const wake = () => { if (document.visibilityState === 'visible') void flushDrillPending() }
    document.addEventListener('visibilitychange', wake)
    window.addEventListener('online', wake)
    return () => {
      cancelled = true
      document.removeEventListener('visibilitychange', wake)
      window.removeEventListener('online', wake)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillUnitKey])

  // Kart ilk açıldığında B2 Sheets'ten gelen drill listesi (drillSheetData)
  // henüz yüklenmemiş olabilir — o anda geçici olarak örnek/lokal içerik
  // gösterilir. Gerçek liste birkaç saniye sonra gelince, yukarıdaki
  // senkronizasyon bir daha tetiklenmediği için ekran hep örnekte takılı
  // kalıyordu. Bu effect, aynı ünitede kalırken gerçek liste geldiği anı
  // (boştan doluya geçişi) yakalayıp konu listesini onunla değiştiriyor.
  // Ekran açıkken tablo tazelenirse (ör. sayfa uzun süre arka planda kalıp öne
  // gelince; sheetCache.ts) yeni hal de alınır: konu listesindeyken liste
  // tamamen yenilenir; bir tur sürerken tur bozulmasın diye yalnızca aynı
  // kimlikli konuların bilgileri (ör. "konusma" sütunu) güncellenir.
  const queueOpenRef = useRef(false)
  queueOpenRef.current = !!queue
  useEffect(() => {
    if (!sheetTopics || sheetTopics.length === 0) return
    if (!sheetTopicsAppliedRef.current || !queueOpenRef.current) {
      sheetTopicsAppliedRef.current = true
      setTopics(sheetTopics)
      return
    }
    setTopics(prev => prev.map(t => sheetTopics.find(n => n.id === t.id) ?? t))
  }, [sheetTopics])

  // Eski numaralı Drill kayıtları: bu ünitenin konu listesindeki konuların
  // eski kayıtları yeni ünite kimliğine taşınır (memoryStore.ts). Konu listesi
  // Sheets'ten sonradan gelirse yeniden bakılır.
  const topicIdsKey = topics.map(t => t.id).join('|')
  useEffect(() => {
    let cancelled = false
    const ids = topicIdsKey ? topicIdsKey.split('|') : []
    adoptNumericDrillProgress(drillKey, ids)
      .then(adopted => {
        if (cancelled || !adopted) return
        setProgress(prev => mergeNewerDrill(prev, adopted))
      })
      .catch(() => { /* bir sonraki açılışta yeniden denenir */ })
    return () => { cancelled = true }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [drillKey, topicIdsKey])

  function persistTopics(next: DrillTopic[]) {
    setTopics(next)
    saveDrillTopicsToStorage(drillKey, next)
  }

  function upsertTopics(newTopics: DrillTopic[]): { added: number; updated: number } {
    let added = 0, updated = 0
    const byId = new Map(topics.map(t => [t.id, t]))
    newTopics.forEach(nt => {
      if (byId.has(nt.id)) updated++
      else added++
      byId.set(nt.id, nt)
    })
    persistTopics(Array.from(byId.values()))
    return { added, updated }
  }

  async function fetchCsv() {
    const url = csvUrl.trim()
    if (!url) { setImportStatus({ kind: 'err', text: 'Link boş.' }); return }
    setImportStatus({ kind: 'ok', text: 'Çekiliyor...' })
    try {
      const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}t=${Date.now()}`)
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const text = await res.text()
      importCsvText(text)
    } catch (e) {
      setImportStatus({ kind: 'err', text: 'Çekilemedi. Sheet\'in "herkes görüntüleyebilir" olarak paylaşıldığından emin ol, veya CSV\'yi yapıştırma kutusuna kopyala.' })
    }
  }
  function importCsvText(text: string) {
    const rows = parseCSV(text)
    if (rows.length === 0) { setImportStatus({ kind: 'err', text: 'Satır bulunamadı — başlık satırı ve en az bir veri satırı olmalı.' }); return }
    const newTopics = rowsToDrillTopics(rows)
    const { added, updated } = upsertTopics(newTopics)
    setImportStatus({ kind: 'ok', text: `${added} yeni konu eklendi, ${updated} konu güncellendi.` })
  }
  function saveManualTopic() {
    if (!mLabel.trim()) return
    const [t] = rowsToDrillTopics([{
      topic_label: mLabel, target_structure: mTarget, substitution_model: mModel,
      substitution_cues: mSub, transformation_types: mTrans, expansion_cues: mExp,
      cue_response_items: mCr, question_prompts: mQ,
    }])
    persistTopics([...topics, t])
    setMLabel(''); setMTarget(''); setMModel(''); setMSub(''); setMTrans(''); setMExp(''); setMCr(''); setMQ('')
    setAddPanel(null)
  }

  function toggleQuickMode() {
    setQuickMode(v => { try { localStorage.setItem('nc_drill_quick_mode', !v ? '1' : '0') } catch {}; return !v })
  }

  function startSession(topic: DrillTopic) {
    const q: DrillQueueItem[] = []
    DRILL_STAGE_ORDER.forEach(s => {
      // Her aşama kendi modeliyle başlar — bir önceki aşamanın modeli taşınmaz.
      // Aşamanın model hücresi boşsa bu aşamada model kutusu hiç görünmez.
      let runningModel: string | undefined = undefined
      let no = 0
      ;(topic.stages[s.key] || []).forEach(item => {
        if (item.isMarker) {
          if (item.modelOverride) runningModel = item.modelOverride
          return
        }
        no++
        q.push({ stageKey: s.key, stageName: s.name, cue: item.cue, expected: item.expected, resolvedModel: runningModel, no })
      })
    })
    if (q.length === 0) return
    setActiveTopicId(topic.id)
    setQueue(q); setIdx(0); setCorrect(0); setWrong(0); setRetryPool([]); setUsedRetry(false)
    setAnswer(''); setFeedback(null); setSummary(null)
    setAiChecking(false); setAiResult(null); setAiWrongCount(0)

    // AI kullanımı için günlük giriş kotası — yalnızca AI'li konularda,
    // yalnızca Owner olmayan profillerde kontrol edilir. Kota dolmuşsa bu
    // oturumda AI hiç devreye girmez, Serbest Üretim eski haline döner.
    const isAiTopic = !!topic.aiEval
    if (isAiTopic && entryProfile && entryProfile !== 'owner') {
      const used = loadAiQuotaUsed(entryProfile)
      if (used >= DAILY_AI_QUOTA) {
        setAiAvailableThisSession(false)
      } else {
        incrementAiQuotaUsed(entryProfile)
        setAiAvailableThisSession(true)
      }
    } else {
      setAiAvailableThisSession(true)
    }
  }

  function exitSession() {
    setQueue(null); setActiveTopicId(null); setSummary(null)
    setAiChecking(false); setAiResult(null); setAiWrongCount(0)
  }

  function finishSession(finalCorrect: number, finalWrong: number) {
    const topic = topics?.find(t => t.id === activeTopicId)
    if (!topic) return
    const prev = progress[topic.id] || { reviewStage: -1, nextReview: null }
    const nextStage = finalWrong === 0 ? Math.min(prev.reviewStage + 1, DRILL_REVIEW_STAGES.length - 1) : 0
    const nextReview = Date.now() + DRILL_REVIEW_STAGES[nextStage].ms
    const updated = { ...progress, [topic.id]: { reviewStage: nextStage, nextReview } }
    setProgress(updated)
    saveDrillProgress(drillKey, updated)
    setSummary({ correct: finalCorrect, wrong: finalWrong, stageLabel: DRILL_REVIEW_STAGES[nextStage].label, nextReview })
    setQueue(null)
  }

  function advance(isCorrect: boolean, item: DrillQueueItem) {
    const actTopic = topics.find(t => t.id === activeTopicId)
    activityStat('drill', st => {
      const ids: string[] = Array.isArray(st.topics) ? st.topics : (st.topics = [])
      if (activeTopicId && !ids.includes(activeTopicId) && ids.length < 200) ids.push(activeTopicId)
      bump(st, isCorrect ? 'ok' : 'hard')
      if (!isCorrect && activeTopicId) {
        const h = st.hard_topics && typeof st.hard_topics === 'object' ? st.hard_topics : (st.hard_topics = {})
        const e = h[activeTopicId] || (h[activeTopicId] = { label: actTopic?.label || activeTopicId, n: 0 })
        e.n = (Number(e.n) || 0) + 1
      }
    })
    const newCorrect = correct + (isCorrect ? 1 : 0)
    const newWrong = wrong + (isCorrect ? 0 : 1)
    const newRetry = isCorrect || usedRetry ? retryPool : [...retryPool, item]
    setCorrect(newCorrect); setWrong(newWrong); setRetryPool(newRetry)
    setAnswer(''); setFeedback(null)
    setAiChecking(false); setAiResult(null); setAiWrongCount(0)
    const nextIdx = idx + 1
    if (queue && nextIdx < queue.length) { setIdx(nextIdx); return }
    if (newRetry.length > 0 && !usedRetry) {
      setQueue(newRetry); setIdx(0); setUsedRetry(true); setRetryPool([])
      return
    }
    finishSession(newCorrect, newWrong)
  }

  async function checkAnswer() {
    if (!queue) return
    const item = queue[idx]
    if (drillSpeech.rec.listening) drillSpeech.rec.abort()
    const given = answer.trim()

    // Konuşması açık aşamada YALNIZCA mikrofonla verilen cevaplar kaydedilir
    // (tanınıp sonra kutuda düzeltilen de sesli sayılır). Mikrofonsuz yazılan
    // cevaplar Konuşma cevaplarına yazılmaz; Drill'in kendi doğru/zorlandı
    // sayıları ayrıca tutuluyor.
    const speechTopic = topics.find(t => t.id === activeTopicId)
    const speechOn = !!speechTopic?.speech?.includes(item.stageKey)
    const logSpeech = (result: 'correct' | 'wrong' | '') => {
      const heard = drillSpeech.heard
      if (!speechOn || !given || !heard) return
      activitySpeech({
        question_id: `${activeTopicId ?? ''}|${item.stageKey}|${item.no ?? ''}`,
        question_text: `${item.stageName}: ${item.cue.replace(/~~|\*\*|\[\[|\]\]/g, '').replace(/\(\([^)]*\)\)/g, '').replace(/\s+/g, ' ').trim()}`,
        question_type: item.expected === null ? 'free' : 'fixed',
        raw_text: heard,
        confirmed_text: given,
        input_mode: 'voice',
        result,
      })
    }

    if (item.expected === null) {
      // Faz 1 pilot: bu konuda Serbest Üretim, kendi kendini değerlendirme
      // yerine AI kapısına gönderilir.
      const activeTopic = topics.find(t => t.id === activeTopicId)
      const aiEnabled = item.stageKey === 'question' && !!activeTopic?.aiEval && aiAvailableThisSession
      const topicInfo = { label: activeTopic?.label || '', target: activeTopic?.target || '', notes: activeTopic?.notes || '' }
      if (aiEnabled) {
        if (!given) return
        logSpeech('')
        setAiChecking(true)
        setAiResult(null)
        try {
          // Yapay zekâ kapısı (3 Aralık): istek giriş anahtarıyla gider; sunucu
          // hesabın aktif olduğunu ve konunun ai_eval ayarını tablodan kendisi
          // kontrol eder (topicId ile).
          const token = await getAccessToken().catch(() => null)
          const aiHeaders: Record<string, string> = { 'Content-Type': 'application/json' }
          if (token) aiHeaders.Authorization = `Bearer ${token}`
          // Her denemede önce normal değerlendirme yapılır — 3. deneme dahil,
          // çünkü öğrenci bu sefer doğru yazmış olabilir.
          const res = await fetch('/.netlify/functions/drill-evaluate', {
            method: 'POST',
            headers: aiHeaders,
            body: JSON.stringify({ sentence: given, question: item.cue, topic: topicInfo, topicId: activeTopic?.id || '' }),
          })
          const data = await res.json()

          if (data.karar === 'dogru') {
            setAiResult({ karar: data.karar, mesaj: data.mesaj })
            setAiWrongCount(0)
            setTimeout(() => advance(true, item), 1200)
            return
          }

          if (data.karar === 'gramer_hatasi' || data.karar === 'yapi_eksik') {
            const nextWrongCount = aiWrongCount + 1
            if (nextWrongCount >= 3) {
              // Üçüncü hatalı deneme: düzeltmeyi ve açıklamayı göster.
              const revealRes = await fetch('/.netlify/functions/drill-evaluate', {
                method: 'POST',
                headers: aiHeaders,
                body: JSON.stringify({ sentence: given, question: item.cue, topic: topicInfo, topicId: activeTopic?.id || '', reveal: true }),
              })
              const revealData = await revealRes.json()
              setAiResult({ karar: revealData.karar, mesaj: revealData.mesaj })
              setAiWrongCount(nextWrongCount)
            } else {
              setAiResult({ karar: data.karar, mesaj: data.mesaj })
              setAiWrongCount(nextWrongCount)
            }
            return
          }

          // 'hata' — bağlantı/format sorunu, deneme sayılmaz.
          setAiResult({ karar: data.karar, mesaj: data.mesaj })
        } catch {
          setAiResult({ karar: 'hata', mesaj: 'Bir bağlantı sorunu oldu, biraz sonra tekrar dene.' })
        } finally {
          setAiChecking(false)
        }
        return
      }
      logSpeech('')
      setFeedback({ kind: 'free' })
      return
    }

    const acceptedAnswers = splitAcceptedAnswers(item.expected)
    const isCorrect = acceptedAnswers.some(a => drillNormalize(given) === drillNormalize(a))
    logSpeech(isCorrect ? 'correct' : 'wrong')
    if (isCorrect) {
      setFeedback({ kind: 'good' })
      setTimeout(() => advance(true, item), 450)
    } else {
      const closest = pickClosestAccepted(acceptedAnswers, given)
      const diff = drillWordDiff(closest, given)
      setFeedback({ kind: 'bad', ...diff })
    }
  }

  function fmtDate(ts: number) {
    return new Date(ts).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit' }) + ' ' + new Date(ts).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' })
  }

  const accent = '#8B5CF6'

  // ── Summary sub-view ──
  if (summary) {
    return (
      <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <BackBtn onClick={onBack} label="Unit" />
        <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '16px', padding: '28px' }}>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '22px', fontWeight: 700, margin: '0 0 14px' }}>Oturum tamam</h2>
          <div style={{ display: 'flex', gap: '20px', fontSize: '14px', color: 'var(--muted-foreground)' }}>
            <span>Doğru: <b style={{ color: 'var(--foreground)' }}>{summary.correct}</b></span>
            <span>Yanlış: <b style={{ color: 'var(--foreground)' }}>{summary.wrong}</b></span>
          </div>
          <p style={{ margin: '10px 0 0', fontSize: '13px', color: 'var(--muted-foreground)' }}>
            Sonraki review: <b style={{ color: accent }}>{summary.stageLabel}</b> sonra ({fmtDate(summary.nextReview)})
          </p>
          <button onClick={exitSession} style={{ marginTop: '18px', background: accent, color: '#fff', border: 'none', borderRadius: '9px', padding: '10px 18px', fontSize: '14px', cursor: 'pointer' }}>
            Konu listesine dön
          </button>
        </div>
      </div>
    )
  }

  // ── Active session sub-view ──
  if (queue) {
    const item = queue[idx]
    // Aktif konuyu bul (model cümlesini göstermek için)
    const activeTopic = topics.find(t => t.id === activeTopicId)
    return (
      <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button onClick={exitSession} style={{ background: 'none', border: 'none', color: 'var(--muted-foreground)', fontSize: '13px', cursor: 'pointer' }}>← Konu listesine dön</button>
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: 'var(--muted-foreground)', cursor: 'pointer' }}>
            <input type="checkbox" checked={quickMode} onChange={toggleQuickMode} />
            Hızlı mod (yazmadan kendi kendini değerlendir)
          </label>
        </div>
        <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '16px', padding: '24px' }}>
          {/* Aşama başlığı + sayaç */}
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px' }}>
            <span style={{ fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.06em', color: accent, fontWeight: 600 }}>{item.stageName}{usedRetry ? ' · tekrar' : ''}</span>
            <span style={{ fontSize: '12px', color: 'var(--muted-foreground)' }}>{idx + 1} / {queue.length}</span>
          </div>

          {/* Aşama açıklaması — sadece Sheet'te bu aşama için bir hint yazılmışsa gösterilir */}
          {activeTopic?.hints?.[item.stageKey] && (
            <div style={{ fontSize: '11px', color: 'var(--muted-foreground)', background: 'var(--secondary)', borderRadius: '7px', padding: '7px 10px', marginBottom: '12px' }}>
              {renderInlineMarkup(activeTopic.hints[item.stageKey] ?? '')}
            </div>
          )}

          {activeTopic?.modelMismatchWarning && (
            <div style={{ fontSize: '11px', color: '#92400E', background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: '7px', padding: '7px 10px', marginBottom: '12px' }}>
              ⚠ {activeTopic.modelMismatchWarning}: model sayısı ile "||" grup sayısı tutmuyor — eşleşme kaymış olabilir, sheet'i kontrol et.
            </div>
          )}

          {activeTopic?.speechWarning && (
            <div style={{ fontSize: '11px', color: '#92400E', background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: '7px', padding: '7px 10px', marginBottom: '12px' }}>
              ⚠ "konusma" sütununda tanınmayan değer: {activeTopic.speechWarning} — yok sayıldı, sheet'i kontrol et.
            </div>
          )}

          {activeTopic?.missingModelWarning && (
            <div style={{ fontSize: '11px', color: '#92400E', background: '#FEF3C7', border: '1px solid #FDE68A', borderRadius: '7px', padding: '7px 10px', marginBottom: '12px' }}>
              ⚠ {activeTopic.missingModelWarning}: ipucu var ama model hücresi boş — bu aşamada model görünmeyecek, sheet'i kontrol et.
            </div>
          )}

          {/* Model cümle — sadece bu aşamanın kendi model hücresi doluysa görünür.
              Boşsa hiçbir yerden model çekilmez, kutu gösterilmez. */}
          {(() => {
            const activeModel = item.resolvedModel || ''
            if (!activeModel) return null
            return (
              <div style={{
                background: '#EEF2FF', border: '1px solid rgba(99,102,241,0.25)',
                borderRadius: '10px', padding: '12px 16px', marginBottom: '12px',
              }}>
                <div style={{ fontSize: '10px', color: '#6366F1', textTransform: 'uppercase', letterSpacing: '0.07em', fontWeight: 600, marginBottom: '5px' }}>Model</div>
                <div style={{ fontSize: '15px', color: '#1E1B4B', fontWeight: 500, lineHeight: 1.5 }}>{renderInlineMarkup(activeModel)}</div>
              </div>
            )
          })()}

          {/* Cue (ipucu) kutusu */}
          <div style={{ background: 'var(--secondary)', borderRadius: '10px', padding: '18px', textAlign: 'center', marginBottom: '16px' }}>
            <div style={{ fontSize: '10px', color: 'var(--muted-foreground)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '6px' }}>İpucu</div>
            <div style={{ fontSize: '18px' }}>{renderInlineMarkup(item.cue)}</div>
          </div>

          {/* ── Yazma modu: giriş alanı + Kontrol et + Cevabı gör ── */}
          {!quickMode && !feedback && !aiResult && (
            <div>
              {canSpeak && activeTopic?.speech?.includes(item.stageKey) && (
                <DrillSpeechNotice heard={drillSpeech.heard} listening={drillSpeech.rec.listening} interim={drillSpeech.rec.interim} errorText={drillSpeech.rec.errorText} />
              )}
              <DrillInputArea
                answer={answer}
                onAnswerChange={setAnswer}
                onCheck={checkAnswer}
                onSkip={() => advance(false, item)}
                expected={item.expected}
                micSlot={canSpeak && activeTopic?.speech?.includes(item.stageKey)
                  ? <MicButton listening={drillSpeech.rec.listening} onClick={() => { drillSpeech.rec.clearError(); drillSpeech.rec.toggle() }} />
                  : undefined}
              />
              {aiChecking && (
                <div style={{ marginTop: '10px', fontSize: '12px', color: 'var(--muted-foreground)' }}>
                  Kontrol ediliyor...
                </div>
              )}
            </div>
          )}

          {/* ── AI değerlendirmesi (Faz 1 pilot) ── */}
          {aiResult && (
            <div>
              <div style={{
                background: aiResult.karar === 'dogru' ? '#F0FDF4' : (aiResult.karar === 'aciklama' ? '#EFF6FF' : (aiResult.karar === 'hata' ? '#FEF3C7' : '#FEF2F2')),
                border: `1px solid ${aiResult.karar === 'dogru' ? 'rgba(34,197,94,0.3)' : (aiResult.karar === 'aciklama' ? 'rgba(59,130,246,0.3)' : (aiResult.karar === 'hata' ? '#FDE68A' : 'rgba(220,38,38,0.25)'))}`,
                borderRadius: '9px', padding: '12px 14px', fontSize: '13px', lineHeight: 1.6,
                color: aiResult.karar === 'dogru' ? '#166534' : (aiResult.karar === 'aciklama' ? '#1E40AF' : (aiResult.karar === 'hata' ? '#92400E' : '#991B1B')),
              }}>
                {aiResult.mesaj}
              </div>
              {aiResult.karar !== 'dogru' && (
                <button
                  onClick={() => {
                    if (aiResult.karar === 'aciklama') {
                      setAiResult(null)
                      setAiWrongCount(0)
                      advance(false, item)
                    } else {
                      setAiResult(null)
                    }
                  }}
                  style={{ marginTop: '10px', background: accent, color: '#fff', border: 'none', borderRadius: '9px', padding: '10px 16px', fontSize: '13px', cursor: 'pointer' }}
                >{aiResult.karar === 'aciklama' ? 'Devam et' : 'Tekrar dene'}</button>
              )}
            </div>
          )}

          {/* ── Quick mod: Cevabı gör → self-grade ── */}
          {quickMode && !feedback && (
            <DrillRevealBlock
              key={idx}
              expected={item.expected}
              onCorrect={() => advance(true, item)}
              onWrong={() => advance(false, item)}
              accent={accent}
            />
          )}

          {/* ── Feedback: free production ── */}
          {feedback?.kind === 'free' && (
            <div>
              <div style={{ fontSize: '13px', marginBottom: '4px' }}><b>Cevabın:</b> {answer || '(boş)'}</div>
              <div style={{ fontSize: '12px', color: 'var(--muted-foreground)', marginBottom: '10px' }}>Tek doğru cevap yok — kendi kendini değerlendir.</div>
              {/* Cevabı gör — free production'da da göster */}
              {item.expected && (
                <DrillRevealInline expected={item.expected} accent={accent} />
              )}
              <div style={{ display: 'flex', gap: '10px', marginTop: '10px' }}>
                <button onClick={() => advance(true, item)} style={{ flex: 1, background: accent, color: '#fff', border: 'none', borderRadius: '9px', padding: '10px', fontSize: '13px', cursor: 'pointer' }}>Doğru üretebildim</button>
                <button onClick={() => advance(false, item)} style={{ flex: 1, background: 'var(--secondary)', color: 'var(--foreground)', border: '1px solid var(--border)', borderRadius: '9px', padding: '10px', fontSize: '13px', cursor: 'pointer' }}>Zorlandım</button>
              </div>
            </div>
          )}

          {/* ── Feedback: yanlış ── */}
          {feedback?.kind === 'bad' && (
            <div>
              <div style={{ fontSize: '13px', color: '#DC2626', marginBottom: '8px' }}>Farklı.</div>
              <div style={{ fontFamily: 'var(--font-mono)', fontSize: '13px', lineHeight: 1.7, marginBottom: '10px' }}>
                Beklenen: <span dangerouslySetInnerHTML={{ __html: feedback.expectedHtml || '' }} /><br />
                Yazdığın: <span dangerouslySetInnerHTML={{ __html: feedback.givenHtml || '' }} />
              </div>
              <div style={{ display: 'flex', gap: '10px' }}>
                <button onClick={() => advance(false, item)} style={{ flex: 1, background: 'var(--secondary)', color: 'var(--foreground)', border: '1px solid var(--border)', borderRadius: '9px', padding: '10px', fontSize: '13px', cursor: 'pointer' }}>Gerçek hata — tekrar listesine ekle</button>
                <button onClick={() => advance(true, item)} style={{ flex: 1, background: accent, color: '#fff', border: 'none', borderRadius: '9px', padding: '10px', fontSize: '13px', cursor: 'pointer' }}>Sadece yazım farkı — doğru say</button>
              </div>
            </div>
          )}

          {/* ── Feedback: doğru ── */}
          {feedback?.kind === 'good' && (
            <div style={{ fontSize: '13px', color: '#059669' }}>Doğru.</div>
          )}
        </div>
      </div>
    )
  }

  // ── Topic list sub-view ──
  const accentSoft = '#EDE9FE'

  // B2: konu listesi yok, ekle/aktar yok — direkt konu kartları
  if (sheetTopics !== undefined) {
    return (
      <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <BackBtn onClick={onBack} label="Unit" />
        <div>
          <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '26px', fontWeight: 700, margin: '0 0 6px' }}>Drill</h2>
          <p style={{ margin: 0, fontSize: '14px', color: 'var(--muted-foreground)' }}>Bildiğin yapıları örtük belleğe oturtmak için — yeni bilgi öğretmez, üretimi otomatikleştirir.</p>
        </div>

        {topics.length === 0 ? (
          <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '12px', padding: '24px', textAlign: 'center', color: 'var(--muted-foreground)', fontSize: '13px' }}>
            İçerik yükleniyor...
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {topics.map(t => {
              const p = progress[t.id]
              const now = Date.now()
              const due = p && p.nextReview !== null && p.nextReview <= now
              return (
                <div key={t.id} style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '12px', overflow: 'hidden' }}>
                  <div style={{ padding: '14px 18px', borderBottom: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: '14px', fontWeight: 700, fontFamily: 'var(--font-display)' }}>{t.label}</div>
                      <div style={{ fontSize: '11px', color: 'var(--muted-foreground)', marginTop: '2px' }}>
                        {t.target}{p?.nextReview ? ' · sonraki: ' + fmtDate(p.nextReview) : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{
                        fontSize: '11px', padding: '3px 9px', borderRadius: '999px', whiteSpace: 'nowrap',
                        color: due ? '#B45309' : p ? '#047857' : accent,
                        background: due ? '#FEF3C7' : p ? '#D1FAE5' : accentSoft,
                      }}>
                        {due ? 'review zamanı' : p ? DRILL_REVIEW_STAGES[p.reviewStage].label + ' aşamasında' : 'yeni'}
                      </span>
                      <button onClick={() => startSession(t)} style={{
                        background: accent, color: '#fff', border: 'none', borderRadius: '8px',
                        padding: '8px 16px', fontSize: '13px', cursor: 'pointer', fontFamily: 'var(--font-display)', fontWeight: 600,
                      }}>Başla →</button>
                    </div>
                  </div>
                  <div style={{ padding: '10px 18px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                    {DRILL_STAGE_ORDER.map(s => {
                      const hasItems = (t.stages[s.key] || []).length > 0
                      return (
                        <span key={s.key} style={{
                          fontSize: '10px', fontFamily: 'var(--font-mono)', padding: '2px 8px', borderRadius: '4px',
                          background: hasItems ? accentSoft : 'var(--secondary)',
                          color: hasItems ? accent : 'var(--muted-foreground)',
                          fontWeight: 500,
                        }}>{s.name}</span>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    )
  }

  // P alanı: mevcut yapı korunuyor (konu ekle, JSON aktar dahil)
  return (
    <div className="anim-slide-down" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      <BackBtn onClick={onBack} label="Unit" />
      <div>
        <h2 style={{ fontFamily: 'var(--font-display)', fontSize: '26px', fontWeight: 700, margin: '0 0 6px' }}>Drill</h2>
        <p style={{ margin: 0, fontSize: '14px', color: 'var(--muted-foreground)' }}>Bildiğin yapıları örtük belleğe oturtmak için — yeni bilgi öğretmez, üretimi otomatikleştirir.</p>
      </div>

      {topics.length === 0 && (
        <div style={{ fontSize: '13px', color: 'var(--muted-foreground)' }}>Henüz konu yok. Aşağıdan ekleyebilirsin.</div>
      )}

      {(() => {
        const now = Date.now()
        const dueTopics = topics.filter(t => { const p = progress[t.id]; return p && p.nextReview !== null && p.nextReview <= now })
        if (dueTopics.length === 0) return null
        return (
          <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px 18px' }}>
            <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '14px', fontWeight: 700, margin: '0 0 10px' }}>Bugün review'u gelenler</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {dueTopics.map(t => (
                <button key={t.id} onClick={() => startSession(t)} style={{
                  textAlign: 'left', background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: '10px',
                  padding: '12px 14px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 600 }}>{t.label}</div>
                    <div style={{ fontSize: '11px', color: 'var(--muted-foreground)', marginTop: '2px' }}>{t.target}</div>
                  </div>
                  <span style={{ fontSize: '11px', padding: '3px 9px', borderRadius: '999px', color: '#B45309', background: '#FEF3C7', whiteSpace: 'nowrap' }}>review zamanı</span>
                </button>
              ))}
            </div>
          </div>
        )
      })()}

      {topics.length > 0 && (
        <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '12px', padding: '16px 18px' }}>
          <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '14px', fontWeight: 700, margin: '0 0 10px' }}>Tüm konular</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {topics.map(t => {
              const p = progress[t.id]
              const now = Date.now()
              const due = p && p.nextReview !== null && p.nextReview <= now
              return (
                <button key={t.id} onClick={() => startSession(t)} style={{
                  textAlign: 'left', background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: '10px',
                  padding: '12px 14px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                }}>
                  <div>
                    <div style={{ fontSize: '13px', fontWeight: 600 }}>{t.label}</div>
                    <div style={{ fontSize: '11px', color: 'var(--muted-foreground)', marginTop: '2px' }}>
                      {t.target}{p?.nextReview ? ' · sonraki: ' + fmtDate(p.nextReview) : ''}
                    </div>
                  </div>
                  <span style={{
                    fontSize: '11px', padding: '3px 9px', borderRadius: '999px', whiteSpace: 'nowrap',
                    color: due ? '#B45309' : p ? '#047857' : accent,
                    background: due ? '#FEF3C7' : p ? '#D1FAE5' : accentSoft,
                  }}>
                    {due ? 'review zamanı' : p ? DRILL_REVIEW_STAGES[p.reviewStage].label + ' aşamasında' : 'yeni'}
                  </span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {/* ── Konu ekle ── */}
      <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: '12px', padding: '18px 20px' }}>
        <h3 style={{ fontFamily: 'var(--font-display)', fontSize: '15px', fontWeight: 700, margin: '0 0 10px' }}>Konu ekle</h3>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button onClick={() => { setAddPanel('import'); setImportStatus(null) }} style={{ background: accent, color: '#fff', border: 'none', borderRadius: '8px', padding: '8px 14px', fontSize: '13px', cursor: 'pointer' }}>Sheets CSV'den içe aktar</button>
          <button onClick={() => setAddPanel('manual')} style={{ background: 'none', border: '1px solid var(--border)', color: 'var(--foreground)', borderRadius: '8px', padding: '8px 14px', fontSize: '13px', cursor: 'pointer' }}>Tek konu elle gir</button>
        </div>

        {addPanel === 'import' && (
          <div style={{ marginTop: '14px' }}>
            <label style={{ display: 'block', fontSize: '12px', color: 'var(--muted-foreground)', margin: '0 0 4px' }}>Google Sheets "web'de yayınla → CSV" linki</label>
            <input type="url" value={csvUrl} onChange={e => setCsvUrl(e.target.value)} placeholder="https://docs.google.com/spreadsheets/d/e/.../pub?output=csv"
              style={{ width: '100%', border: '1px solid var(--border)', borderRadius: '8px', padding: '9px 10px', fontSize: '13px', background: 'var(--background)', color: 'var(--foreground)' }} />
            <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
              <button onClick={fetchCsv} style={{ background: accent, color: '#fff', border: 'none', borderRadius: '8px', padding: '8px 14px', fontSize: '13px', cursor: 'pointer' }}>Linkten çek</button>
            </div>
            <label style={{ display: 'block', fontSize: '12px', color: 'var(--muted-foreground)', margin: '12px 0 4px' }}>veya CSV'yi buraya yapıştır</label>
            <textarea value={csvPaste} onChange={e => setCsvPaste(e.target.value)} placeholder="topic_id,topic_label,target_structure,substitution_model,..."
              style={{ width: '100%', minHeight: '80px', border: '1px solid var(--border)', borderRadius: '8px', padding: '9px 10px', fontSize: '13px', background: 'var(--background)', color: 'var(--foreground)', fontFamily: 'inherit' }} />
            <div style={{ display: 'flex', gap: '8px', marginTop: '8px' }}>
              <button onClick={() => importCsvText(csvPaste)} style={{ background: accent, color: '#fff', border: 'none', borderRadius: '8px', padding: '8px 14px', fontSize: '13px', cursor: 'pointer' }}>Yapıştırılanı içe aktar</button>
              <button onClick={() => setAddPanel(null)} style={{ background: 'none', border: '1px solid var(--border)', color: 'var(--muted-foreground)', borderRadius: '8px', padding: '8px 14px', fontSize: '13px', cursor: 'pointer' }}>Vazgeç</button>
            </div>
            {importStatus && <div style={{ marginTop: '8px', fontSize: '12px', color: importStatus.kind === 'err' ? '#DC2626' : '#059669' }}>{importStatus.text}</div>}
            <div style={{ marginTop: '10px', fontSize: '11px', color: 'var(--muted-foreground)', lineHeight: 1.6 }}>
              Sütunlar: topic_id, topic_label, target_structure, substitution_model, substitution_cues, transformation_types, expansion_cues, cue_response_items, question_prompts, notes<br />
              Cevap gerektiren alanlarda format: <code>cue:beklenen cümle|cue2:beklenen cümle2</code> — question_prompts'ta beklenen cevap yok, sadece <code>soru1|soru2</code>.
            </div>
          </div>
        )}

        {addPanel === 'manual' && (
          <div style={{ marginTop: '14px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {[
              ['Konu başlığı', mLabel, setMLabel, 'Past Simple – affirmative'],
              ['Hedef yapı', mTarget, setMTarget, 'Past Simple'],
              ['Model cümle', mModel, setMModel, 'I went to the cinema yesterday.'],
            ].map(([lab, val, setter, ph]: any) => (
              <div key={lab}>
                <label style={{ display: 'block', fontSize: '12px', color: 'var(--muted-foreground)', margin: '0 0 4px' }}>{lab}</label>
                <input type="text" value={val} onChange={e => setter(e.target.value)} placeholder={ph}
                  style={{ width: '100%', border: '1px solid var(--border)', borderRadius: '8px', padding: '9px 10px', fontSize: '13px', background: 'var(--background)', color: 'var(--foreground)' }} />
              </div>
            ))}
            {[
              ['Substitution cues (cue:beklenen cümle|...)', mSub, setMSub, 'museum:I went to the museum yesterday.|park:I went to the park yesterday.'],
              ['Transformation (tip:beklenen cümle|...)', mTrans, setMTrans, "negative:I didn't go to the cinema yesterday.|question:Did you go to the cinema yesterday?"],
              ['Expansion cues (cue:beklenen cümle|...)', mExp, setMExp, 'yesterday:I went to the cinema yesterday.|with my sister:I went to the cinema yesterday with my sister.'],
              ['Cue-response (cue:beklenen cümle|...)', mCr, setMCr, 'yesterday/cinema:I went to the cinema yesterday.|last weekend/sister:I visited my sister last weekend.'],
              ['Serbest üretim soruları (soru|soru|...)', mQ, setMQ, 'What did you do yesterday?|Tell me about last weekend.'],
            ].map(([lab, val, setter, ph]: any) => (
              <div key={lab}>
                <label style={{ display: 'block', fontSize: '12px', color: 'var(--muted-foreground)', margin: '0 0 4px' }}>{lab}</label>
                <textarea value={val} onChange={e => setter(e.target.value)} placeholder={ph}
                  style={{ width: '100%', minHeight: '54px', border: '1px solid var(--border)', borderRadius: '8px', padding: '9px 10px', fontSize: '13px', background: 'var(--background)', color: 'var(--foreground)', fontFamily: 'inherit' }} />
              </div>
            ))}
            <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
              <button onClick={saveManualTopic} style={{ background: accent, color: '#fff', border: 'none', borderRadius: '8px', padding: '8px 14px', fontSize: '13px', cursor: 'pointer' }}>Kaydet</button>
              <button onClick={() => setAddPanel(null)} style={{ background: 'none', border: '1px solid var(--border)', color: 'var(--muted-foreground)', borderRadius: '8px', padding: '8px 14px', fontSize: '13px', cursor: 'pointer' }}>Vazgeç</button>
            </div>
          </div>
        )}
      </div>

    </div>
  )
}

// ─── Çocuk Paneli (ChildDashboard) ─────────────────────────────────────────────
// Ömür ve Öztuğ için ayrı panel, kendi çocuk temasıyla. Level/dashboard/modül
// makinesinden bağımsız. Ana ekran, konular (Units'te seviyesi "Çocuk" olan
// satırlar), konunun içindeki kartlar ve Hikâye KidsTopics.tsx'te; burada
// yalnızca My Brain ve Memory tam sayfaları var.
// Çocuk panelinin My Brain'i: veritabanındaki beyin. Çocuk kendi beynini okur; öğretmen
// paneli önizlerken bu paneli kullanan öğrencinin (alanı açık olan hesap) beyni gösterilir.
async function loadChildBrain(accountId: string, childArea: AreaId, asTeacher: boolean): Promise<MemoryItem[]> {
  if (!asTeacher) return fetchBrain(accountId)
  const owner = (await listBrainPeople()).find(p => p.areas.includes(childArea))
  return owner ? fetchBrain(owner.id) : []
}

// Çocuk ekranlarının sitedeki ortak parçaları kullanması için (ipucu, cevap kontrolü, yazı biçimi)
const KIDS_DEPS: KidsDeps = { renderInline: renderInlineMarkup, answerHint, showExpected: formatExpectedForDisplay }

// Maskot / hediyeler sayfaları: sütun adları Excel'deki başlıklar
function parseKidsMascotRows(rows: Record<string, string>[]): KMascotRow[] {
  const num = (v: string | undefined, d: number) => { const n = parseFloat((v ?? '').replace(',', '.').replace('%', '')); return Number.isFinite(n) ? n : d }
  return rows.filter(r => (r.cocuk ?? '').trim()).map((r, i) => ({
    cocuk: r.cocuk.trim(), sira: num(r.sira, i + 1), evre: (r.evre ?? '').trim(), hal: (r.hal ?? '').trim(), kiyafet: (r.kiyafet ?? '').trim(),
    kupa: num(r.kupa_esigi, 0), boyut: num(r.boyut, 100), gorsel: (r.gorsel ?? '').trim(), ad: (r.ad ?? '').trim(),
    hava: (r.hava ?? '').trim(), mevsim: (r.mevsim ?? '').trim(),   // P47: boş / yağmur / kar · boş = tarihe göre
  }))
}
function parseKidsGiftRows(rows: Record<string, string>[]): KGiftRow[] {
  return rows.filter(r => (r.cocuk ?? '').trim() && ((r.ad ?? '').trim() || (r.ingilizce ?? '').trim())).map((r, i) => {
    const n = parseFloat(r.sira ?? '')
    return { cocuk: r.cocuk.trim(), sira: Number.isFinite(n) ? n : i + 1, ad: (r.ad ?? '').trim(), en: (r.ingilizce ?? '').trim(), gorsel: (r.gorsel ?? '').trim() }
  })
}
function useKidsSheet<T>(url: string, parse: (rows: Record<string, string>[]) => T[]): T[] | undefined {
  const [rows, setRows] = useState<T[] | undefined>(undefined)
  useEffect(() => {
    if (!url) return
    return loadCachedThenFresh(url, text => { const p = parse(parseCSV(text)); if (p.length > 0) setRows(p) }, { accept: looksLikeCsv })
  }, [url, parse])
  return rows
}

function ChildDashboard({ childName, childArea, unitTitles, onExit, account, memoryEnabled, topics }: { childName: string; childArea: 'child_omur' | 'child_oztug'; unitTitles: Record<string, string>; onExit: () => void; account: Account; memoryEnabled: boolean; topics: KidsTopic[] }) {
  const accountId = account.id
  // My Brain: veritabanından (ChildBrain.tsx). memoryEnabled kapalıysa öğretmen önizliyor.
  const brain = useChildBrain(() => loadChildBrain(accountId, childArea, !memoryEnabled))
  const [showBrain, setShowBrain] = useState(false)
  // Memory (Unutmama): yalnızca çocuğa atanmış kart varsa görünür.
  // Öğretmen paneli önizlerken kapalı (öğretmenin kendi kartları burada görünmesin).
  // Öğretmen önizlerken: kendi kartları yerine üç ÖRNEK kart (hiçbir yere yazılmaz)
  const realUnut = useUnutmama(accountId, memoryEnabled)
  const sampleUnut = useSampleUnutmama()
  const unut = memoryEnabled ? realUnut : sampleUnut
  const [scenario] = useState<KidsScenario>(() => (memoryEnabled ? 'start' : readKidsScenario()))
  const [childView] = useState<boolean>(() => (!memoryEnabled && readKidsChildView()))
  const mascotRows = useKidsSheet(KIDS_MASCOT_SHEET_CSV_URL, parseKidsMascotRows)
  const giftRows = useKidsSheet(KIDS_GIFTS_SHEET_CSV_URL, parseKidsGiftRows)
  const [showMemory, setShowMemory] = useState(false)
  const panelScroll = useRef(0)
  useActivityPlace(showBrain ? { card: 'brain', level: 'Çocuk', depth: 2 } : showMemory ? { card: 'memory', level: 'Çocuk', depth: 2 } : null)
  const backToPanel = () => requestAnimationFrame(() => { window.scrollTo(0, panelScroll.current); requestAnimationFrame(() => window.scrollTo(0, panelScroll.current)) })
  if (showBrain) {
    return <ChildBrainView childName={childName} data={brain.data} unitTitles={unitTitles} onBack={() => { setShowBrain(false); backToPanel() }} />
  }
  if (showMemory) {
    return (
      <div style={{ minHeight: '100vh', background: '#F8FAFC', padding: '18px 12px 40px', fontFamily: "'Inter', system-ui, sans-serif" }}>
        <div style={{ maxWidth: '620px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <button onClick={() => { setShowMemory(false); backToPanel() }} style={{
            alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: '6px',
            background: '#FFFFFF', border: '1px solid rgba(15,23,42,0.12)', borderRadius: '10px',
            padding: '8px 14px', fontSize: '14px', fontWeight: 600, color: '#0F172A', cursor: 'pointer',
          }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" /></svg>
            Panele dön
          </button>
          <UnutmamaView unut={unut} />
        </div>
      </div>
    )
  }
  return (
    <KidsArea
      childName={childName}
      childArea={childArea}
      account={account}
      topics={topics}
      deps={KIDS_DEPS}
      brainItems={brain.data.items}
      brainStatus={brain.data.status}
      unut={unut}
      showMemory={unut.status === 'ok' && unut.cards.length > 0}
      persist={memoryEnabled}
      scenario={scenario}
      childView={childView}
      key={scenario + (childView ? '-c' : '')}
      onBrain={() => { panelScroll.current = window.scrollY; brain.reload(); setShowBrain(true); window.scrollTo(0, 0) }}
      onMemory={() => { panelScroll.current = window.scrollY; setShowMemory(true); window.scrollTo(0, 0) }}
      onExit={onExit}
      homeScroll={panelScroll}
      mascotRows={mascotRows}
      giftRows={giftRows}
    />
  )
}

// ─── Kitaplık Paneli (LibraryPanel) ───────────────────────────────────────────
// Çocuk panelinden ayrı, kendi giriş kartı olan okuma paneli. Kitap listesi ve
// Okuyucu Reader.tsx'ten gelir. Öğretmen panelinden "Kitaplık" alanı açılan her
// hesap (öğrenci olsun olmasın) buraya girebilir; karşılama hesabın adıyla.
function LibraryPanel({ account, onExit }: { account: Account; onExit: () => void }) {
  const name = account.displayName.split(' ')[0] || account.displayName
  return <ChildReaderApp account={account} childName={name} group="cocuk" onExit={onExit} />
}

// ─── URL ile konum hafızası ─────────────────────────────────────────────────
// Refresh'te ve tarayıcının geri/ileri tuşlarında kaldığı yerde kalması için:
// mevcut ekran (seviye, görünüm, ünite, gramer sekmesi, soru) adres satırına
// yazılır; sayfa yeniden yüklendiğinde ya da geri/ileri tuşuna basıldığında
// buradan okunup ekran o hale geri getirilir.
// Öğrenci etkinliğinde ekranların kart adı (StudentActivity.tsx'teki ACTIVITY_CARDS ile aynı adlar)
const ACTIVITY_CARD: Record<View, string> = {
  dashboard: 'home', unit: 'unit', grammar: 'grammar', audio: 'audio', dictation: 'dictation', shadowing: 'shadowing',
  dictationAll: 'dictationAll', shadowingAll: 'shadowingAll', drill: 'drill', scene: 'scene', memory: 'brain', unutmama: 'memory', dialogue: 'dialogue',
}
const VALID_VIEWS: View[] = ['dashboard', 'unit', 'grammar', 'audio', 'dictation', 'shadowing', 'dictationAll', 'shadowingAll', 'drill', 'scene', 'memory', 'unutmama', 'dialogue']
function getUrlParam(name: string): string | null {
  try { return new URLSearchParams(window.location.search).get(name) } catch { return null }
}
function levelFromUrl(v: string | null): Level {
  return (v === 'A1' || v === 'A2' || v === 'B1' || v === 'B2' || v === 'P') ? v : 'A1'
}
function viewFromUrl(v: string | null): View {
  return (v && (VALID_VIEWS as string[]).includes(v)) ? (v as View) : 'dashboard'
}
function unitFromUrl(v: string | null): Unit | null {
  const id = v ? parseInt(v, 10) : NaN
  if (!Number.isFinite(id)) return null
  // Sadece id doluyoruz; selectedUnitLive bunu gerçek ünite listesiyle eşleştirip tamamlıyor.
  return { id, title: '', topic: '', grammar: '', completed: false, locked: false, progress: 0, dictationSentence: '', translation: '', transcript: '' } as Unit
}

// Ekranların "derinliği": geri dönüşte (derinlik azalırken) önceki kaydırma yeri geri yüklenir.
function screenDepth(v: View): number {
  if (v === 'dashboard') return 0
  if (v === 'unit' || v === 'memory' || v === 'unutmama') return 1
  return 2
}

export default function App() {
  const [level, setLevel] = useState<Level>(() => levelFromUrl(getUrlParam('lvl')))
  const [view, setView] = useState<View>(() => viewFromUrl(getUrlParam('view')))
  // Telefon (dar ekran): üst çubuk sıkışmasın diye daha dar düzen. Bilgisayarda değişmez.
  const [narrowNav, setNarrowNav] = useState(() => typeof window !== 'undefined' && window.innerWidth < 640)
  useEffect(() => {
    const fn = () => setNarrowNav(window.innerWidth < 640)
    window.addEventListener('resize', fn)
    return () => window.removeEventListener('resize', fn)
  }, [])
  const [selectedUnit, setSelectedUnit] = useState<Unit | null>(() => unitFromUrl(getUrlParam('u')))
  const [selectedQuestionIndex, setSelectedQuestionIndex] = useState<number | null>(() => {
    const v = getUrlParam('q')
    const n = v ? parseInt(v, 10) : NaN
    return Number.isFinite(n) ? n : null
  })
  const [selectedGrammarSlot, setSelectedGrammarSlot] = useState<number>(() => {
    const v = getUrlParam('gs')
    const n = v ? parseInt(v, 10) : NaN
    return Number.isFinite(n) && n > 0 ? n : 1
  })

  // Adres ↔ ekran senkronizasyonu. isRestoringFromUrl: geri/ileri tuşuyla
  // gelen bir değişiklikte adresi tekrar yazmamak için (sonsuz döngü olmasın).
  const isRestoringFromUrl = useRef(false)
  const didMountUrlSync = useRef(false)

  useEffect(() => {
    function onPopState() {
      isRestoringFromUrl.current = true
      setLevel(levelFromUrl(getUrlParam('lvl')))
      setView(viewFromUrl(getUrlParam('view')))
      setSelectedUnit(unitFromUrl(getUrlParam('u')))
      const q = getUrlParam('q')
      const qn = q ? parseInt(q, 10) : NaN
      setSelectedQuestionIndex(Number.isFinite(qn) ? qn : null)
      const gs = getUrlParam('gs')
      const gsn = gs ? parseInt(gs, 10) : NaN
      setSelectedGrammarSlot(Number.isFinite(gsn) && gsn > 0 ? gsn : 1)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    if (isRestoringFromUrl.current) { isRestoringFromUrl.current = false; return }
    const params = new URLSearchParams()
    params.set('lvl', level)
    params.set('view', view)
    if (selectedUnit) params.set('u', String(selectedUnit.id))
    if (view === 'grammar') params.set('gs', String(selectedGrammarSlot))
    if (selectedQuestionIndex !== null) params.set('q', String(selectedQuestionIndex))
    const newUrl = `${window.location.pathname}?${params.toString()}`
    if (!didMountUrlSync.current) {
      didMountUrlSync.current = true
      window.history.replaceState(null, '', newUrl)
    } else {
      window.history.pushState(null, '', newUrl)
    }
  }, [level, view, selectedUnit, selectedGrammarSlot, selectedQuestionIndex])

  // ── Geri dönüşte kaydırma yerini koru ──
  // Her ekranda ne kadar aşağı kaydırıldığı ekran bazında hatırlanır. Bir üst
  // ekrana geri dönüldüğünde (geri ok, breadcrumb, tarayıcı geri tuşu) o ekran
  // en son bırakıldığı kaydırma yerinde açılır. İleri girişlere dokunulmaz.
  const mainRef = useRef<HTMLElement>(null)
  const scrollPosRef = useRef<Record<string, number>>({})
  const prevScreenRef = useRef<{ key: string; depth: number } | null>(null)
  const screenKey = [level, view, selectedUnit?.id ?? '', view === 'grammar' ? selectedGrammarSlot : '', selectedQuestionIndex ?? ''].join('|')
  useLayoutEffect(() => {
    const depth = screenDepth(view)
    const prev = prevScreenRef.current
    prevScreenRef.current = { key: screenKey, depth }
    if (!prev || prev.key === screenKey) return undefined
    if (depth >= prev.depth) return undefined
    const target = scrollPosRef.current[screenKey]
    const el = mainRef.current
    if (!el || !target) return undefined
    el.scrollTop = target
    if (Math.abs(el.scrollTop - target) < 2) return undefined
    // İçerik (ör. Sheet'ten gelen liste) henüz tam yüklenmemiş olabilir — kısa süre tekrar dene.
    let tries = 0
    const t = window.setInterval(() => {
      tries++
      el.scrollTop = target
      if (Math.abs(el.scrollTop - target) < 2 || tries >= 30) window.clearInterval(t)
    }, 50)
    return () => window.clearInterval(t)
  }, [screenKey])

  // ── PWA yükleme: düğme ve rehber InstallButton.tsx'te ──

  // ── Hesap (Supabase girişi, bkz. auth.ts) ──
  // Telefonda kayıtlı oturum varsa önce onunla açılır, arka planda doğrulanır.
  const [account, setAccount] = useState<Account | null>(() => getCachedAccount())
  const [authChecked, setAuthChecked] = useState(false)
  const [showStudentAdmin, setShowStudentAdmin] = useState(false)
  useEffect(() => {
    let cancelled = false
    restoreSession().then(a => {
      if (cancelled) return
      setAccount(a)
      setAuthChecked(true)
    })
    // Eski Kişisel alan kilidinin tarayıcıda kalan izi temizlenir.
    try { localStorage.removeItem('nc_private_unlocked') } catch {}
    return () => { cancelled = true }
  }, [])
  const isTeacher = !!account && account.active && account.role === 'teacher'

  // ── Canlı Ders ──
  // Hangi canlı ders ekranının açık olduğu sekme boyunca hatırlanır; sayfa
  // yenilenince aynı ekrana dönülür.
  // Değer: 'teacher' ya da 'student:<ders kimliği>' (öğrenci katıldığı derste
  // kalır; ders bitince ekranında "Ders bitti" görür, kendisi çıkar).
  const liveStatus = useLiveStatus(account)
  const [liveView, setLiveView] = useState<string | null>(() => {
    try {
      const v = sessionStorage.getItem('nc_live_view')
      return v === 'teacher' || (v && v.startsWith('student:')) ? v : null
    } catch { return null }
  })
  function openLive(v: string | null) {
    setLiveView(v)
    try { if (v) sessionStorage.setItem('nc_live_view', v); else sessionStorage.removeItem('nc_live_view') } catch {}
  }
  const liveJoinedSession = liveView && liveView.startsWith('student:') ? liveView.slice(8) : null
  useEffect(() => {
    // Öğrenci artık bir sınıfta değilse canlı ders ekranı kapanır.
    if (liveJoinedSession && liveStatus.checked && !liveStatus.klass) openLive(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveJoinedSession, liveStatus.checked, liveStatus.klass])

  // ── Giriş ekranı profili (bkz. EntryScreen) ──
  // Hangi kartla çalışıldığı. Sekme açık kaldıkça hatırlanır; kartın bu hesaba
  // açık olup olmadığı her zaman hesabın alan listesinden kontrol edilir.
  const [entryProfile, setEntryProfile] = useState<EntryProfile | null>(() => {
    try {
      const v = sessionStorage.getItem(ENTRY_PROFILE_KEY)
      return (v === 'A1' || v === 'A2' || v === 'owner' || v === 'child_omur' || v === 'child_oztug' || v === 'library') ? v : null
    } catch { return null }
  })

  // Hesap değişirse ya da kart artık bu hesaba açık değilse kart ekranına dön.
  useEffect(() => {
    if (!entryProfile) return
    if (!account || !canUseArea(account, entryProfile)) {
      setEntryProfile(null)
      try { sessionStorage.removeItem(ENTRY_PROFILE_KEY) } catch {}
    }
  }, [account, entryProfile])

  function chooseProfile(p: 'A1' | 'A2' | 'child_omur' | 'child_oztug' | 'library') {
    if (!canUseArea(account, p)) return
    setEntryProfile(p)
    try { sessionStorage.setItem(ENTRY_PROFILE_KEY, p) } catch {}
    // Çocuk profilleri Level/dashboard makinesinden geçmiyor — ayrı bir
    // panel render ediliyor (bkz. ChildDashboard, App() içindeki dönüş).
    if (p === 'A1' || p === 'A2') {
      setLevel(p)
      setSelectedUnit(null)
    }
  }

  // Owner kartı: yalnızca öğretmen hesabına açık, ayrı şifre yok.
  function chooseOwner() {
    if (!canUseArea(account, 'owner')) return
    setEntryProfile('owner')
    try { sessionStorage.setItem(ENTRY_PROFILE_KEY, 'owner') } catch {}
    setLevel('P')
    setSelectedUnit(null)
  }

  // Grup içinden EntryScreen'e dönüş — profili ve sessionStorage'ı temizler.
  function handleExitToEntry() {
    setEntryProfile(null)
    try { sessionStorage.removeItem(ENTRY_PROFILE_KEY) } catch {}
    setSelectedUnit(null)
    setView('dashboard')
  }

  // Hesaptan tamamen çıkış — telefon artık hatırlamaz, giriş ekranı gelir.
  function handleLogout() {
    handleExitToEntry()
    openLive(null)
    clearLiveTeacherNav()
    setShowStudentAdmin(false)
    setAccount(null)
    signOut()
  }

  // Sheet-backed 100Q data. Starts null (meaning: "use the hardcoded fallback
  // below until the Sheet has loaded"), then fills in once the fetch succeeds.
  // If the fetch ever fails (offline, Sheet unpublished, etc.), we silently
  // keep the hardcoded fallback so the site never breaks.
  const [sheetQuestions, setSheetQuestions] = useState<QuestionItem[] | null>(null)

  // Tablolar: önce bu tarayıcıda kayıtlı son kopya hemen gösterilir, arkada
  // taze kopya indirilir; değişmişse ekran güncellenir (sheetCache.ts).
  // Taze kopya inmezse kayıtlı kopya, o da yoksa sabit yedek içerik kalır.
  useEffect(() => loadCachedThenFresh(QUESTIONS_SHEET_CSV_URL, text => {
    const parsed = rowsToQuestionChain(parseCSV(text))
    if (parsed.length > 0) setSheetQuestions(parsed)
  }, { accept: looksLikeCsv }), [])

  // ── Grammar Sheet ────────────────────────────────────────────────────────────
  const [grammarSheetData, setGrammarSheetData] = useState<Record<string, GrammarSlotMeta[]> | null>(null)

  useEffect(() => {
    if (!GRAMMAR_SHEET_CSV_URL) return
    return loadCachedThenFresh(GRAMMAR_SHEET_CSV_URL, text => {
      const rows = parseCSV(text)
      if (rows.length > 0) setGrammarSheetData(parseGrammarSheet(rows))
    }, { accept: looksLikeCsv })
  }, [])

  // ── Units Sheet: tüm seviyeler ünite listesi ────────────────────────────────
  const [unitsSheetData, setUnitsSheetData] = useState<UnitsSheetData | null>(null)
  // Taze kopya denemesi bitti mi? Bitmeden ve kayıtlı kopya da yokken ünite
  // listesi yerine "yükleniyor" görünür (eskiden bir an sabit liste görünüyordu).
  const [unitsSettled, setUnitsSettled] = useState(!UNITS_SHEET_CSV_URL)

  useEffect(() => {
    if (!UNITS_SHEET_CSV_URL) return
    return loadCachedThenFresh(UNITS_SHEET_CSV_URL, text => {
      const rows = parseCSV(text)
      if (rows.length > 0) setUnitsSheetData(parseUnitsSheet(rows))
    }, { accept: looksLikeCsv, onSettled: () => setUnitsSettled(true) })
  }, [])

  // ── Units Sheet'teki dictation_srt_url / shadowing_srt_url: her ünitenin altyazısını
  // çekip cümle-zaman listesine çeviriyor. Kişisel alanda zaten kanıtlanmış
  // olan parseSRT aynen kullanılıyor, sadece kaynak dosya yerine sheet'teki
  // link okunuyor.
  const [dictationSrtByUnit, setDictationSrtByUnit] = useState<Record<string, DictationSegment[]>>({})
  const [shadowingSrtByUnit, setShadowingSrtByUnit] = useState<Record<string, DictationSegment[]>>({})
  const [mediaSrtByUnit, setMediaSrtByUnit] = useState<Record<string, DictationSegment[]>>({})
  const [mediaTrSrtByUnit, setMediaTrSrtByUnit] = useState<Record<string, DictationSegment[]>>({})   // çocuk Sahne'sinin Türkçesi

  // Altyazılar eskiden tek tek, sırayla iniyordu (biri bitmeden öbürü başlamıyordu).
  // Artık önce kayıtlı kopyalar hemen kullanılır, taze kopyalar hep birlikte
  // (paralel) indirilir. Taze kopya inmezse kayıtlı kopya kalır.
  // Liste yalnızca altyazı adresleri değişince yeniden kurulur.
  const srtJobsKey = unitsSheetData
    ? JSON.stringify(Object.values(unitsSheetData.unitsByLevel).flat().map(r => [r.unit_id, r.dictation_srt_url || '', r.shadowing_srt_url || '', r.audio_video_srt_url || '', r.audio_video_srt_tr_url || '']))
    : ''
  useEffect(() => {
    if (!srtJobsKey) return
    const rows = JSON.parse(srtJobsKey) as [string, string, string, string, string][]
    type Kind = 0 | 1 | 2 | 3   // 0: dikte, 1: shadowing, 2: ses/video, 3: ses/video Türkçesi (çocuk Sahne'si)
    const jobs: { unitId: string; kind: Kind; url: string }[] = []
    for (const [unitId, d, sh, m, mtr] of rows) {
      if (d) jobs.push({ unitId, kind: 0, url: d })
      if (sh) jobs.push({ unitId, kind: 1, url: sh })
      if (m) jobs.push({ unitId, kind: 2, url: m })
      if (mtr) jobs.push({ unitId, kind: 3, url: mtr })
    }
    if (!jobs.length) return
    let cancelled = false

    function apply(texts: (string | null)[]) {
      const out: Record<string, DictationSegment[]>[] = [{}, {}, {}, {}]
      jobs.forEach((j, i) => { out[j.kind][j.unitId] = texts[i] != null ? parseSRT(texts[i] as string) : [] })
      setDictationSrtByUnit(out[0])
      setShadowingSrtByUnit(out[1])
      setMediaSrtByUnit(out[2])
      setMediaTrSrtByUnit(out[3])
    }

    ;(async () => {
      const cached = await Promise.all(jobs.map(j => readCachedText(j.url)))
      if (cancelled) return
      if (cached.some(t => t != null)) apply(cached)
      const fresh = await Promise.all(jobs.map(j => fetchFreshText(j.url).catch(() => null)))
      if (cancelled) return
      const merged = fresh.map((t, i) => (t != null && !/^\s*</.test(t) ? t : cached[i]))
      const changed = merged.some((t, i) => t !== cached[i])
      if (changed || !cached.some(t => t != null)) apply(merged)
      fresh.forEach((t, i) => { if (t != null && !/^\s*</.test(t) && t !== cached[i]) void writeCachedText(jobs[i].url, t) })
    })()

    return () => { cancelled = true }
  }, [srtJobsKey])

  // ── Drill Sheet: tüm seviyeler drill konuları ─────────────────────────────
  const [drillSheetData, setDrillSheetData] = useState<DrillSheetData | null>(null)

  useEffect(() => {
    if (!DRILL_SHEET_CSV_URL) return
    return loadCachedThenFresh(DRILL_SHEET_CSV_URL, text => {
      const rows = parseCSV(text)
      if (rows.length > 0) setDrillSheetData(parseDrillSheet(rows))
    }, { accept: looksLikeCsv })
  }, [])

  // ── My Brain: beyinler veritabanında (brainStore.ts) ──
  const [memoryStudentName, setMemoryStudentName] = useState<string | null>(null)
  const memoryEnabled = entryProfile === 'A1' || entryProfile === 'A2' || entryProfile === 'owner'
  // Unutmama: Owner kendi kartlarını, yetişkin öğrenciler kendilerine atanmış kartları görür.
  const studentUnut = !isTeacher && (entryProfile === 'A1' || entryProfile === 'A2')
  const unut = useUnutmama(account?.id ?? null, entryProfile === 'owner' || studentUnut, isTeacher)

  // Öğretmen için öğrenci hesapları (beyin listesi ve Kitaplık raporu)
  const [brainPeople, setBrainPeople] = useState<BrainPerson[] | null>(null)
  useEffect(() => {
    if (!memoryEnabled || !isTeacher) return
    listBrainPeople().then(setBrainPeople).catch(() => setBrainPeople([]))
  }, [memoryEnabled, isTeacher])

  // Kitap adları: My Brain'de kitap kodu (örn. K001) yerine kitabın adı yazsın
  const [bookTitles, setBookTitles] = useState<Record<string, string>>({})
  const wantsBookTitles = memoryEnabled || entryProfile === 'child_omur' || entryProfile === 'child_oztug'
  useEffect(() => {
    if (!wantsBookTitles) return
    loadContent()
      .then(c => { const t: Record<string, string> = {}; c.books.forEach(b => { if (b.code) t[b.code] = b.title || b.code }); setBookTitles(t) })
      .catch(() => { /* kod olarak görünür */ })
  }, [wantsBookTitles])

  // Bu girişte görülebilecek beyinler: öğrenci yalnızca kendi beynini görür. Öğretmen
  // Owner'da bir alanı açık her öğrenciyi (ardından kendi Unutmama beynini), A1/A2
  // önizlemesinde o alanın öğrencilerini görür.
  const visibleMemoryStudents: { id: string; name: string; library: boolean }[] = !memoryEnabled ? [] : !isTeacher
    ? (account ? [{ id: account.id, name: account.displayName, library: false }] : [])
    : [
        ...(brainPeople ?? [])
          .filter(p => (entryProfile === 'owner' ? p.areas.length > 0 : p.areas.includes(entryProfile as string)))
          .map(p => ({ id: p.id, name: p.name, library: p.areas.includes('library') })),
        ...(entryProfile === 'owner' && unut.status === 'ok' && unut.cards.length > 0
          ? [{ id: UNUT_BRAIN_ID, name: UNUTMAMA_STUDENT_NAME, library: false }]
          : []),
      ]
  const currentMemoryStudent = visibleMemoryStudents.find(s => s.name === memoryStudentName) ?? visibleMemoryStudents[0] ?? null
  const isUnutStudent = currentMemoryStudent?.id === UNUT_BRAIN_ID
  const currentBrainId = currentMemoryStudent && !isUnutStudent ? currentMemoryStudent.id : null

  const [memoryLoad, setMemoryLoad] = useState<{ id: string; status: 'loading' | 'ok' | 'error'; items: MemoryItem[] } | null>(null)
  const [brainTick, setBrainTick] = useState(0)
  useEffect(() => {
    if (!currentBrainId) return
    let cancelled = false
    setMemoryLoad(m => (m && m.id === currentBrainId ? m : { id: currentBrainId, status: 'loading', items: EMPTY_MEMORY_ITEMS }))
    fetchBrain(currentBrainId)
      .then(items => { if (!cancelled) setMemoryLoad({ id: currentBrainId, status: 'ok', items }) })
      .catch(() => {
        if (!cancelled) setMemoryLoad(m => (m && m.id === currentBrainId && m.status === 'ok' ? m : { id: currentBrainId, status: 'error', items: EMPTY_MEMORY_ITEMS }))
      })
    return () => { cancelled = true }
  }, [currentBrainId, brainTick])

  const memoryReady = !!memoryLoad && memoryLoad.id === currentBrainId
  const memoryStatus: 'loading' | 'ok' | 'error' = isUnutStudent ? unut.status : (memoryReady ? memoryLoad!.status : 'loading')
  const memoryItems: MemoryItem[] = isUnutStudent ? unut.memoryItems : (memoryReady ? memoryLoad!.items : EMPTY_MEMORY_ITEMS)
  // Öğretmen ekranındaki Kitaplık raporu: seçili öğrencinin Kitaplık'ı açıksa
  const reportAccount = entryProfile === 'owner' && currentMemoryStudent && !isUnutStudent && currentMemoryStudent.library ? currentMemoryStudent : null
  // Kitaplık raporundan "Beyne ekle": seçili öğrencinin beyninin en sonuna ekler, sonra beyni yeniden okur
  async function addToCurrentBrain(items: MemoryItem[]) {
    if (!currentBrainId) return
    await addBrainItems(currentBrainId, items)
    setBrainTick(t => t + 1)
  }
  const memoryCounts: Record<string, number> = {}
  memoryItems.forEach(it => { memoryCounts[it.unit] = (memoryCounts[it.unit] ?? 0) + 1 })
  const memoryUnitTitles: Record<string, string> = { ...bookTitles }
  if (unitsSheetData) {
    Object.values(unitsSheetData.unitsByLevel).flat().forEach(u => { if (u.unit_id && u.unit_title) memoryUnitTitles[u.unit_id] = u.unit_title })
  }

  // Öğrencinin Öğrenme sayfasındaki Drill bölümü için konu adları (konu kimliği → konu adı)
  const drillLabels = useMemo(() => {
    const out: Record<string, string> = {}
    if (drillSheetData) Object.values(drillSheetData).flat().forEach(t => { if (t.id && t.label) out[t.id] = t.label })
    return out
  }, [drillSheetData])

  // ── Scene Sheet: sahneler + karakterler ────────────────────────────
  // URL boşsa ya da fetch düşerse SceneView içindeki Tesla sahnesi kullanılır.
  const [sceneRows, setSceneRows] = useState<Scene[] | null>(null)
  const [characterRows, setCharacterRows] = useState<Record<string, SceneCharacter> | null>(null)

  useEffect(() => {
    if (!SCENE_SHEET_CSV_URL) return
    return loadCachedThenFresh(SCENE_SHEET_CSV_URL, text => {
      const parsed = parseSceneRows(parseCSV(text))
      if (parsed.length > 0) setSceneRows(parsed)
    }, { accept: looksLikeCsv })
  }, [])

  useEffect(() => {
    if (!SCENE_CHARACTERS_SHEET_CSV_URL) return
    return loadCachedThenFresh(SCENE_CHARACTERS_SHEET_CSV_URL, text => {
      const parsed = parseCharacterRows(parseCSV(text))
      if (Object.keys(parsed).length > 0) setCharacterRows(parsed)
    }, { accept: looksLikeCsv })
  }, [])

  const allScenes: Scene[] = sceneRows ?? FALLBACK_SCENE_DATA.scenes
  const allCharacters: Record<string, SceneCharacter> = characterRows ?? FALLBACK_SCENE_DATA.characters

  // Bir ünitenin sahneleri: sahne satırındaki 'unite' değeri ünitenin
  // unitId'si ya da başlığıyla eşleşiyorsa o üniteye aittir. Kilitli sahneler gizlenir.
  function scenesForUnit(u: Unit | null): Scene[] {
    if (!u) return []
    const keys = [u.unitId ?? '', u.title ?? ''].map(k => k.trim().toLowerCase()).filter(Boolean)
    return allScenes.filter(sc => !sc.locked && keys.includes(sc.unit.trim().toLowerCase()))
  }

  // Kilidi açık (FALSE) ama içeriği olmayan kartlar için: 'empty' → "İçerik henüz
  // eklenmedi", 'loading' → altyazı dosyası hâlâ indiriliyor, null → içerik var.
  // Yalnızca Units Sheet'ten gelen üniteler için geçerli.
  function moduleNotice(u: Unit | null, key: keyof typeof MODULE_META): 'empty' | 'loading' | null {
    if (!u || !u.fromSheet) return null
    const unitId = u.unitId ?? ''
    switch (key) {
      case 'audio':
        return u.mediaUrl ? null : 'empty'
      case 'dictation':
        if (u.freeSourceSelect) return null  // kişisel alan: ses/altyazı o an dosyadan seçilir
        if (!u.audioUrl || !u.hasDictationSrt) return 'empty'
        if (u.dictationSegments === undefined) return 'loading'
        return u.dictationSegments.length > 0 ? null : 'empty'
      case 'shadowing':
        if (u.freeSourceSelect) return null
        if ((u.shadowingClips?.length ?? 0) > 0) return null
        if (!u.shadowingAudioUrl || !u.hasShadowingSrt) return 'empty'
        if (u.shadowingSegments === undefined) return 'loading'
        return u.shadowingSegments.length > 0 ? null : 'empty'
      case 'grammar': {
        const slots = grammarSheetData?.[`${level}-${unitId}`] ?? []
        return slots.some(sl => sl.blocks.length > 0) ? null : 'empty'
      }
      case 'drill':
        return (drillSheetData?.[unitId] ?? []).length > 0 ? null : 'empty'
      case 'scene':
        return scenesForUnit(u).length > 0 ? null : 'empty'
    }
  }

  function noticeView(u: Unit, key: keyof typeof MODULE_META): React.ReactElement | null {
    const n = moduleNotice(u, key)
    if (!n) return null
    return <ModuleNoticeView unit={u} moduleKey={key} loading={n === 'loading'} onBack={() => setView('unit')} />
  }

  // Sheets'ten gelen veri varsa buildUnits'in hardcode listesini eziyoruz.
  // Yoksa (URL boş veya fetch başarısız) fallback liste görünür — site hiç kırılmaz.
  // A2 için özel durum: 100Q kartı her zaman hardcode'dan gelir, sheet'e dahil edilmez.
  // Sheet'ten gelen A2 listesi oluşturulduktan sonra 100Q kartı 2. pozisyona eklenir.
  function buildUnitsFromSheet(lv: Level, data: UnitsSheetData): ReturnType<typeof buildUnits> {
    const levelUnits = data.unitsByLevel[lv] ?? []
    const sheetUnits = levelUnits.map((u, i) => {
      const unitId = u.unit_id || `${lv}-U${String(i + 1).padStart(2, '0')}`
      // Kilitli kartlar öğrenciye hiç gösterilmez (hiddenModules). Kilit yalnızca Sheet'teki *_locked sütunlarından gelir.
      const lockFlags: Array<[NonNullable<Unit['hiddenModules']>[number], boolean]> = [
        ['grammar', u.grammar_locked], ['audio', u.audio_locked], ['dictation', u.dictation_locked],
        ['shadowing', u.shadowing_locked], ['drill', u.drill_locked], ['scene', u.scene_locked],
      ]
      const hiddenModules = lockFlags.filter(([, locked]) => locked).map(([key]) => key)
      return {
        id: i + 1,
        title: u.unit_title,
        topic: u.unit_topic,
        grammar: u.unit_grammar,
        completed: false,
        locked: u.unit_locked === 'true',
        progress: 0,
        dictationSentence: '',
        translation: '',
        transcript: '',
        fromSheet: true,
        hasDictationSrt: !!u.dictation_srt_url,
        hasShadowingSrt: !!u.shadowing_srt_url,
        audioUrl: u.dictation_audio_url || undefined,
        dictationSegments: dictationSrtByUnit[unitId] ?? undefined,
        shadowingAudioUrl: u.shadowing_audio_url || undefined,
        shadowingSegments: shadowingSrtByUnit[unitId] ?? undefined,
        mediaUrl: u.audio_video_url || undefined,
        shadowingClips: splitClipList(u.shadowing_clips),
        shadowingClipTexts: splitClipTexts(u.shadowing_texts),
        shadowingSpeech: u.shadowing_speech,
        dictationNamesShow: parseNameCell(u.dictation_goster),
        dictationNamesAsk: parseNameCell(u.dictation_sor),
        mediaSegments: mediaSrtByUnit[unitId] ?? undefined,
        unitLabel: `Unit ${i + 1}`,
        unitId,  // sheet'ten gelen gerçek unit_id — drillTopicsByUnit lookup için
        hiddenModules,
      }
    })

    // A2: 100Q kartını hardcode'dan al, 2. pozisyona (index 1) yerleştir,
    // sonraki kartların id'lerini kaydır.
    if (lv === 'A2') {
      const hardcoded100Q = buildUnits('A2').find(u => u.unitLabel === '100Q')
      if (hardcoded100Q) {
        const card100Q = { ...hardcoded100Q, id: 2 }
        return [
          sheetUnits[0],                                    // id:1 — ilk kart
          card100Q,                                         // id:2 — 100Q (hardcode)
          ...sheetUnits.slice(1).map(u => ({ ...u, id: u.id + 1 })), // id:3+ — geri kalanlar
        ]
      }
    }

    return sheetUnits
  }

  // ── Çocuk paneli konuları (bkz. KidsTopics.tsx) ──
  // Units tablosunda seviyesi "Çocuk" olan satırlar, "cocuk" sütununa göre o çocuğa
  // görünenler, tablodaki sırayla. İçerik A1/A2 ile aynı tablolardan: Grammar
  // tablosu (seviye Çocuk + ünite kimliği), Drill tablosu (ünite kimliği), Units'teki
  // ses/altyazı/video sütunları ve *_locked kart kilitleri.
  function buildKidsTopics(area: 'child_omur' | 'child_oztug'): KidsTopic[] {
    if (!unitsSheetData) return []
    const who = area === 'child_omur' ? 'omur' : 'oztug'
    const rows = Object.entries(unitsSheetData.unitsByLevel)
      .filter(([lv]) => normTr(lv) === 'cocuk')
      .flatMap(([, r]) => r)
      .filter(r => { const c = normTr(r.cocuk); return !c || c.includes('ikisi') || c.includes('hepsi') || c.includes(who) })
    const today = new Date(); today.setHours(0, 0, 0, 0)
    const DAY = 86400000
    const STAGE_TEXT: Record<'substitution' | 'transformation' | 'expansion' | 'cue_response', string> = {
      substitution: 'Örnekteki gibi yaz', transformation: 'Cümleyi değiştirerek yaz', expansion: 'Cümleyi büyüterek yaz', cue_response: 'Bunu İngilizce yaz',
    }
    const state = (locked: boolean, has: boolean, loading = false): KState => (locked ? 'locked' : loading ? 'loading' : has ? 'ok' : 'empty')
    return rows.map((r, i) => {
      const id = r.unit_id
      const gKey = grammarSheetData ? Object.keys(grammarSheetData).find(k => k.endsWith('-' + id) && normTr(k.slice(0, -(id.length + 1))) === 'cocuk') : undefined
      const slots = (gKey && grammarSheetData ? grammarSheetData[gKey] : []).filter(sl => sl.blocks.length > 0).map(sl => ({ slot: sl.slot, label: sl.label, blocks: sl.blocks }))
      const dSegs = dictationSrtByUnit[id]
      const shSegs = shadowingSrtByUnit[id]
      const clips = splitClipList(r.shadowing_clips)
      const clipTexts = splitClipTexts(r.shadowing_texts)
      const clean = (a: DictationSegment[] | undefined) => (a ?? []).filter(x => x.text.trim() && x.end > x.start)
      // cue_response maddeleri ayrı Çeviri kartına gider (30 Kasım), Drill'den çıkar
      const drillItems: KDrillItem[] = []
      const translateItems: KDrillItem[] = []
      for (const t of drillSheetData?.[id] ?? []) {
        for (const stage of ['substitution', 'transformation', 'expansion', 'cue_response'] as const) {
          let model: string | undefined
          for (const it of t.stages[stage]) {
            if (it.isMarker) { model = it.modelOverride; continue }
            if (!it.expected) continue
            const into = stage === 'cue_response' ? translateItems : drillItems
            into.push({ topicId: t.id, topicLabel: t.label, instruction: t.hints?.[stage] || STAGE_TEXT[stage], model, cue: it.cue, expected: it.expected, speech: !!t.speech?.includes(stage), tip: stage === 'cue_response' ? t.target || undefined : undefined })
          }
        }
      }
      // Hızlı tur (secmeli_items) ve Çeviri şaşırtmacaları (ceviri_sasirtma) – 1 Aralık
      const choiceItems = (drillSheetData?.[id] ?? []).flatMap(t => parseKidsChoices(t.kidsChoice))
      const distract = (drillSheetData?.[id] ?? []).flatMap(t => (t.kidsDistract ?? '').split(',').map(x => x.trim()).filter(Boolean))
      const fullN = parseInt(r.dictation_tam, 10)
      const date = parseKidsDate(r.tarih)
      const dictWanted = !!r.dictation_audio_url && !!r.dictation_srt_url
      const shWanted = clips.length === 0 && !!r.shadowing_audio_url && !!r.shadowing_srt_url
      return {
        id,
        index: i,
        title: r.unit_title || id,
        subtitle: r.unit_topic,
        icon: r.simge || '⭐',
        color: kidsColor(r.renk, i),
        isNew: date !== null && date <= today.getTime() && today.getTime() - date < 14 * DAY,
        date,
        locked: r.unit_locked === 'true',
        bookCode: r.kitap_kodu.toUpperCase(),
        approval: cellWordIs(r.onay, YES_WORDS) || normTr(r.onay) === 'tamam' ? 'tamam' : '',
        grammar: { state: state(r.grammar_locked, slots.length > 0), slots },
        listen: { state: state(r.audio_locked, !!r.audio_video_url), url: r.audio_video_url, segments: kidsSceneSegs(clean(mediaSrtByUnit[id]), clean(mediaTrSrtByUnit[id]), r.sahne_kelimeler, r.sahne_gorseller) },
        dictation: { state: state(r.dictation_locked, clean(dSegs).length > 0, dictWanted && dSegs === undefined), url: r.dictation_audio_url, segments: clean(dSegs), namesShow: parseNameCell(r.dictation_goster), namesAsk: parseNameCell(r.dictation_sor), gaps: r.dictation_bosluk.split(/[,;]+/).map(x => x.trim()).filter(Boolean), fullN: Number.isFinite(fullN) && fullN >= 0 ? fullN : undefined },
        shadowing: clips.length > 0
          ? { state: state(r.shadowing_locked, true), url: '', segments: clips.map((_, k) => ({ start: 0, end: 0, text: clipTexts[k] ?? '' })), clips, speech: r.shadowing_speech }
          : { state: state(r.shadowing_locked, clean(shSegs).length > 0, shWanted && shSegs === undefined), url: r.shadowing_audio_url, segments: clean(shSegs), clips: [], speech: r.shadowing_speech },
        drill: { state: state(r.drill_locked, drillItems.length > 0 || choiceItems.length > 0), items: drillItems, choices: choiceItems },
        translate: { state: state(r.drill_locked, translateItems.length > 0), items: translateItems, distract },   // kilidi Drill'inkiyle aynı
      }
    })
  }

  const units = (() => {
    const sheetLevelUnits = unitsSheetData?.unitsByLevel[level]
    if (unitsSheetData && sheetLevelUnits && sheetLevelUnits.length > 0) {
      return withFreeModule(level, withDialogues(level, buildUnitsFromSheet(level, unitsSheetData).map(u =>
        (u.unitLabel === '100Q' && sheetQuestions) ? { ...u, questionChain: sheetQuestions } : u
      )))
    }
    const base = buildUnits(level)
    return withFreeModule(level, withDialogues(level, base.map(u =>
      (u.unitLabel === '100Q' && sheetQuestions) ? { ...u, questionChain: sheetQuestions } : u
    )))
  })()

  const selectedUnitLive = selectedUnit ? units.find(u => u.id === selectedUnit.id) ?? selectedUnit : null
  const selectedQuestion = selectedUnitLive?.questionChain && selectedQuestionIndex !== null
    ? selectedUnitLive.questionChain[selectedQuestionIndex]
    : undefined

  function goUnit(u: Unit) { setSelectedUnit(u); setSelectedQuestionIndex(null); setView('unit') }
  function goModule(m: keyof typeof MODULE_META) { setSelectedQuestionIndex(null); setView(m as View) }
  function goGrammar(slot: number) { setSelectedGrammarSlot(slot); setSelectedQuestionIndex(null); setView('grammar') }
  function goQuestion(i: number) { setSelectedQuestionIndex(i); setView('grammar') }
  function goDialogue(i: number) { setSelectedQuestionIndex(i); setView('dialogue') }
  function goDictationAll() { setSelectedQuestionIndex(null); setView('dictationAll') }
  function goShadowingAll() { setSelectedQuestionIndex(null); setView('shadowingAll') }
  function goDrill() { setSelectedQuestionIndex(null); setView('drill') }
  function goScene() { setSelectedQuestionIndex(null); setView('scene') }
  function goMemory() { setSelectedUnit(null); setSelectedQuestionIndex(null); setView('memory') }
  function goUnutmama() { setSelectedUnit(null); setSelectedQuestionIndex(null); setView('unutmama') }
  function goHome() { setView('dashboard'); setSelectedUnit(null); setSelectedQuestionIndex(null) }

  // Owner → her tab açık.
  // Diğer profiller → sadece kendi level'ları açık, geri kalanı kilitli görünür.
  // Yeni kullanıcı/level eklenince bu map'e satır eklenir — yapı hazır.
  const PROFILE_ALLOWED_LEVELS: Record<string, Level[]> = {
    A1:    ['A1'],
    A2:    ['A2'],
    // İleride: B1: ['B1'], B2: ['B2'] gibi genişletilir
  }
  // Öğretmen → her sekme açık. Öğrenci → hesabının alan listesindeki
  // gruplar (A1/A2) açık; B1, B2 ve Kişisel (P) kilitli görünür.
  function isTabAvailable(l: Level): boolean {
    if (!entryProfile || !account) return false
    if (isTeacher) return true
    if (l === 'P') return canUseArea(account, 'owner')
    if (l === 'A1' || l === 'A2') return canUseArea(account, l)
    return false
  }

  // Adres çubuğundan (elle yazılıp sayfa yenilenerek, ya da geri/ileri
  // tuşuyla) profile kapalı bir seviyeye girilmiş olabilir — tab bar'daki
  // tıklama bunu zaten engelliyor ama URL o kontrolü atlayabiliyor. Böyle bir
  // durum tespit edilirse profili kendi seviyesine ve dashboard'a geri döndür.
  useEffect(() => {
    if (!entryProfile || entryProfile === 'owner' || entryProfile === 'child_omur' || entryProfile === 'child_oztug' || entryProfile === 'library') return
    if (isTabAvailable(level)) return
    const fallback = PROFILE_ALLOWED_LEVELS[entryProfile]?.[0] ?? 'A1'
    setLevel(fallback)
    setView('dashboard')
    setSelectedUnit(null)
    setSelectedQuestionIndex(null)
  }, [entryProfile, level, account])

  const breadcrumbs = [
    { label: LEVEL_META[level].code, onClick: () => { setView('dashboard'); setSelectedUnit(null) } },
    ...(selectedUnitLive ? [{ label: selectedUnitLive.unitLabel ?? `Unit ${selectedUnitLive.id}`, onClick: () => { setView('unit'); setSelectedQuestionIndex(null) } }] : []),
    ...(view !== 'dashboard' && view !== 'unit' ? [{ label: view === 'dictationAll' ? 'Dictation All' : view === 'shadowingAll' ? 'Shadowing All' : view === 'drill' ? 'Drill' : view === 'scene' ? 'Scene' : view === 'memory' ? 'My Brain' : view === 'unutmama' ? 'Memory' : view === 'dialogue' ? (selectedUnitLive?.dialogueChain?.[selectedQuestionIndex ?? -1]?.title ?? 'Dialogue') : (selectedQuestion?.label ?? MODULE_META[view as keyof typeof MODULE_META]?.label) }] : []),
  ]

  // ── Öğrenci etkinliği (activityStore.ts) ──
  // Yalnızca öğrenci hesabında çalışır; öğretmen hesabı ve önizlemeleri kaydedilmez.
  const activityUnit = selectedUnitLive ? (selectedUnitLive.unitId ?? `${level}-U${String(selectedUnitLive.id).padStart(2, '0')}`) : ''
  useActivityTracker(account && account.active && account.role === 'student' ? account.id : null)
  useActivityPlace(!account ? null
    : liveJoinedSession ? { card: 'live' }
    : !entryProfile ? { card: 'entry' }
    : entryProfile === 'child_omur' || entryProfile === 'child_oztug' ? { card: 'kids', level: 'Çocuk' }
    : entryProfile === 'library' ? { card: 'library', level: 'Kitaplık' }
    : {
        card: ACTIVITY_CARD[view] ?? view,
        level,
        unit: view === 'dashboard' || view === 'memory' || view === 'unutmama' ? '' : activityUnit,
      })

  // Giriş yapılmamış: telefonda kayıtlı oturum kontrol edilirken kısa bir
  // bekleme ekranı, ardından giriş ekranı.
  if (!account) {
    if (!authChecked) {
      return <div style={{ minHeight: '100vh', background: '#0F0B1E' }} />
    }
    return (
      <>
        <LoginScreen onSignedIn={a => { setAccount(a); setAuthChecked(true) }} />
      </>
    )
  }

  if (liveView === 'teacher' && isTeacher) {
    return <LiveTeacher onExit={() => { openLive(null); clearLiveTeacherNav() }} />
  }
  if (liveJoinedSession && !isTeacher && liveStatus.klass) {
    return <LiveStudentScreen key={liveJoinedSession} account={account} klass={liveStatus.klass} sessionId={liveJoinedSession} onExit={() => openLive(null)} />
  }
  const joinLive = () => { if (liveStatus.sessionId) openLive('student:' + liveStatus.sessionId) }
  // Ders başlayınca öğrencinin her ekranında beliren şerit.
  const liveBanner = !isTeacher && liveStatus.sessionId && !liveJoinedSession
    ? <LiveBanner onJoin={joinLive} />
    : null

  if (showStudentAdmin && isTeacher) {
    return <StudentAdmin onClose={() => setShowStudentAdmin(false)} unitTitles={memoryUnitTitles} drillLabels={drillLabels} />
  }

  // Yalnızca canlı derse katılan (başka alanı açık olmayan) öğrenci: sade ekran.
  const ENTRY_AREAS: AreaId[] = ['A1', 'A2', 'child_omur', 'child_oztug', 'library', 'owner']
  if (!isTeacher && !entryProfile && !ENTRY_AREAS.some(a => canUseArea(account, a))) {
    return (
      <>
        <LiveOnlyHome account={account} status={liveStatus} onJoin={joinLive} onLogout={handleLogout} />
      </>
    )
  }

  if (!entryProfile) {
    return (
      <>
        <EntryScreen
          onPickProfile={chooseProfile}
          onPickOwner={chooseOwner}
          canUse={area => canUseArea(account, area)}
          greetingName={account.displayName.split(' ')[0]}
          isTeacher={isTeacher}
          onLogout={handleLogout}
          onAdmin={() => setShowStudentAdmin(true)}
          live={isTeacher ? 'teacher' : !liveStatus.klass ? 'none' : liveStatus.sessionId ? 'active' : 'idle'}
          onLive={() => { if (isTeacher) openLive('teacher'); else joinLive() }}
        />
        {liveBanner}
      </>
    )
  }

  if (entryProfile === 'child_omur' || entryProfile === 'child_oztug') {
    return (
      <>
        <ChildDashboard
          childName={entryProfile === 'child_omur' ? 'Ömür' : 'Öztuğ'}
          childArea={entryProfile}
          unitTitles={memoryUnitTitles}
          onExit={handleExitToEntry}
          account={account}
          memoryEnabled={!isTeacher}
          topics={buildKidsTopics(entryProfile)}
        />
        {liveBanner}
      </>
    )
  }

  if (entryProfile === 'library') {
    return (
      <>
        <LibraryPanel account={account} onExit={handleExitToEntry} />
        {liveBanner}
      </>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      {liveBanner}

      {/* ── Nav ── */}
      <header style={{
        flexShrink: 0,
        background: '#fff',
        borderBottom: '1px solid var(--border)',
        boxShadow: '0 1px 4px rgba(15,23,42,0.06)',
        zIndex: 20,
      }}>
        {/* Top bar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: narrowNav ? '0 14px' : '0 28px', height: '58px', ...(narrowNav ? { gap: '10px' } : {}) }}>
          <button onClick={goHome} aria-label="Ana sayfa" style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'none', border: 'none', padding: 0, cursor: 'pointer', flexShrink: 0 }}>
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
            {!narrowNav && (
              <span style={{ fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--foreground)' }}>
                Neuro<span style={{ color: 'var(--primary)' }}>cosmos</span>
              </span>
            )}
          </button>

          {/* Breadcrumb */}
          {/* Telefonda yol kalan boşluğa sığar: önce ortadaki ünite adı "…" ile kısalır,
              bulunulan bölümün adı mümkün olduğunca tam kalır. */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', ...(narrowNav ? { flex: 1, minWidth: 0, justifyContent: 'center', overflow: 'hidden' } : {}) }}>
            {breadcrumbs.map((b, i) => {
              const isLast = i === breadcrumbs.length - 1
              return (
                <span key={i} style={{ display: 'flex', alignItems: 'center', gap: '6px', ...(narrowNav ? { minWidth: 0, flexShrink: isLast || i === 0 ? 0 : 1, ...(isLast ? { maxWidth: '48%' } : {}) } : {}) }}>
                  {i > 0 && <span style={{ color: 'var(--muted-foreground)', fontSize: '12px', flexShrink: 0 }}>/</span>}
                  <button onClick={b.onClick} disabled={!b.onClick || isLast} title={narrowNav ? String(b.label) : undefined} style={{
                    background: 'none', border: 'none', cursor: b.onClick && !isLast ? 'pointer' : 'default',
                    fontSize: '13px', fontWeight: isLast ? 600 : 400,
                    color: isLast ? 'var(--foreground)' : 'var(--primary)',
                    padding: '0',
                    ...(narrowNav ? { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0, maxWidth: '100%' } : {}),
                  }}>{b.label}</button>
                </span>
              )
            })}
          </div>

          {/* User */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <InstallButton variant="auto" roundBg="#EEF2FF" roundFg="#4F46E5" />
            {isTeacher && (
              <button onClick={() => setShowStudentAdmin(true)} title="Öğrencileri yönet" aria-label="Öğrencileri yönet" style={{
                background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: '7px',
                padding: '7px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
              }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              </button>
            )}
            <button onClick={handleExitToEntry} title="Profili değiştir" style={{
              background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: '7px',
              padding: '7px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
            }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <path d="M16 17l5-5-5-5" />
                <path d="M21 12H9" />
              </svg>
            </button>
          </div>
        </div>

        {/* Level tabs — only on dashboard */}
        {view === 'dashboard' && (
          <div style={{ display: 'flex', gap: '0', borderTop: '1px solid var(--border)', padding: narrowNav ? '0 6px' : '0 28px', ...(narrowNav ? { overflowX: 'auto', scrollbarWidth: 'none' } : {}) }}>
            {LEVELS.map(l => {
              const meta = LEVEL_META[l]
              // Kilit/erişim artık statik meta.disabled yerine giriş profiline göre:
              // owner → hepsi açık. A1/A2 profili → sadece kendi grubu açık,
              // geri kalanı (diğer grup + B1 + B2 + P) görünür ama kilitli.
              const available = isTabAvailable(l)
              const looksLocked = !available
              return (
                <button
                  key={l}
                  onClick={() => {
                    if (!available) return
                    setLevel(l); setSelectedUnit(null)
                  }}
                  disabled={!available}
                  style={{
                    padding: narrowNav ? '10px 12px' : '10px 24px', background: 'none', border: 'none',
                    ...(narrowNav ? { whiteSpace: 'nowrap', flexShrink: 0 } : {}),
                    borderBottom: `2.5px solid ${level === l && !looksLocked ? 'var(--primary)' : 'transparent'}`,
                    color: looksLocked ? 'var(--muted-foreground)' : (level === l ? 'var(--primary)' : 'var(--muted-foreground)'),
                    opacity: looksLocked ? 0.5 : 1,
                    fontFamily: 'var(--font-display)', fontSize: '14px', fontWeight: level === l && !looksLocked ? 700 : 500,
                    cursor: looksLocked ? 'not-allowed' : 'pointer', transition: 'all 0.15s', display: 'flex', alignItems: 'center', gap: '8px',
                    marginBottom: '-1px',
                  }}
                >
                  <span style={{
                    fontFamily: 'var(--font-mono)', fontSize: '13px', fontWeight: 700,
                  }}>{meta.code}{looksLocked && ' 🔒'}</span>
                  {/* Telefonda yalnızca seçili sekmenin açıklaması yazar. */}
                  {(!narrowNav || (level === l && !looksLocked)) && <span style={{
                    fontSize: '11px', color: level === l && !looksLocked ? meta.color : 'var(--muted-foreground)',
                    background: level === l && !looksLocked ? `${meta.color}18` : 'transparent',
                    padding: '1px 6px', borderRadius: '4px',
                  }}>{meta.label}</span>}
                </button>
              )
            })}
          </div>
        )}
      </header>

      {/* ── Main content ── */}
      <main
        ref={mainRef}
        onScroll={e => { scrollPosRef.current[screenKey] = e.currentTarget.scrollTop }}
        style={{ flex: 1, overflowY: 'auto', padding: '32px 28px 48px' }}
      >
        {view === 'dashboard' && (
          <DashboardView
            level={level}
            units={units}
            loading={!unitsSheetData && !unitsSettled}
            onSelectUnit={goUnit}
            onMemory={currentMemoryStudent ? goMemory : undefined}
            memoryCounts={memoryCounts}
            unutmama={(level === 'P' && entryProfile === 'owner') || (studentUnut && unut.status === 'ok' && unut.cards.length > 0) ? { status: unut.status, due: unut.dueCount, onClick: goUnutmama } : undefined}
          />
        )}
        {view === 'unit' && selectedUnitLive && (
          <UnitDetailView
            unit={selectedUnitLive}
            level={level}
            onBack={() => { setView('dashboard'); setSelectedUnit(null) }}
            onModule={goModule}
            onGrammar={goGrammar}
            onQuestion={goQuestion}
            onDialogue={goDialogue}
            onDictationAll={goDictationAll}
            onShadowingAll={goShadowingAll}
            onDrill={goDrill}
            onScene={goScene}
            memoryItems={selectedUnitLive.unitId ? memoryItems.filter(m => m.unit === selectedUnitLive.unitId) : undefined}
            grammarSlots={(() => {
              if (!grammarSheetData) return null
              const unitId = selectedUnitLive.unitId ?? `${level}-U${String(selectedUnitLive.id).padStart(2, '0')}`
              const unitKey = `${level}-${unitId}`
              return grammarSheetData[unitKey] ?? null
            })()}
          />
        )}
        {view === 'memory' && (
          <div className="anim-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <BackBtn onClick={goHome} label="Dashboard" />
            {currentMemoryStudent ? (
              <Suspense fallback={<p style={{ margin: 0, fontSize: '14px', color: 'var(--muted-foreground)' }}>Loading…</p>}>
                <MemoryBrain
                  students={visibleMemoryStudents.map(s => s.name)}
                  studentName={currentMemoryStudent.name}
                  onSelectStudent={setMemoryStudentName}
                  items={memoryItems}
                  skipped={0}
                  showDiagnostics={entryProfile === 'owner'}
                  status={memoryStatus}
                  unitTitles={memoryUnitTitles}
                />
                {reportAccount && currentMemoryStudent && (
                  <KitaplikReport
                    studentName={currentMemoryStudent.name}
                    studentId={reportAccount.id}
                    brainItems={memoryItems}
                    onAdd={addToCurrentBrain}
                  />
                )}
              </Suspense>
            ) : (
              <p style={{ margin: 0, fontSize: '14px', color: 'var(--muted-foreground)' }}>
                {isTeacher && brainPeople === null ? 'Loading…' : 'No memory to show yet.'}
              </p>
            )}
          </div>
        )}
        {view === 'unutmama' && (entryProfile === 'owner' || studentUnut) && (
          <div className="anim-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <BackBtn onClick={goHome} label="Dashboard" />
            <UnutmamaView unut={unut} />
          </div>
        )}
        {view === 'dialogue' && selectedUnitLive && (() => {
          const d = selectedUnitLive.dialogueChain?.[selectedQuestionIndex ?? -1]
          return d ? <DialogueView item={d} onBack={() => { setView('unit'); setSelectedQuestionIndex(null) }} /> : null
        })()}
        {view === 'dictationAll' && selectedUnitLive && (
          <DictationAllView unit={selectedUnitLive} onBack={() => setView('unit')} />
        )}
        {view === 'shadowingAll' && selectedUnitLive && (
          <ShadowingAllView unit={selectedUnitLive} onBack={() => setView('unit')} />
        )}
        {view === 'grammar' && selectedUnitLive && (
          (!selectedQuestion && noticeView(selectedUnitLive, 'grammar')) || <GrammarView
            unit={selectedUnitLive}
            question={selectedQuestion}
            onBack={() => { setView('unit'); setSelectedQuestionIndex(null) }}
            slideMode={true}
            grammarSlotLabel={(() => {
              if (!grammarSheetData) return undefined
              const unitId = selectedUnitLive.unitId ?? `${level}-U${String(selectedUnitLive.id).padStart(2, '0')}`
              const unitKey = `${level}-${unitId}`
              const slots = grammarSheetData[unitKey]
              if (!slots) return undefined
              const slot = slots.find(s => s.slot === selectedGrammarSlot)
              return slot?.label
            })()}
            grammarBlocks={(() => {
              if (!grammarSheetData) return null
              const unitId = selectedUnitLive.unitId ?? `${level}-U${String(selectedUnitLive.id).padStart(2, '0')}`
              const unitKey = `${level}-${unitId}`
              const slots = grammarSheetData[unitKey]
              if (!slots) return null
              const slot = slots.find(s => s.slot === selectedGrammarSlot)
              return slot?.blocks ?? null
            })()}
          />
        )}
        {view === 'audio' && selectedUnitLive && (
          noticeView(selectedUnitLive, 'audio') ?? <AudioView unit={selectedUnitLive} onBack={() => setView('unit')} />
        )}
        {view === 'dictation' && selectedUnitLive && (
          noticeView(selectedUnitLive, 'dictation') ?? (selectedUnitLive.freeSourceSelect
            ? <PrivateDictation unitTitle={selectedUnitLive.title} onBack={() => setView('unit')} />
            : <DictationView unit={selectedUnitLive} onBack={() => setView('unit')} />)
        )}
        {view === 'shadowing' && selectedUnitLive && (
          noticeView(selectedUnitLive, 'shadowing') ?? (selectedUnitLive.freeSourceSelect
            ? <PrivateShadowing unitTitle={selectedUnitLive.title} onBack={() => setView('unit')} />
            : <ShadowingView unit={selectedUnitLive} onBack={() => setView('unit')} />)
        )}
        {view === 'scene' && selectedUnitLive && (
          noticeView(selectedUnitLive, 'scene') ?? <SceneView
            scenes={scenesForUnit(selectedUnitLive)}
            characters={allCharacters}
            onBack={() => setView('unit')}
          />
        )}
        {view === 'drill' && selectedUnitLive && (
          noticeView(selectedUnitLive, 'drill') ?? <DrillView
            unit={selectedUnitLive}
            drillKey={selectedUnitLive.unitId ?? `${level}-U${String(selectedUnitLive.id).padStart(2, '0')}`}
            onBack={() => setView('unit')}
            entryProfile={entryProfile}
            sheetTopics={
              drillSheetData
                ? (drillSheetData[
                    selectedUnitLive.unitId ??
                    `${level}-U${String(selectedUnitLive.id).padStart(2, '0')}`
                  ] ?? [])
                : undefined
            }
          />
        )}
      </main>
    </div>
  )
}
