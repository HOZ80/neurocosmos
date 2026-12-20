// Tablo okuyucular: CSV metnini satırlara, satırları ünite / gramer / Drill / soru /
// çocuk maskotu-hediye verisine çeviren işlevler ve .srt altyazı okuyucu.
// (App.tsx'ten taşındı.)
import type { DictationSegment, DrillCueItem, DrillSheetData, DrillTopic, GrammarSheetBlock, GrammarSlotMeta, QuestionItem, UnitRow, UnitsSheetData } from './types'
import type { KGiftRow, KMascotRow, KSeg } from '../KidsTopics'
import type { TailDir } from './SceneBalloons'
import { readSpeechColumn, readSpeechSwitch } from '../speechInput'

// ─── Local file source (kişisel alan — serbest ses/altyazı seçimi) ────────────
// Robust SRT parser: scans line-by-line for timecodes instead of relying on
// blank-line block splitting, so it tolerates missing blank lines between
// blocks, a BOM at the start of the file, CRLF endings, and captions that
// happen to start with a bare number. Ported from the standalone shadowing
// tool after real-world testing turned up all of these edge cases.
export const SRT_TIME_RE = /(\d{1,2}):(\d\d):(\d\d)[,.](\d{1,3})\s*-->\s*(\d{1,2}):(\d\d):(\d\d)[,.](\d{1,3})/

