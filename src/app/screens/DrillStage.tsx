// Drill soru kartının yeni yerleşimi (18 Aralık). Mantık DrillView'da kaldı;
// burada yalnız görünüş parçaları ve stilleri var. Fikir gramer kartıyla aynı:
// ekranın ortasında tek bir odak — cümle. Model ve ipucu birleşik gösterilir
// (değişecek yer cümlenin içinde işaretli, ipucu hemen altında), aşamanın
// yönergesi aşamanın başında bir kez büyük kartla açıklanır, yazılar telefonda
// 16 pikselin altına inmez.
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { renderInlineMarkup, speakEnglish } from '../ui'
import { drillNormalize } from '../drillHelpers'
import type { DrillQueueItem } from '../drillHelpers'
import { missesApostrophe, splitAcceptedAnswers } from '../answerCheck'

// Aşama adları ekranda Türkçe.
export const STAGE_TR: Record<string, string> = {
  substitution: 'Kelime değiştir',
  transformation: 'Dönüştür',
  expansion: 'Genişlet',
  cue_response: 'Kendin kur',
  question: 'Serbest cevap',
}
// Tabloda aşamanın yönergesi boşsa kullanılan kısa açıklama.
const STAGE_DEFAULT_HINT: Record<string, string> = {
  substitution: 'Örnek cümlede yalnız işaretli yeri verilen kelimeyle değiştir.',
  transformation: 'Cümleyi etiketin istediği biçime çevir.',
  expansion: 'Verilen kelimeyi cümleye ekleyerek büyüt.',
  cue_response: 'Örnek cümle yok. Türkçe görevden cümleyi kendin kur.',
  question: 'Soruyu kendi cevabınla yanıtla.',
}
export function stageHint(key: string, sheetHint?: string): string {
  const t = (sheetHint || STAGE_DEFAULT_HINT[key] || '').replace(/^\s*Ne yapıyoruz:\s*/i, '').trim()
  return t ? t.charAt(0).toLocaleUpperCase('tr') + t.slice(1) : ''
}

// ── Üst şerit: aşama adı, yönerge düğmesi, konunun kalıbı, parçalı ilerleme ──
export function DrillHead({ queue, idx, retry, target, hint, helpOpen, onHelp }: {
  queue: DrillQueueItem[]; idx: number; retry: boolean; target: string; hint: string
  helpOpen: boolean; onHelp: () => void
}) {
  const item = queue[idx]
  const order: string[] = []
  queue.forEach(q => { if (!order.includes(q.stageKey)) order.push(q.stageKey) })
  const inStage = queue.filter(q => q.stageKey === item.stageKey)
  const posInStage = queue.slice(0, idx + 1).filter(q => q.stageKey === item.stageKey).length
  const [tMain, tSub] = target.split(/\s+—\s+/)
  return (
    <>
      <div className="nd-top">
        <span className="nd-stage">{retry ? 'Tekrar turu' : STAGE_TR[item.stageKey] ?? item.stageName}<small>{posInStage} / {inStage.length}</small></span>
        {hint && <button type="button" className={'nd-help' + (helpOpen ? ' on' : '')} onClick={onHelp} aria-label="Ne yapıyoruz?"><span className="nd-help-l">Ne yapıyoruz?</span><span className="nd-help-s">?</span></button>}
        {tMain && <span className="nd-target" title={tSub || undefined}>{tMain}</span>}
      </div>
      {helpOpen && hint && <div className="nd-hintbox">{renderInlineMarkup(hint)}</div>}
      <div className="nd-bar" aria-hidden="true">
        {order.map(s => {
          const total = queue.filter(q => q.stageKey === s).length
          const done = queue.slice(0, idx).filter(q => q.stageKey === s).length
          return <span key={s} className={'nd-seg' + (s === item.stageKey ? ' cur' : '')} style={{ flex: total }}><i style={{ width: `${(done / total) * 100}%` }} /></span>
        })}
      </div>
    </>
  )
}

// ── Aşamanın başında bir kez: büyük açıklama kartı ──
export function DrillIntro({ stageKey, hint, count, step, steps, onStart }: {
  stageKey: string; hint: string; count: number; step: number; steps: number; onStart: () => void
}) {
  return (
    <div className="nd-intro">
      <div className="nd-intro-n">Aşama {step} / {steps} · {count} soru</div>
      <h3>{STAGE_TR[stageKey] ?? stageKey}</h3>
      <p>{renderInlineMarkup(hint)}</p>
      <button type="button" className="nd-check nd-start" onClick={onStart} autoFocus>Başla</button>
    </div>
  )
}

