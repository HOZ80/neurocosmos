// Gramer ekranı: kurallar, örnekler, tablo kartları ve A1'deki slayt görünümü.
// (App.tsx'ten taşındı.)
import { useState } from 'react'
import { AudioIconButton, BackBtn, MODULE_META, renderInlineMarkup } from '../ui'
import type { GrammarBlock, GrammarSheetBlock, QuestionItem, Unit } from '../types'

export const PLACEHOLDER_RULE = {
  rule: 'Unit content will be added after this lesson is taught.',
  ruleTr: '',
  examples: [{ en: 'Example sentence.', tr: 'Example sentence.', highlight: '' }],
}

export function HighlightedSentence({ text, highlight }: { text: string; highlight: string }) {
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

export function renderGrammarBlocks(blocks: GrammarBlock[]) {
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

// Splits a Sheet cell's text into multiple sections wherever a line contains
// only "---" (Alt+Enter within the cell to create the separator line). Lets
// one field render as several stacked cards instead of a single block.
export function splitSections(text?: string): string[] {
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
export function renderTextCards(text?: string, opts?: { italic?: boolean; leadingTitle?: string }) {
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

export function GrammarView({ unit, question, onBack, grammarBlocks, grammarSlotLabel, slideMode }: { unit: Unit; question?: QuestionItem; onBack: () => void; grammarBlocks?: GrammarSheetBlock[] | null; grammarSlotLabel?: string; slideMode?: boolean }) {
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

// ─── Yetişkin gramer kartının özel satırları ──────────────────────────────────
// (= want | istemek =)                      → hedef yapı kutusu ("|" büyük yazı / açıklama)
// (= want + isim | … || want to + fiil | … =) → iki bölmeli kutu ("||" böler)
// << I · you · we · they | want || he · she | wants >> → Kim? / Fiil hap satırı
// **İpucu:** …   → amber bant      **Dikkat!** … → kırmızı bant; hemen altındaki
// ✗ / ✓ ile biten satırlar bandın içine girer, ✗ olan üstü çizili yazılır.
// "(( ))" görsel çağırmaya ayrılmış, ona dokunulmadı.

// Bölüm ayracı: satırda yalnız "---" (baştaki/sondaki boşluk sayılmaz). Google
// Sheets "---"yu tek bir uzun tireye çevirebildiği için o da kabul edilir.
const isSectionBreak = (line: string) => /^(-{3,}|[–—])$/.test(line.trim())

function splitPair(part: string): [string, string] {
  const i = part.indexOf('|')
  return i < 0 ? [part.trim(), ''] : [part.slice(0, i).trim(), part.slice(i + 1).trim()]
}

function TargetBox({ body }: { body: string }) {
  const cols = body.split('||').map(splitPair).filter(([big]) => big)
  if (!cols.length) return null
  return (
    <div className={'nc-target' + (cols.length > 1 ? ' two' : '')}>
      {cols.map(([big, sub], i) => (
        <div key={i} className="nc-target-col">
          <div className="nc-target-big">{renderInlineMarkup(big)}</div>
          {sub && <div className="nc-target-sub">{renderInlineMarkup(sub)}</div>}
        </div>
      ))}
    </div>
  )
}

function ChipRow({ body }: { body: string }) {
  const groups = body.split('||').map(splitPair).filter(([who, verb]) => who || verb)
  if (!groups.length) return null
  return (
    <div className="nc-chips">
      {groups.map(([who, verb], i) => (
        <span key={i} className="nc-chip-grp">
          {i > 0 && <span className="nc-chip-slash" aria-hidden="true">/</span>}
          {who && <span className="nc-chip-w"><span className="nc-chip who">{who}</span><span className="nc-chip-l">Kim?</span></span>}
          {verb && <span className="nc-chip-w"><span className="nc-chip verb">{verb}</span><span className="nc-chip-l">Fiil</span></span>}
        </span>
      ))}
    </div>
  )
}

function BandLine({ text }: { text: string }) {
  const t = text.trim()
  if (/✗\s*$/.test(t)) {
    // Yanlış örnek: üstü çizili, sesi yok (yanlış cümle seslendirilmez)
    const plain = t.replace(/✗\s*$/, '').replace(/\[\[|\]\]|\*\*|~~|\^/g, '').trim()
    return <p className="nc-band-line"><span className="nc-band-bad">{plain}</span> ✗</p>
  }
  return <p className="nc-band-line">{renderInlineMarkup(t)}</p>
}

type GLineItem =
  | { k: 'blank' }
  | { k: 'img'; src: string }
  | { k: 'target'; body: string }
  | { k: 'chips'; body: string }
  | { k: 'band'; warn: boolean; first: string; lines: string[] }
  | { k: 'text'; text: string }

function parseSectionLines(section: string[]): GLineItem[] {
  const out: GLineItem[] = []
  let warnBand: Extract<GLineItem, { k: 'band' }> | null = null
  for (const raw of section) {
    const line = raw.trim()
    if (!line) { warnBand = null; out.push({ k: 'blank' }); continue }
    // DİKKAT bandının altındaki ✗ / ✓ satırları bandın içinde kalır
    if (warnBand && /[✗✓]\s*$/.test(line)) { warnBand.lines.push(line); continue }
    warnBand = null
    const img = line.match(/^\(\(([^\s()]+)\)\)$/)
    if (img) { out.push({ k: 'img', src: img[1] }); continue }
    const tg = line.match(/^\(=(.*)=\)$/)
    if (tg) { out.push({ k: 'target', body: tg[1] }); continue }
    const ch = line.match(/^<<(.*)>>$/)
    if (ch) { out.push({ k: 'chips', body: ch[1] }); continue }
    const tip = line.match(/^\*\*\s*İpucu\s*:?\s*\*\*\s*:?\s*(.*)$/i)
    if (tip) { out.push({ k: 'band', warn: false, first: tip[1], lines: [] }); continue }
    const dk = line.match(/^\*\*\s*Dikkat\s*!?\s*:?\s*\*\*\s*:?\s*(.*)$/i)
    if (dk) { warnBand = { k: 'band', warn: true, first: dk[1], lines: [] }; out.push(warnBand); continue }
    out.push({ k: 'text', text: raw })
  }
  return out
}

export function GrammarSheetBlockView({ block }: { block: GrammarSheetBlock }) {
  const isHeader = block.type === 'HEADER'
  const isNote = block.type === 'NOTE'
  const bg = isHeader ? '#EEF2FF' : isNote ? 'var(--secondary)' : 'var(--card)'
  const border = isHeader ? '1px solid rgba(99,102,241,0.3)' : '1px solid var(--border)'

  // Satırlar ayraçta bölünür; ayraç satırının baş/son boşlukları önemsenmez
  const sections: string[][] = [[]]
  for (const line of block.content.split('\n')) {
    if (isSectionBreak(line)) sections.push([])
    else sections[sections.length - 1].push(line)
  }
  while (sections.length > 1 && sections[sections.length - 1].every(l => !l.trim())) sections.pop()
  while (sections.length > 1 && sections[0].every(l => !l.trim())) sections.shift()

  return (
    <div style={{ background: bg, border, borderRadius: '14px', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {sections.map((section, si) => (
        <div key={si} style={{ borderTop: si > 0 ? '1px solid var(--border)' : 'none', paddingTop: si > 0 ? '10px' : '0' }}>
          {parseSectionLines(section).map((item, li) => {
            if (item.k === 'blank') return <br key={li} />
            if (item.k === 'target') return <TargetBox key={li} body={item.body} />
            if (item.k === 'chips') return <ChipRow key={li} body={item.body} />
            if (item.k === 'band') {
              return (
                <div key={li} className={'nc-band ' + (item.warn ? 'warn' : 'hint')}>
                  <span className="nc-band-tag">{item.warn ? 'DİKKAT' : 'İPUCU'}</span>
                  {item.first && renderInlineMarkup(item.first)}
                  {item.lines.map((l, j) => <BandLine key={j} text={l} />)}
                </div>
              )
            }
            if (item.k === 'img') {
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
                    src={item.src}
                    alt=""
                    style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                  />
                </div>
              )
            }
            return (
              <p key={li} style={{
                margin: '0 0 6px',
                fontSize: isNote ? '13px' : '16px',
                lineHeight: 1.75,
                color: isNote ? 'var(--muted-foreground)' : 'var(--foreground)',
                fontStyle: isNote ? 'italic' : 'normal',
              }}>
                {renderInlineMarkup(item.text)}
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
export function GrammarSlideshow({ blocks }: { blocks: GrammarSheetBlock[] }) {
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