export function parseSRT(text: string): DictationSegment[] {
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

// Dönen yapı: unitKey → GrammarSlotMeta[]
// unitKey formatı: "${level}-${unitId}"  (örn. "A1-A1-U01")
// Her slot kendi meta'sı + block listesiyle gelir.
// grammar_slot sütunu yoksa veya boşsa → slot 1 sayılır (geriye uyumlu).
export function parseGrammarSheet(rows: Record<string, string>[]): Record<string, GrammarSlotMeta[]> {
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

// ─── Tek cümlelik klip listeleri (Units Sheet) ─────────────────────────────────
// shadowing_clips: dosya adları | ile ayrılır (satır sonu ayırıcı değildir).
// shadowing_texts: cümleler aynı sırayla | ile ayrılır.
// Dosya yolları: Sheet'e yalnızca dosya adı yazılır (örn. A1-U01_Dictation_01.mp3).
// Başında / yoksa site kendisi ekler, böylece dosya her zaman public klasörünün
// kökünden aranır. Tam web adresi (https://...) ya da zaten / ile başlayan yol
// olduğu gibi bırakılır.
export function normalizeFileUrl(v: string | undefined): string {
  const x = (v ?? '').trim()
  if (!x) return ''
  return (/^(https?:)?\/\//i.test(x) || x.startsWith('/')) ? x : `/${x}`
}

export function splitClipList(str: string): string[] {
  if (!str) return []
  return str.split('|').map(x => x.trim()).filter(Boolean).map(normalizeFileUrl)
}
// Kart kilidi sütunları (grammar_locked, audio_locked, dictation_locked,
// shadowing_locked, drill_locked, scene_locked) için ortak kural — ünite
// kartlarındaki "locked" sütunuyla aynı: yalnızca FALSE / 0 / hayır / yanlış
// "açık" demektir. TRUE ya da boş hücre kilitli sayılır.
// Hücredeki yazı hem Türkçe hem İngilizce kurala göre küçültülür: "YANLIŞ",
// "HAYIR", "Yanlış", "yanlis" hepsi tanınır (eskiden "YANLIŞ" tanınmıyordu).
export function cellWordIs(v: string | undefined, words: string[]): boolean {
  const a = (v ?? '').trim()
  if (!a) return false
  return [a.toLocaleLowerCase('tr'), a.toLowerCase()].some(f => words.includes(f))
}
export const OPEN_WORDS = ['false', '0', 'hayır', 'hayir', 'yanlış', 'yanlis']
export const YES_WORDS = ['true', '1', 'evet', 'doğru', 'dogru']
export function isLockedCell(v: string | undefined): boolean {
  return !cellWordIs(v, OPEN_WORDS)
}

// Çocuk Sahne'si (3A, 1 Aralık): İngilizce cümlelere Türkçe altyazıyı, anahtar
// kelimeyi ve resmi ekler. Türkçe .srt aynı zamanlamalıdır: cümle sayısı aynıysa
// sırayla, değilse zamanı en çok örtüşen Türkçe cümle alınır. sahne_kelimeler /
// sahne_gorseller: cümle sırasıyla "|" ile (boş parça = o cümlede yok).
export function kidsSceneSegs(en: DictationSegment[], tr: DictationSegment[], kwCell: string, picCell: string): KSeg[] {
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

export function splitClipTexts(str: string): string[] {
  if (!str) return []
  return str.split('|').map(x => x.trim()).filter(Boolean)
}

export function parseUnitsSheet(rows: Record<string, string>[]): UnitsSheetData {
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
        elle_ac: r.elle_ac?.trim() || '',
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

export function parseDrillSheet(rows: Record<string, string>[]): DrillSheetData {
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
export function looksLikeCsv(text: string): boolean {
  return !/^\s*</.test(text) && parseCSV(text).length > 0
}

// Minimal CSV parser: handles quoted fields, commas/newlines inside quotes, and "" escaped quotes.
export function parseCSV(text: string): Record<string, string>[] {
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

export function parsePairedField(str: string | undefined, audioUrlStr?: string): DrillCueItem[] {
  if (!str) return []
  const audioUrls = audioUrlStr ? audioUrlStr.split('|').map(s => s.trim()) : []
  return str.split('|').map(s => s.trim()).filter(Boolean).map((item, i) => {
    const idx = item.indexOf(':')
    const audioUrl = audioUrls[i] || undefined
    if (idx === -1) return { cue: item, expected: null, audioUrl }
    return { cue: item.slice(0, idx).trim(), expected: item.slice(idx + 1).trim(), audioUrl }
  })
}
export function parsePromptField(str: string | undefined): DrillCueItem[] {
  if (!str) return []
  return str.split('|').map(s => s.trim()).filter(Boolean).map(q => ({ cue: q, expected: null }))
}
// question_prompts için: gruplanmış (||) prompt listesi.
export function parseGroupedPromptField(str: string | undefined): DrillCueItem[][] {
  if (!str) return []
  return str.split('||').map(g => parsePromptField(g))
}

// question stage'i, diğer aşamalarla aynı model+grup mantığıyla ama
// cue:beklenen değil, düz soru listesiyle çalışır.
export function buildQuestionStageItems(modelListStr: string | undefined, promptsStr: string | undefined): { items: DrillCueItem[]; mismatch: boolean } {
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
export function parseModelList(str: string | undefined): string[] {
  if (!str) return []
  return str.split('|').map(s => s.trim()).filter(Boolean)
}

// Bir cue sütununu "||" ile gruplara ayırır, her grubu kendi içinde normal
// şekilde ("|" ile) cue'lara çevirir.
export function parseGroupedField(str: string | undefined): DrillCueItem[][] {
  if (!str) return []
  return str.split('||').map(g => parsePairedField(g))
}

// Bir aşamanın model listesini ve gruplanmış cue'larını birleştirip tek bir
// sıralı listeye çevirir — her grubun başına, kendi modelini gösteren görünmez
// bir işaret ekler. audioUrlStr sadece grup yoksa (tek model / tek grup) hizalanır.
export function buildStageItems(modelListStr: string | undefined, cuesStr: string | undefined, audioUrlStr?: string): { items: DrillCueItem[]; mismatch: boolean } {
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

export function rowsToDrillTopics(rows: Record<string, string>[]): DrillTopic[] {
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
export function rowsToQuestionChain(rows: Record<string, string>[]): QuestionItem[] {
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

// Maskot / hediyeler sayfaları: sütun adları Excel'deki başlıklar
export function parseKidsMascotRows(rows: Record<string, string>[]): KMascotRow[] {
  const num = (v: string | undefined, d: number) => { const n = parseFloat((v ?? '').replace(',', '.').replace('%', '')); return Number.isFinite(n) ? n : d }
  return rows.filter(r => (r.cocuk ?? '').trim()).map((r, i) => ({
    cocuk: r.cocuk.trim(), sira: num(r.sira, i + 1), evre: (r.evre ?? '').trim(), hal: (r.hal ?? '').trim(), kiyafet: (r.kiyafet ?? '').trim(),
    kupa: num(r.kupa_esigi, 0), boyut: num(r.boyut, 100), gorsel: (r.gorsel ?? '').trim(), ad: (r.ad ?? '').trim(),
    hava: (r.hava ?? '').trim(),   // P47: boş / yağmur / kar (mevsim tarihe göre, sütunu yok)
  }))
}
export function parseKidsGiftRows(rows: Record<string, string>[]): KGiftRow[] {
  return rows.filter(r => (r.cocuk ?? '').trim() && ((r.ad ?? '').trim() || (r.ingilizce ?? '').trim())).map((r, i) => {
    const n = parseFloat(r.sira ?? '')
    return { cocuk: r.cocuk.trim(), sira: Number.isFinite(n) ? n : i + 1, ad: (r.ad ?? '').trim(), en: (r.ingilizce ?? '').trim(), gorsel: (r.gorsel ?? '').trim() }
  })
}

// ── Sahne konuşma balonları ──────────────────────────────────────────────────
// Sütunlar: unite · cumle_no · metin · x · y · kuyruk · konusan
// x, y: kuyruğun ucunun resimdeki yeri (soldan ve yukarıdan yüzde, 0-100).
// kuyruk: sol-alt · sag-alt · sol-ust · sag-ust (boş ya da tanınmayan = sol-alt).
// Bu sekme isteğe bağlıdır: yoksa ya da boşsa Sahne balonsuz akar.
export interface KBalloonRow { unite: string; sentence: number; text: string; x: number; y: number; tail: TailDir; speaker: string }
const TAILS: TailDir[] = ['sol-alt', 'sag-alt', 'sol-ust', 'sag-ust']
export function parseKidsBalloonRows(rows: Record<string, string>[]): KBalloonRow[] {
  const num = (v: string | undefined) => { const n = parseFloat((v ?? '').replace(',', '.').replace('%', '')); return Number.isFinite(n) ? n : NaN }
  return rows
    .filter(r => (r.unite ?? '').trim() && (r.metin ?? '').trim())
    .map(r => {
      const raw = (r.kuyruk ?? '').trim().toLocaleLowerCase('tr').replace(/\s+/g, '-').replace(/ğ/g, 'g').replace(/ü/g, 'u').replace(/ı/g, 'i')
      const tail = (TAILS as string[]).includes(raw) ? (raw as TailDir) : 'sol-alt'
      return {
        unite: (r.unite ?? '').trim(),
        sentence: Math.round(num(r.cumle_no)) || 0,
        text: (r.metin ?? '').trim(),
        x: num(r.x), y: num(r.y), tail,
        speaker: (r.konusan ?? '').trim(),
      }
    })
    // Cümle numarası ya da yeri eksik olan satır sessizce düşmez: balon
    // çizilemeyeceği için atlanır, ama kalanlar çalışır.
    .filter(b => b.sentence > 0 && Number.isFinite(b.x) && Number.isFinite(b.y))
}