// Cümledeki ~~işaretli~~ yeri boşluk/hap olarak gösterir.
function withSlot(model: string): ReactNode[] {
  const out: ReactNode[] = []
  model.split(/(~~.*?~~)/g).forEach((p, i) => {
    if (!p) return
    if (p.startsWith('~~') && p.endsWith('~~')) out.push(<span key={i} className="nd-slot">{p.slice(2, -2)}</span>)
    else out.push(<span key={i}>{renderInlineMarkup(p)}</span>)
  })
  return out
}
const plain = (s: string) => s.replace(/~~/g, '')

// Dönüştürme etiketi: tablodaki İngilizce türü Türkçe görev etiketine çevirir.
const TAG_TR: Record<string, string> = {
  negative: 'Olumsuz yap', olumsuz: 'Olumsuz yap',
  question: 'Soru yap', soru: 'Soru yap',
  positive: 'Olumlu yap', olumlu: 'Olumlu yap',
}
function transformTag(cue: string): string {
  const parts = cue.split('/').map(s => s.trim()).filter(Boolean)
  if (parts.length === 0) return cue
  const head = TAG_TR[parts[0].toLowerCase()]
  if (head) return parts.length > 1 ? `${head} · ${parts.slice(1).join(' ')} ile` : head
  return parts.length > 1 ? `${parts[0]} + ${parts.slice(1).join(' + ')} ile kur` : cue
}

// ── Sorunun kendisi: aşamaya göre yerleşim ──
export function DrillPrompt({ item }: { item: DrillQueueItem }) {
  const k = item.stageKey
  const model = item.resolvedModel || ''

  if (k === 'substitution' && model) {
    return (
      <div className="nd-prompt">
        <div className="nd-sent">{withSlot(model)}</div>
        <div className="nd-swap"><span className="nd-cue">{renderInlineMarkup(item.cue)}</span></div>
      </div>
    )
  }
  if (k === 'transformation' && model) {
    return (
      <div className="nd-prompt">
        <div className="nd-sent">{renderInlineMarkup(plain(model))}</div>
        <span className="nd-tag">→ {transformTag(item.cue)}</span>
      </div>
    )
  }
  if (k === 'expansion' && model) {
    const m = plain(model).match(/^(.*?)([.!?]*)$/)
    const body = m ? m[1] : plain(model)
    const end = m ? m[2] : ''
    return (
      <div className="nd-prompt">
        <div className="nd-sent">{renderInlineMarkup(body)}<span className="nd-add">+ {item.cue}</span>{end}</div>
      </div>
    )
  }
  if (k === 'question') {
    const m = item.cue.match(/^(.*?)\s*\(([^)]*)\)\s*$/)
    const q = m ? m[1] : item.cue
    return (
      <div className="nd-prompt">
        <div className="nd-sent">{q}<button type="button" className="nc-say" onClick={() => speakEnglish(q)} aria-label="Dinle">🔊</button></div>
        {m && <span className="nd-q-hint">İpucu: {m[2]}</span>}
      </div>
    )
  }
  // Kendin kur (ve model hücresi boş kalan her aşama): Türkçe görev büyük.
  const pair = item.cue.match(/^([^/]{1,24}?)\s+\/\s+(.+)$/)
  return (
    <div className="nd-prompt">
      {model && <div className="nd-model-s">{renderInlineMarkup(model)}</div>}
      {pair
        ? <div className="nd-mini"><span className="nd-cue">{pair[1]}</span><span className="nd-plus">+</span><span className="nd-cue">{pair[2]}</span></div>
        : <div className="nd-task">{renderInlineMarkup(item.cue)}</div>}
    </div>
  )
}

// ── Cevap alanı: büyük, modelin hemen altında ──
export function DrillAnswerBox({ answer, onChange, onCheck, onSkip, expected, micSlot, resetKey }: {
  answer: string; onChange: (v: string) => void; onCheck: () => void | Promise<void>; onSkip: () => void
  expected: string | null; micSlot?: ReactNode; resetKey: string | number
}) {
  const [revealed, setRevealed] = useState(false)
  const ref = useRef<HTMLInputElement>(null)
  useEffect(() => { setRevealed(false); ref.current?.focus() }, [resetKey])
  return (
    <div>
      <div className="nd-input-row">
        <input ref={ref} className="nd-input" value={answer} onChange={e => onChange(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); void onCheck() } }}
          placeholder="Cümleyi buraya yaz" autoComplete="off" autoCapitalize="off" spellCheck={false} />
        {micSlot}
      </div>
      <div className="nd-btns">
        <button type="button" className="nd-check" onClick={() => void onCheck()}>Kontrol et</button>
        {expected && !revealed && <button type="button" className="nd-link" onClick={() => setRevealed(true)}>Cevabı gör</button>}
        <button type="button" className="nd-link" onClick={onSkip}>Geç</button>
      </div>
      {revealed && expected && (
        <div className="nd-reveal">{splitAcceptedAnswers(expected).map((a, i) => <div key={i}>{renderInlineMarkup(`[[${a}]]`)}</div>)}</div>
      )}
    </div>
  )
}

