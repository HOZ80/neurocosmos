// Cevap karşılaştırma: kısaltmaları açma, "//" ile birden çok doğru cevap, ipucu.
// Yetişkin ve çocuk ekranları aynı kuralı kullanır. (App.tsx'ten taşındı.)
import type { HintPart } from './types'

// İngilizce kısaltmaları açık haline çevirir, sadece cevap KONTROLÜ için
// (ekranda gösterilen metni değiştirmez). Böylece "hadn't" ile "had not",
// "don't" ile "do not" vb. öğrencinin cevabı doğru olduğu halde sırf
// kısaltma yazmadığı/yazdığı için yanlış sayılmaz. "'d" (had/would) ve "'s"
// (is/has) belirsiz olduğu için kasıtlı olarak bu listeye alınmadı.
export function expandContractions(s: string): string {
  let out = s.replace(/[’‘`´]/g, "'")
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

export function normalizeAnswer(s: string) {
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
export function splitAcceptedAnswers(expected: string): string[] {
  if (!expected.includes('//')) return [expected]
  const parts = expected.split('//').map(s => s.trim()).filter(Boolean)
  return parts.length > 0 ? parts : [expected]
}

// "Beklenen cevap" / "Doğru cevap" kutularında öğrenciye gösterirken "//"
// ayracını okunaklı bir " / " haline getirir — kontrol mantığını etkilemez,
// sadece ekrandaki görünümü düzeltir.
export function formatExpectedForDisplay(expected: string): string {
  return splitAcceptedAnswers(expected).join(' / ')
}

// ── Kesme işareti unutulmuş yazımlar ("cant", "dont", "were" = "we're") ──
// Cevap doğru sayılır, ekranda doğru yazılışı gösteren bir uyarı çıkar.
// Önce kelimenin olduğu gibi hâli denenir; yalnız beklenen cevabın TAM O
// YERİNDE uymuyorsa kesme işaretli hâli denenir. Böylece "were", "well",
// "ill" gibi başka kelimeler cevapta gerçekten geçtiklerinde etkilenmez.
const APOS_FORMS: Record<string, string> = {
  cant: "can't", wont: "won't", shant: "shan't",
  im: "I'm", ive: "I've", ill: "I'll",
  youre: "you're", youve: "you've", youll: "you'll",
  were: "we're", weve: "we've", well: "we'll",
  theyre: "they're", theyve: "they've", theyll: "they'll",
  hell: "he'll", shell: "she'll", itll: "it'll", thatll: "that'll", therell: "there'll",
}
for (const v of ['do', 'does', 'did', 'is', 'are', 'was', 'were', 'has', 'have', 'had', 'could', 'would', 'should', 'might', 'must', 'need']) APOS_FORMS[`${v}nt`] = `${v}n't`

// Kelimenin baştaki ve sondaki noktalaması atılır, kesme işareti tek biçime çevrilir.
const wordCore = (w: string) => w.replace(/[’‘`´]/g, "'").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')
const wordBare = (w: string) => wordCore(w).toLowerCase().replace(/'/g, '')

// Beklenen kelime kesme işaretli, yazılan aynı harfler ama işareti eksik mi?
export function missesApostrophe(expectedWord: string, typedWord: string): boolean {
  const e = wordCore(expectedWord), t = wordCore(typedWord)
  return e.includes("'") && e.toLowerCase() !== t.toLowerCase() && wordBare(e) === wordBare(t)
}

export interface AnswerMatch { ok: boolean; k: number; tok: { t: string; w: number }[]; words: string[]; fixes: string[] }
// Yazılan cevabı beklenen cevapla baştan itibaren kelime kelime karşılaştırır.
// k: baştan uyan parça sayısı · fixes: kesme işareti unutulan kelimelerin doğrusu
export function matchAnswer(expected: string, typed: string, norm: (s: string) => string): AnswerMatch {
  const words = expected.trim().split(/\s+/).filter(Boolean)
  const toks = (s: string) => norm(s).split(' ').filter(Boolean)
  const tok: { t: string; w: number }[] = []
  words.forEach((w, wi) => { for (const t of toks(w)) tok.push({ t, w: wi }) })
  const fits = (list: string[], at: number) => list.length > 0 && list.every((t, i) => tok[at + i]?.t === t)
  const fixes: string[] = []
  const addFix = (f: string) => { if (!fixes.some(x => x.toLowerCase() === f.toLowerCase())) fixes.push(f) }
  let k = 0
  let clean = true
  for (const g of typed.trim().split(/\s+/).filter(Boolean)) {
    const raw = toks(g)
    if (!raw.length) continue
    const target = k < tok.length && (k === 0 || tok[k - 1].w !== tok[k].w) ? words[tok[k].w] : ''
    const missed = !!target && missesApostrophe(target, g)
    if (fits(raw, k)) {
      if (missed) addFix(wordCore(target))
      k += raw.length
      continue
    }
    const form = missed ? wordCore(target) : APOS_FORMS[wordBare(g)]
    if (form && fits(toks(form), k)) {
      addFix(form)
      k += toks(form).length
      continue
    }
    let i = 0
    while (i < raw.length && k < tok.length && tok[k].t === raw[i]) { k++; i++ }
    clean = false
    break
  }
  return { ok: clean && k === tok.length, k, tok, words, fixes }
}

// Birden çok kabul edilen cevaptan uyanı bulur; uyarısız uyan varsa o seçilir.
export function findAccepted(accepted: string[], typed: string, norm: (s: string) => string): { answer: string; fixes: string[] } | null {
  let withFix: { answer: string; fixes: string[] } | null = null
  for (const answer of accepted) {
    const m = matchAnswer(answer, typed, norm)
    if (!m.ok) continue
    if (!m.fixes.length) return { answer, fixes: [] }
    if (!withFix) withFix = { answer, fixes: m.fixes }
  }
  return withFix
}

// En yakın cevabı seçerken "cant" ile "can't" aynı sayılsın diye: yazılan
// cevabın kelimeleri, cevapta olduğu gibi geçmiyorsa kesme işaretli hâliyle.
export function looseTokens(typed: string, target: string[], norm: (s: string) => string): string[] {
  return typed.split(/\s+/).flatMap(w => {
    const raw = norm(w).split(' ').filter(Boolean)
    const form = APOS_FORMS[wordBare(w)]
    return form && !raw.every(t => target.includes(t)) ? norm(form).split(' ') : raw
  })
}

// Soru kartları diktesi (Dictation All) için ipucu: ünite diktesindeki gibi
// doğru yazılan kısım + bir ipucu kelimesi + kalanı gizli. Karşılaştırma,
// cevap kontrolüyle aynı kurala göre yapılır (normalizeAnswer: büyük-küçük
// harf, noktalama ve kısaltmalar – "I'm" = "I am" – fark etmez); ekranda
// ise cevabın kendi yazımı görünür. Birden çok kabul edilen cevap varsa
// öğrencinin yazdığına en uzun baştan uyan seçilir.
export function answerHint(expected: string, typedText: string): { allOk: boolean; parts: HintPart[]; extra: boolean; target: string; fixes: string[] } {
  let best: { allOk: boolean; parts: HintPart[]; extra: boolean; target: string; fixes: string[] } | null = null
  let bestK = -1
  for (const alt of splitAcceptedAnswers(expected)) {
    const { ok: allOk, k, tok, words, fixes } = matchAnswer(alt, typedText, normalizeAnswer)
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
    const res = { allOk, parts, extra: !allOk && okWords >= words.length, target: alt, fixes }
    if (allOk && !fixes.length) return res
    // Tam uyan cevap, yarım uyanların önündedir
    const rank = allOk ? Infinity : k
    if (rank > bestK) { bestK = rank; best = res }
  }
  return best ?? { allOk: false, parts: [], extra: false, target: expected, fixes: [] }
}
