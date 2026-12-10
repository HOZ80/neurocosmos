// Drill ekranı: aşamalı tekrar (Substitution → … → Serbest Üretim), cevap girişi,
// cevap gösterimi ve yapay zekâ değerlendirmesi. (App.tsx'ten taşındı.)
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { BackBtn, renderInlineMarkup } from '../ui'
import { DAILY_AI_QUOTA, DRILL_REVIEW_STAGES, DRILL_STAGE_ORDER, computeInitialDrillTopics, drillNormalize, drillWordDiff, incrementAiQuotaUsed, loadAiQuotaUsed, loadDrillProgress, pickClosestAccepted, saveDrillProgress, saveDrillTopicsToStorage } from '../drillHelpers'
import type { DrillQueueItem } from '../drillHelpers'
import type { DrillProgress, DrillTopic, Unit } from '../types'
import { DrillSpeechNotice, MicButton, speechSupported, useDrillSpeech } from '../../speechInput'
import { activitySpeech, activityStat, bump } from '../../activityStore'
import { adoptNumericDrillProgress, flushDrillPending, mergeNewerDrill, migrateLegacyDrill, syncDrillUnit } from '../../memoryStore'
import { formatExpectedForDisplay, splitAcceptedAnswers } from '../answerCheck'
import { getAccessToken } from '../../auth'
import { parseCSV, rowsToDrillTopics } from '../sheetParsers'

// ─── Drill yardımcı bileşenleri ──────────────────────────────────────────────

// Yazma modu: giriş alanı + Kontrol et + Cevabı gör
export function DrillInputArea({ answer, onAnswerChange, onCheck, onSkip, expected, micSlot }: {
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
export function DrillRevealBlock({ expected, onCorrect, onWrong, accent }: {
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
export function DrillRevealInline({ expected, accent }: { expected: string; accent: string }) {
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
export function DrillView({ unit, drillKey, onBack, sheetTopics, entryProfile }: { unit: Unit; drillKey: string; onBack: () => void; sheetTopics?: DrillTopic[]; entryProfile: string | null }) {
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