// İki kelime dizisinde ortak olanları bulur (büyük-küçük harf, noktalama ve
// kısaltma farkı yok sayılır — cevap kontrolüyle aynı kural).
// b'de kesme işareti unutulan kelime ("cant") de aynı sayılır.
function lcsMarks(a: string[], b: string[]): [boolean[], boolean[]] {
  const A = a.map(drillNormalize), B = b.map(drillNormalize)
  const same = (x: number, y: number) => A[x] === B[y] || missesApostrophe(a[x], b[y])
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0))
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++)
    dp[i][j] = same(i - 1, j - 1) ? dp[i - 1][j - 1] + 1 : Math.max(dp[i - 1][j], dp[i][j - 1])
  const ma = a.map(() => false), mb = b.map(() => false)
  let i = a.length, j = b.length
  while (i > 0 && j > 0) {
    if (same(i - 1, j - 1)) { ma[i - 1] = true; mb[j - 1] = true; i--; j-- }
    else if (dp[i - 1][j] >= dp[i][j - 1]) i--
    else j--
  }
  return [ma, mb]
}
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean)

// ── Doğru: tam cümle, değişen kısım renkli, 🔊 ──
// fixes doluysa (kesme işareti unutulmuş) uyarı ve "Devam" düğmesi görünür.
export function DrillGood({ sentence, model, fixes = [], onNext }: { sentence: string; model?: string; fixes?: string[]; onNext: () => void }) {
  const w = words(sentence)
  const marks = model ? lcsMarks(w, words(plain(model)))[0] : w.map(() => true)
  return (
    <div className="nd-fb good">
      <div className="nd-fb-h">✓ Doğru</div>
      <div className="nd-big">
        {w.map((x, i) => <span key={i}>{i > 0 && ' '}<span className={marks[i] ? undefined : 'nd-hit'}>{x}</span></span>)}
        <button type="button" className="nc-say" onClick={() => speakEnglish(sentence)} aria-label="Dinle">🔊</button>
      </div>
      {fixes.length > 0 && (<>
        <div className="nd-apos">💡 Kesme işaretini unutma: <b>{fixes.join(', ')}</b></div>
        <div className="nd-fbbtns">
          <button type="button" className="nd-pri" autoFocus onClick={onNext}
            onKeyDown={e => { if (e.key === 'Enter' && e.repeat) e.preventDefault() }}>Devam</button>
        </div>
      </>)}
    </div>
  )
}

// ── Yanlış: doğrusu ve seninki alt alta, yalnız farklı kelimeler işaretli ──
export function DrillBad({ expected, given, onReal, onTypo }: { expected: string; given: string; onReal: () => void; onTypo: () => void }) {
  const e = words(expected), g = words(given)
  const [me, mg] = lcsMarks(e, g)
  return (
    <div className="nd-fb bad">
      <div className="nd-fb-h">Neredeyse</div>
      <div className="nd-line"><b>Doğrusu</b><span className="s">
        {e.map((x, i) => <span key={i}>{i > 0 && ' '}<span className={me[i] ? undefined : 'nd-hit'}>{x}</span></span>)}
        <button type="button" className="nc-say" onClick={() => speakEnglish(expected)} aria-label="Dinle">🔊</button>
      </span></div>
      <div className="nd-line"><b>Seninki</b><span className="s">
        {g.length ? g.map((x, i) => <span key={i}>{i > 0 && ' '}<span className={mg[i] ? undefined : 'nd-miss'}>{x}</span></span>) : <span className="nd-miss">(boş)</span>}
      </span></div>
      <div className="nd-fbbtns">
        <button type="button" className="nd-sec" onClick={onReal}>Gerçek hata — tekrar listesine ekle</button>
        <button type="button" className="nd-pri" onClick={onTypo}>Sadece yazım farkı — doğru say</button>
      </div>
    </div>
  )
}

