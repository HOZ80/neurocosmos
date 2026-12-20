// İçerik kurma: tablolardan gelen satırları ekranların kullandığı ünite ve çocuk
// konusu listelerine çevirir; boş kartlar için "içerik henüz eklenmedi" kararı.
// Hepsi düz hesaplama, ekran yok. (App.tsx'ten taşındı.)
import type { DictationSegment, Level, Unit, UnitsSheetData } from './types'
import type { SiteContent } from './useSiteContent'
import type { Scene } from '../SceneView'
import { MODULE_META } from './ui'
import { buildUnits, withDialogues, withFreeModule } from './fallbackUnits'
import { YES_WORDS, cellWordIs, kidsSceneSegs, splitClipList, splitClipTexts } from './sheetParsers'
import { parseNameCell } from '../dictationCheck'
import { kidsColor, normTr, parseKidsChoices, parseKidsDate } from '../KidsTopics'
import type { KDrillItem, KState, KidsTopic } from '../KidsTopics'

// Bir ünitenin sahneleri: sahne satırındaki 'unite' değeri ünitenin
// unitId'si ya da başlığıyla eşleşiyorsa o üniteye aittir. Kilitli sahneler gizlenir.
export function scenesForUnit(allScenes: Scene[], u: Unit | null): Scene[] {
  if (!u) return []
  const keys = [u.unitId ?? '', u.title ?? ''].map(k => k.trim().toLowerCase()).filter(Boolean)
  return allScenes.filter(sc => !sc.locked && keys.includes(sc.unit.trim().toLowerCase()))
}

// Kilidi açık (FALSE) ama içeriği olmayan kartlar için: 'empty' → "İçerik henüz
// eklenmedi", 'loading' → altyazı dosyası hâlâ indiriliyor, null → içerik var.
// Yalnızca Units Sheet'ten gelen üniteler için geçerli.
export function moduleNotice(c: SiteContent, level: Level, u: Unit | null, key: keyof typeof MODULE_META): 'empty' | 'loading' | null {
  const { grammarSheetData, drillSheetData } = c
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
      return scenesForUnit(c.allScenes, u).length > 0 ? null : 'empty'
  }
}

// Sheets'ten gelen veri varsa buildUnits'in hardcode listesini eziyoruz.
// Yoksa (URL boş veya fetch başarısız) fallback liste görünür — site hiç kırılmaz.
// A2 için özel durum: 100Q kartı her zaman hardcode'dan gelir, sheet'e dahil edilmez.
// Sheet'ten gelen A2 listesi oluşturulduktan sonra 100Q kartı 2. pozisyona eklenir.
export function buildUnitsFromSheet(c: SiteContent, lv: Level, data: UnitsSheetData): ReturnType<typeof buildUnits> {
  const { dictationSrtByUnit, shadowingSrtByUnit, mediaSrtByUnit } = c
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
// ses/altyazı/video sütunları ve *_locked kart kilitleri. Çocuk Sahne kartının
// kilidi scene_locked (14 Aralık; audio_locked yalnız yetişkinin ses/video kartı).
export function buildKidsTopics(c: SiteContent, area: 'child_omur' | 'child_oztug'): KidsTopic[] {
  const { unitsSheetData, grammarSheetData, dictationSrtByUnit, shadowingSrtByUnit, mediaSrtByUnit, mediaTrSrtByUnit, drillSheetData } = c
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
          into.push({ topicId: t.id, topicLabel: t.label, instruction: t.hints?.[stage] || STAGE_TEXT[stage], model, cue: it.cue, expected: it.expected, speech: !!t.speech?.includes(stage), tip: stage === 'cue_response' ? t.target || undefined : undefined, stage })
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
      manualOpen: (() => { const v = normTr(r.elle_ac); return cellWordIs(r.elle_ac, YES_WORDS) || v.includes('ikisi') || v.includes('hepsi') || v.includes(who) })(),
      grammar: { state: state(r.grammar_locked, slots.length > 0), slots },
      listen: { state: state(r.scene_locked, !!r.audio_video_url), url: r.audio_video_url, segments: kidsSceneSegs(clean(mediaSrtByUnit[id]), clean(mediaTrSrtByUnit[id]), r.sahne_kelimeler, r.sahne_gorseller) },
      dictation: { state: state(r.dictation_locked, clean(dSegs).length > 0, dictWanted && dSegs === undefined), url: r.dictation_audio_url, segments: clean(dSegs), namesShow: parseNameCell(r.dictation_goster), namesAsk: parseNameCell(r.dictation_sor), gaps: r.dictation_bosluk.split(/[,;]+/).map(x => x.trim()).filter(Boolean), fullN: Number.isFinite(fullN) && fullN >= 0 ? fullN : undefined },
      shadowing: clips.length > 0
        ? { state: state(r.shadowing_locked, true), url: '', segments: clips.map((_, k) => ({ start: 0, end: 0, text: clipTexts[k] ?? '' })), clips, speech: r.shadowing_speech }
        : { state: state(r.shadowing_locked, clean(shSegs).length > 0, shWanted && shSegs === undefined), url: r.shadowing_audio_url, segments: clean(shSegs), clips: [], speech: r.shadowing_speech },
      drill: { state: state(r.drill_locked, drillItems.length > 0 || choiceItems.length > 0), items: drillItems, choices: choiceItems },
      translate: { state: state(r.drill_locked, translateItems.length > 0), items: translateItems, distract },   // kilidi Drill'inkiyle aynı
    }
  })
}

// Seçili seviyenin ünite listesi: tablo geldiyse tablodan, gelmediyse sabit yedekten;
// ardından Daily Dialogues ve Free Module kartları eklenir.
export function buildLevelUnits(c: SiteContent, level: Level) {
  const { unitsSheetData, sheetQuestions } = c
  const sheetLevelUnits = unitsSheetData?.unitsByLevel[level]
  if (unitsSheetData && sheetLevelUnits && sheetLevelUnits.length > 0) {
    return withFreeModule(level, withDialogues(level, buildUnitsFromSheet(c, level, unitsSheetData).map(u =>
      (u.unitLabel === '100Q' && sheetQuestions) ? { ...u, questionChain: sheetQuestions } : u
    )))
  }
  const base = buildUnits(level)
  return withFreeModule(level, withDialogues(level, base.map(u =>
    (u.unitLabel === '100Q' && sheetQuestions) ? { ...u, questionChain: sheetQuestions } : u
  )))
}
