// Cevap karşılaştırma: kısaltmaları açma, "//" ile birden çok doğru cevap, ipucu.
// Yetişkin ve çocuk ekranları aynı kuralı kullanır. (App.tsx'ten taşındı.)
import type { HintPart } from './types'

// İngilizce kısaltmaları açık haline çevirir, sadece cevap KONTROLÜ için
// (ekranda gösterilen metni değiştirmez). Böylece "hadn't" ile "had not",
// "don't" ile "do not" vb. öğrencinin cevabı doğru olduğu halde sırf
// kısaltma yazmadığı/yazdığı için yanlış sayılmaz. "'d" (had/would) ve "'s"
// (is/has) belirsiz olduğu için kasıtlı olarak bu listeye alınmadı.
export function expandContractions(s: string): string {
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

// Soru kartları diktesi (Dictation All) için ipucu: ünite diktesindeki gibi
// doğru yazılan kısım + bir ipucu kelimesi + kalanı gizli. Karşılaştırma,
// cevap kontrolüyle aynı kurala göre yapılır (normalizeAnswer: büyük-küçük
// harf, noktalama ve kısaltmalar – "I'm" = "I am" – fark etmez); ekranda
// ise cevabın kendi yazımı görünür. Birden çok kabul edilen cevap varsa
// öğrencinin yazdığına en uzun baştan uyan seçilir.
export function answerHint(expected: string, typedText: string): { allOk: boolean; parts: HintPart[]; extra: boolean; target: string } {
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