// ── Serbest cevap: kendi kendini değerlendirme ──
export function DrillFree({ answer, expected, onOk, onHard }: { answer: string; expected: string | null; onOk: () => void; onHard: () => void }) {
  return (
    <div className="nd-fb free">
      <div className="nd-line"><b>Cevabın</b><span className="s">{answer || '(boş)'}</span></div>
      {expected && <div className="nd-line"><b>Örnek</b><span className="s">{splitAcceptedAnswers(expected).join(' / ')}</span></div>}
      <div className="nd-free-note">Tek doğru cevap yok — kendin değerlendir.</div>
      <div className="nd-fbbtns">
        <button type="button" className="nd-pri" onClick={onOk}>Doğru kurabildim</button>
        <button type="button" className="nd-sec" onClick={onHard}>Zorlandım</button>
      </div>
    </div>
  )
}

export const DRILL_CSS = `
.nd{--nd-p:#5b4ef0;--nd-pd:#3d33b8;--nd-pl:#f1efff;--nd-pb:#ddd8fb;--nd-ink:#232541;--nd-mut:#7b7fa0}
.nd-card{background:#fff;border:1px solid #e6e8f0;border-radius:22px;padding:22px 26px 26px;box-shadow:0 12px 32px -20px rgba(40,40,90,.28)}
.nd-top{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-bottom:12px}
.nd-stage{display:inline-flex;align-items:baseline;gap:9px;padding:9px 15px;border-radius:999px;background:var(--nd-pl);color:var(--nd-p);font-weight:700;font-size:16px;line-height:1}
.nd-stage small{font-size:14px;font-weight:600;color:var(--nd-mut)}
.nd-help{border:0;background:#f4f5fa;color:#5d6178;border-radius:999px;padding:9px 14px;font-size:15px;font-weight:600;cursor:pointer}
.nd-help.on{background:var(--nd-p);color:#fff}
.nd-help-s{display:none}
.nd-target{margin-left:auto;padding:8px 14px;border-radius:12px;background:#eef1f6;color:#3c4560;font-size:15px;font-weight:700}
.nd-hintbox{background:#f6f7fb;border-radius:14px;padding:13px 16px;font-size:16px;line-height:1.55;color:#3c3f5c;margin-bottom:14px}
.nd-bar{display:flex;gap:6px;margin:4px 0 20px}
.nd-seg{height:8px;border-radius:99px;background:#eceef5;overflow:hidden}
.nd-seg.cur{background:#e2defc}
.nd-seg i{display:block;height:100%;background:var(--nd-p);border-radius:inherit;transition:width .3s}
.nd-prompt{background:#fff;border:1px solid #e6e8f0;border-radius:20px;padding:30px 22px;text-align:center;margin-bottom:18px}
.nd-sent{font-weight:700;font-size:31px;line-height:1.35;color:var(--nd-ink);letter-spacing:-.4px;overflow-wrap:anywhere}
.nd-slot{display:inline-block;padding:0 6px;margin:0 3px;border:1px solid #e4e2f4;border-radius:10px;color:#c4c2da;line-height:1.2}
.nd-swap{margin-top:16px;display:flex;justify-content:center}
.nd-cue{display:inline-block;padding:6px 18px;border-radius:12px;background:#efedfd;color:#3d33b8;font-weight:700;font-size:31px;line-height:1.2}
.nd-tag{display:inline-block;margin-top:18px;padding:11px 20px;border-radius:14px;background:var(--nd-p);color:#fff;font-weight:700;font-size:20px;line-height:1.2}
.nd-add{display:inline-block;margin:0 2px 0 10px;padding:0 12px;border:2px dashed var(--nd-p);border-radius:12px;background:#fff;color:var(--nd-p);line-height:1.25}
.nd-task{font-weight:700;font-size:27px;line-height:1.35;color:var(--nd-ink)}
.nd-model-s{font-size:17px;color:var(--nd-mut);margin-bottom:12px}
.nd-mini{display:flex;gap:10px;flex-wrap:wrap;justify-content:center;align-items:center}
.nd-plus{font-weight:700;font-size:24px;line-height:1;color:var(--nd-mut)}
.nd-q-hint{display:inline-block;margin-top:16px;padding:9px 15px;border-radius:12px;background:#eef1f6;color:#3c4560;font-size:17px;font-weight:700}
.nd-input-row{display:flex;gap:10px;align-items:stretch}
.nd-input{flex:1;min-width:0;font-weight:600;font-size:22px;line-height:1.3;padding:16px 18px;border:2px solid var(--nd-pb);border-radius:16px;background:#fff;color:var(--nd-ink);outline:none}
.nd-input::placeholder{color:#b4b7cc;font-weight:500}
.nd-input:focus{border-color:var(--nd-p);box-shadow:0 0 0 4px rgba(91,78,240,.12)}
.nd-btns{display:flex;gap:6px;margin-top:12px;align-items:center;flex-wrap:wrap}
.nd-check{flex:1;min-width:160px;border:0;border-radius:14px;padding:15px 18px;background:var(--nd-p);color:#fff;font-weight:700;font-size:18px;line-height:1;cursor:pointer;box-shadow:0 4px 0 var(--nd-pd);transition:transform .08s,box-shadow .08s}
.nd-check:active{transform:translateY(3px);box-shadow:0 1px 0 var(--nd-pd)}
.nd-start{flex:none;min-width:200px}
.nd-link{border:0;background:none;color:#5d6178;font-size:16px;font-weight:600;padding:12px 12px;cursor:pointer}
.nd-link:hover{color:var(--nd-p)}
.nd-reveal{margin-top:12px;background:#f6f7fb;border-radius:14px;padding:12px 16px;font-size:19px;font-weight:600;color:var(--nd-ink);line-height:1.7}
.nd-fb{border-radius:18px;padding:16px 18px}
.nd-fb.good{background:#eaf8f0;border:1px solid #bfe7cf}
.nd-fb.bad{background:#eef1f6;border:1px solid #e1e6ef}
.nd-fb.free{background:#f6f7fb;border:1px solid #e6e8f0}
.nd-fb-h{font-weight:700;font-size:18px;line-height:1;margin-bottom:10px}
.nd-fb.good .nd-fb-h{color:#1f8a52}
.nd-fb.bad .nd-fb-h{color:#c2492d}
.nd-apos{background:#fff;border-radius:14px;padding:12px 16px;margin-top:14px;font-size:16px;line-height:1.5;color:var(--nd-ink)}
.nd-apos b{font-size:19px;color:var(--nd-pd)}
.nd-big{font-weight:700;font-size:24px;line-height:1.45;color:var(--nd-ink)}
.nd-line{display:flex;gap:12px;align-items:baseline;margin:8px 0}
.nd-line>b{flex:none;width:86px;font-size:14px;letter-spacing:.05em;text-transform:uppercase;color:var(--nd-mut)}
.nd-line .s{font-weight:600;font-size:21px;line-height:1.45;color:var(--nd-ink)}
.nd-hit{color:#17784a;background:#d3f1e0;border-radius:7px;padding:0 5px}
.nd-miss{color:#c2492d;text-decoration:underline wavy #e07a5f;text-decoration-thickness:2px;text-underline-offset:5px}
.nd-free-note{font-size:16px;color:#5d6178;margin-top:8px}
.nd-fbbtns{display:flex;gap:10px;margin-top:14px;flex-wrap:wrap}
.nd-sec,.nd-pri{flex:1;min-width:170px;border-radius:14px;padding:14px;font-size:16px;font-weight:700;cursor:pointer}
.nd-sec{border:1px solid #e3e5ef;background:#fff;color:var(--nd-ink)}
.nd-pri{border:0;background:var(--nd-p);color:#fff}
.nd-intro{text-align:center;padding:26px 6px 10px}
.nd-intro-n{font-size:14px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;color:var(--nd-mut)}
.nd-intro h3{margin:10px 0 14px;font-weight:700;font-size:34px;line-height:1.1;color:var(--nd-p)}
.nd-intro p{margin:0 auto 24px;max-width:470px;font-size:18px;line-height:1.6;color:#3c3f5c}
.nd-head-row{display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap}
.nd-back{border:0;background:none;color:#5d6178;font-size:15px;font-weight:600;cursor:pointer;padding:6px 0}
.nd-quick{display:flex;align-items:center;gap:8px;font-size:15px;color:#5d6178;cursor:pointer}
@media (max-width:620px){
  .nd-card{padding:16px 14px 18px;border-radius:18px}
  .nd-target{margin-left:0;flex-basis:100%;font-size:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .nd-help{padding:0;width:38px;height:38px;font-size:18px;font-weight:800}
  .nd-help-l{display:none}
  .nd-help-s{display:inline}
  .nd-btns{justify-content:center}
  .nd-check{flex-basis:100%}
  .nd-prompt{padding:22px 12px;border-radius:16px}
  .nd-sent{font-size:24px}
  .nd-task{font-size:21px}
  .nd-cue{font-size:24px;padding:5px 14px}
  .nd-tag{font-size:17px}
  .nd-input{font-size:19px;padding:14px}
  .nd-line{flex-direction:column;gap:2px}
  .nd-line>b{width:auto}
  .nd-big,.nd-line .s{font-size:20px}
  .nd-intro h3{font-size:28px}
}
`
