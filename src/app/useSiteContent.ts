// Sitenin tablolardan okuduğu bütün içerik tek yerde: 100Q soruları, Grammar,
// Units (+ her ünitenin altyazıları), Drill ve Scene tabloları. Önce tarayıcıda
// kayıtlı son kopya, arkada taze kopya (sheetCache.ts). (App.tsx'ten taşındı.)
import { useEffect, useState } from 'react'
import type { DictationSegment, DrillSheetData, GrammarSlotMeta, QuestionItem, UnitsSheetData } from './types'
import { DRILL_SHEET_CSV_URL, GRAMMAR_SHEET_CSV_URL, QUESTIONS_SHEET_CSV_URL, SCENE_CHARACTERS_SHEET_CSV_URL, SCENE_SHEET_CSV_URL, UNITS_SHEET_CSV_URL } from './sheetUrls'
import { looksLikeCsv, parseCSV, parseDrillSheet, parseGrammarSheet, parseSRT, parseUnitsSheet, rowsToQuestionChain } from './sheetParsers'
import { fetchFreshText, loadCachedThenFresh, readCachedText, writeCachedText } from '../sheetCache'
import { FALLBACK_SCENE_DATA, parseCharacterRows, parseSceneRows } from '../SceneView'
import type { Scene, SceneCharacter } from '../SceneView'

export type SiteContent = {
  sheetQuestions: QuestionItem[] | null
  grammarSheetData: Record<string, GrammarSlotMeta[]> | null
  unitsSheetData: UnitsSheetData | null
  unitsSettled: boolean
  dictationSrtByUnit: Record<string, DictationSegment[]>
  shadowingSrtByUnit: Record<string, DictationSegment[]>
  mediaSrtByUnit: Record<string, DictationSegment[]>
  mediaTrSrtByUnit: Record<string, DictationSegment[]>
  drillSheetData: DrillSheetData | null
  allScenes: Scene[]
  allCharacters: Record<string, SceneCharacter>
}

export function useSiteContent(): SiteContent {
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

  return {
    sheetQuestions, grammarSheetData, unitsSheetData, unitsSettled,
    dictationSrtByUnit, shadowingSrtByUnit, mediaSrtByUnit, mediaTrSrtByUnit,
    drillSheetData, allScenes, allCharacters,
  }
}
