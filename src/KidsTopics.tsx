// ─── Çocuk paneli: oyun haritası, maskot, sürpriz kutusu, yuva ───────────────
// Ömür ve Öztuğ'un paneli. İçerik A1/A2 ile AYNI tablolardan gelir:
//   Units tablosunda seviyesi "Çocuk" olan satırlar (kimlik C-U01, C-U02 …),
//   Grammar ve Drill tablolarında aynı kimlikle satırlar, kart kilitleri
//   aynı *_locked sütunlarından. Çocuğa özel sütunlar (Units):
//     cocuk      – kime görünür: omur / oztug / ikisi (boşsa ikisi)
//     tarih      – bu tarihten itibaren 14 gün "Yeni" sayılır
//     simge      – konunun simgesi (tek emoji)
//     onay       – öğretmen onayı: onay kutusu işaretli (TRUE / evet / 1 / doğru)
//                  ya da eski "tamam" = konu anlaşıldı; boş ya da başka = bekliyor
//     kitap_kodu – şimdilik haritada kullanılmıyor (kitap görev değil)
// Konu listesini App.tsx hazırlar (buildKidsTopics); bu dosya gösterir,
// öğrenci etkinliğine sayı yazar ve durakları kids_progress tablosuna kaydeder
// (kidsStore.ts). Kırmızı hiçbir yerde kullanılmaz; ceza yok, yalnızca ödül.
//
// İşleyiş (Hatice, 27 Kasım; 30 Kasım'da güncellendi):
//   • Ünite içi = DURAK LİSTESİ (harita değil), YUKARIDAN AŞAĞI. Duraklar: Sahne → Grammar →
//     Shadowing → Dictation → Drill → Çeviri (içeriği olanlar). Sahne kartının
//     iç kimliği "listen" (eski kayıtlar bu adla). Çeviri = Drill tablosundaki
//     cue_response maddeleri (Drill'den çıktı), iç kimliği "translate".
//   • Bütün duraklar hep görünür ve açık; sıradaki durak öne çıkar.
//   • Ünite başına TEK hediye: bütün duraklar ilk kez bitince sürpriz kutusu
//     (kids_progress'te "hediye" satırı). Hediye ünite sırasıyla değişir.
//   • Bütün duraklar bitince "Öğretmenin bakıyor"; çocuk istediği durağa
//     yeniden girebilir, yeni üniteye geçemez. Units'te onay işaretlenince
//     büyük kutlama + kupa, maskot büyür.
//   • Ana ekrandaki konu haritasında yalnızca geçilen konular + sıradaki
//     konu görünür; yeni ünite öğretmen onayıyla açılır. Üniteye giriş
//     YALNIZCA "Konu haritam"dan; ana ekrandaki kartın düğmesi yok.
//   • Görseller: Microsoft Fluent Emoji 3D (MIT), public/kids/ klasöründe.
//     Orka görseli Fluent balinasından boyandı – kendi maskotumuz gelince değişecek.

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode, CSSProperties } from 'react'
import type { Account } from './auth'
import type { UnutState } from './UnutmamaView'
import type { MemoryItem } from './memoryShared'
import InstallButton from './InstallButton'
import { createContext, useContext } from 'react'
import { useActivityPlace, activityStat, activityMiss, activitySpeech, bump } from './activityStore'
import { speechSupported, useShadowSpeech, ShadowWords, shadowCountText, useDrillSpeech, HighlightedSentence } from './speechInput'
import { checkDictation, buildNameSet, namesInSentence, dictNoteText } from './dictationCheck'
import { readKidsLocal, loadKidsProgress, saveKidsStep, stepKey } from './kidsStore'

// ── Veri biçimleri ───────────────────────────────────────────────────────────
export type KState = 'ok' | 'locked' | 'empty' | 'loading'
export interface KSeg { start: number; end: number; text: string }
export interface KGrammarSlot { slot: number; label: string; blocks: { type: string; content: string }[] }
export interface KDrillItem { topicId: string; topicLabel: string; instruction: string; model?: string; cue: string; expected: string; speech?: boolean }   // speech: Drill tablosundaki "konusma" sütununa göre mikrofon açık
export interface KColor { main: string; dark: string; soft: string; line: string; ink: string; bg: string }

export interface KidsTopic {
  id: string
  index: number
  title: string
  subtitle: string
  icon: string
  color: KColor
  isNew: boolean
  date: number | null
  locked: boolean
  bookCode: string
  approval: 'tamam' | ''   // Units'teki "onay" sütunu (onay kutusu)
  grammar: { state: KState; slots: KGrammarSlot[] }
  listen: { state: KState; url: string; segments: KSeg[] }
  dictation: { state: KState; url: string; segments: KSeg[]; namesShow?: string[]; namesAsk?: string[] }   // names*: Units'teki dictation_goster / dictation_sor
  shadowing: { state: KState; url: string; segments: KSeg[]; clips: string[]; speech?: boolean }   // speech: Units'teki shadowing_konusma (boş = açık)
  drill: { state: KState; items: KDrillItem[] }
  translate: { state: KState; items: KDrillItem[] }   // Drill tablosundaki cue_response maddeleri
  previewTags?: Partial<Record<'grammar' | 'listen' | 'dictation' | 'shadowing' | 'drill' | 'translate', string>>   // yalnızca öğretmen önizlemesinde
}

export type HintPart = { word: string; kind: 'ok' | 'hint' | 'mask' }
export interface KidsDeps {
  renderInline: (text: string) => ReactNode[]
  answerHint: (expected: string, typed: string) => { allOk: boolean; parts: HintPart[]; extra: boolean; target: string }
  showExpected: (expected: string) => string
}

// ── Yardımcılar (App.tsx de kullanır) ───────────────────────────────────────
export function normTr(s: string | undefined): string {
  return (s ?? '').trim().toLocaleLowerCase('tr')
    .replace(/ö/g, 'o').replace(/ü/g, 'u').replace(/ğ/g, 'g').replace(/ş/g, 's').replace(/ı/g, 'i').replace(/ç/g, 'c').replace(/â/g, 'a')
}

// 2026-11-19, 19.11.2026, 19/11/2026 → zaman damgası (yerel gün başı)
export function parseKidsDate(s: string | undefined): number | null {
  const v = (s ?? '').trim()
  if (!v) return null
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (m) return new Date(+m[1], +m[2] - 1, +m[3]).getTime()
  m = v.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})/)
  if (m) return new Date(+m[3], +m[2] - 1, +m[1]).getTime()
  return null
}

const PALETTE: Record<string, KColor> = {
  turuncu: { main: '#C2410C', dark: '#9A3412', soft: '#FFEDD5', line: '#FED7AA', ink: '#9A3412', bg: '#FFF8F1' },
  mavi: { main: '#1D4ED8', dark: '#1E3A8A', soft: '#DBEAFE', line: '#BFDBFE', ink: '#1E40AF', bg: '#F4F8FF' },
  pembe: { main: '#BE185D', dark: '#9D174D', soft: '#FCE7F3', line: '#FBCFE8', ink: '#9D174D', bg: '#FFF5FA' },
  yesil: { main: '#15803D', dark: '#14532D', soft: '#DCFCE7', line: '#BBF7D0', ink: '#166534', bg: '#F3FCF6' },
  mor: { main: '#6D28D9', dark: '#4C1D95', soft: '#EDE9FE', line: '#DDD6FE', ink: '#5B21B6', bg: '#F7F5FF' },
  sari: { main: '#B45309', dark: '#78350F', soft: '#FEF3C7', line: '#FDE68A', ink: '#92400E', bg: '#FFFBEB' },
}
const PALETTE_ORDER = ['turuncu', 'mavi', 'pembe', 'yesil', 'mor', 'sari']
// Tablodaki renk adı; boş ya da tanınmayan ad → sırayla bir renk
export function kidsColor(name: string | undefined, index: number): KColor {
  const n = normTr(name)
  return PALETTE[n] ?? PALETTE[PALETTE_ORDER[index % PALETTE_ORDER.length]]
}

// Ad uzantısızsa .webp; uzantılıysa (ör. cat-line.svg) olduğu gibi
const IMG = (n: string) => (n.includes('.') ? `/kids/${n}` : `/kids/${n}.webp`)
const MAP_IMG = '/kids/map-forest.webp'

// ── Çocuğa göre tema ─────────────────────────────────────────────────────────
type ChildArea = 'child_omur' | 'child_oztug'
interface KTheme {
  top: string; unitTop: string; page: string; ink: string; sub: string
  accent: string; accentSoft: string; ring: string; road: string
  mapBg: string; hill1: string; hill2: string; deco: [string, string, string]
  surprise: string; finale: string; nestBg: string; shadow: string; conf: string[]
}
const THEMES: Record<ChildArea, KTheme> = {
  // Ömür: pastel şeker pembesi + lavanta (önizleme v2)
  child_omur: {
    top: 'linear-gradient(155deg,#FFC2E2 0%,#FFD9EC 45%,#E2D4FF 100%)',
    unitTop: 'linear-gradient(150deg,#FFD9C2 0%,#FFC6E3 55%,#E3D2FF 100%)',
    page: '#FFF8FC', ink: '#3A1450', sub: '#5E4A6E', accent: '#B8236F', accentSoft: '#FFE3F1', ring: '#FF6FB5', road: '#FFB3D6',
    mapBg: 'linear-gradient(180deg,#E9E2FF 0%,#FFE6F2 46%,#FFF1E6 100%)', hill1: '#DDF6EC', hill2: '#C8F0DE',
    deco: ['blossom', 'tree', 'house'],
    surprise: 'linear-gradient(165deg,#FF9ACB 0%,#FFB8DA 40%,#C9A8FF 100%)',
    finale: 'linear-gradient(165deg,#FFC2E2 0%,#E2C8FF 55%,#B9DCFF 100%)',
    nestBg: 'linear-gradient(180deg,#FFE3F1 0%,#FFF1E6 58%,#E2FAF3 100%)',
    shadow: 'rgba(110,40,130,.35)', conf: ['#FF9FCF', '#B9A4FF', '#8CCBFF', '#FFD66B', '#7FE0C2', '#FFB98F', '#FFFFFF'],
  },
  // Öztuğ: mavi ağırlıklı, deniz
  child_oztug: {
    top: 'linear-gradient(155deg,#9FD8FF 0%,#C7E9FF 45%,#C9D4FF 100%)',
    unitTop: 'linear-gradient(150deg,#B5F0E6 0%,#A9DCFF 55%,#C6CCFF 100%)',
    page: '#F4FAFF', ink: '#0F2A4A', sub: '#3E5A78', accent: '#1F6AA8', accentSoft: '#E1F1FF', ring: '#3FA3F0', road: '#8FD0FF',
    mapBg: 'linear-gradient(180deg,#E3F4FF 0%,#C9EBFF 50%,#A7DDF7 100%)', hill1: '#8FD0F2', hill2: '#6EC0EA',
    deco: ['tropical', 'coral', 'island'],
    surprise: 'linear-gradient(165deg,#5FC0FF 0%,#9FD8FF 40%,#A9B4FF 100%)',
    finale: 'linear-gradient(165deg,#B5F0E6 0%,#A9DCFF 55%,#C6CCFF 100%)',
    nestBg: 'linear-gradient(180deg,#CDEEFF 0%,#86CBF2 55%,#4FA6DB 100%)',
    shadow: 'rgba(20,70,130,.35)', conf: ['#8CCBFF', '#7FE0C2', '#FFD66B', '#B9A4FF', '#FFFFFF', '#5FB8F5', '#FFB98F'],
  },
}

// ── Duraklar ─────────────────────────────────────────────────────────────────
// "listen" = Sahne kartı (iç kimlik eski kayıtlar için değişmedi)
const ORDER = ['listen', 'grammar', 'shadowing', 'dictation', 'drill', 'translate'] as const
type KCard = typeof ORDER[number]
const STOP: Record<KCard, { label: string; sub: string; img: string; ring: string; tint: string; deep: string; desc: string }> = {
  grammar: { label: 'Grammar', sub: 'Kuralı öğren', img: 'books', ring: '#B9A4FF', tint: '#F0EAFF', deep: '#5B3FC4', desc: 'Kısa bir kural, bol örnek. Cümlelerin yanındaki düğmeye dokun, dinleyerek öğren.' },
  listen: { label: 'Sahne', sub: 'Hikâyeyi izle ve dinle', img: 'headphone', ring: '#8CCBFF', tint: '#E6F4FF', deep: '#1F6AA8', desc: 'Hikâyeyi izle, yazıyı takip et. Sonuna kadar izleyince durak biter.' },
  dictation: { label: 'Dictation', sub: 'Dinle ve yaz', img: 'pencil', ring: '#FFD66B', tint: '#FFF6D6', deep: '#8A5A0B', desc: 'Duyduğun cümleyi yaz. Takılırsan ipucu gelir.' },
  shadowing: { label: 'Shadowing', sub: 'Dinle ve tekrar et', img: 'mic', ring: '#7FE0C2', tint: '#E2FAF3', deep: '#137259', desc: 'Cümleyi dinle, aynı melodiyle sen de yüksek sesle söyle.' },
  drill: { label: 'Drill', sub: 'Oyna ve pekiştir', img: 'target', ring: '#FF9FCF', tint: '#FFE3F1', deep: '#B8236F', desc: 'Cümleleri sen kur. Her doğru cevapta yıldız kazanırsın.' },
  translate: { label: 'Çeviri', sub: 'Bunu İngilizce yaz', img: 'speech', ring: '#FFB98F', tint: '#FFEEE3', deep: '#B4501C', desc: 'Türkçe cümleyi oku, İngilizcesini sen yaz. Her doğru cevapta yıldız kazanırsın.' },
}
// Kart ekranlarının renkleri (eski CARD_META ile aynı adlar)
const CARD_META: Record<KCard, { label: string; sub: string; bg: string }> = {
  grammar: { label: 'Grammar', sub: 'Kuralı öğren', bg: STOP.grammar.deep },
  listen: { label: 'Sahne', sub: 'Hikâyeyi izle ve dinle', bg: STOP.listen.deep },
  dictation: { label: 'Dictation', sub: 'Dinle ve yaz', bg: STOP.dictation.deep },
  drill: { label: 'Drill', sub: 'Oyna ve pekiştir', bg: STOP.drill.deep },
  shadowing: { label: 'Shadowing', sub: 'Dinle ve tekrar et', bg: STOP.shadowing.deep },
  translate: { label: 'Çeviri', sub: 'Bunu İngilizce yaz', bg: STOP.translate.deep },
}
// Öğrenci etkinliğindeki kart adları (StudentActivity.tsx ile aynı)
const ACT_CARD: Record<KCard, string> = { grammar: 'grammar', listen: 'audio', dictation: 'dictation', drill: 'drill', shadowing: 'shadowing', translate: 'translate' }

// ── Maskotlar ────────────────────────────────────────────────────────────────
interface Reward { img: string; name: string }
interface Mascot {
  base: string; happy: string; play: string; heartImg: string; toy: string; sound: string; label: string
  my: string; to: string; of: string; give: string   // Kedin / Kedine / Kedinin / Kediye ver
  stages: [string, string, string]
  rewards: Reward[]   // ünite başına tek hediye; ünite sırasıyla dönerek
  guests: Reward[]
}
const MASCOTS: Record<ChildArea, Mascot> = {
  child_omur: {
    // Figma Make'teki çizgi kedi (yer tutucu; kendi maskot görsellerimiz gelince değişecek)
    base: 'cat-line.svg', happy: 'cat-line.svg', play: 'cat-line.svg', heartImg: 'heart-pink', toy: 'yarn', sound: 'Miyav!', label: 'Kedi',
    my: 'Kedin', to: 'Kedine', of: 'Kedinin', give: 'Kediye ver',
    stages: ['Yeni doğmuş yavru kedi', 'Yavru kedi', 'Genç kedi'],
    rewards: [{ img: 'fish', name: 'Balık' }, { img: 'milk', name: 'Süt' }, { img: 'yarn', name: 'Yün yumağı' }, { img: 'bell', name: 'Zil' }, { img: 'ribbon', name: 'Kurdele' }],
    guests: [{ img: 'dog', name: 'Yavru köpek' }, { img: 'rabbit', name: 'Tavşan' }, { img: 'hatch', name: 'Civciv' }],
  },
  child_oztug: {
    base: 'orca', happy: 'orca', play: 'orca', heartImg: 'heart-blue', toy: 'bubbles', sound: 'Fışşş!', label: 'Orka',
    my: "Orka'n", to: "Orka'na", of: "Orka'nın", give: "Orka'ya ver",
    stages: ['Yeni doğmuş orka', 'Yavru orka', 'Genç orka'],
    rewards: [{ img: 'fish', name: 'Balık' }, { img: 'squid', name: 'Kalamar' }, { img: 'shell', name: 'Deniz kabuğu' }, { img: 'coral', name: 'Mercan' }, { img: 'bubbles', name: 'Baloncuk' }],
    guests: [{ img: 'dolphin', name: 'Yunus' }, { img: 'seal', name: 'Fok' }, { img: 'tropical', name: 'Renkli balık' }],
  },
}

// ── Ünite durumu ─────────────────────────────────────────────────────────────
type UStatus = 'empty' | 'progress' | 'waiting' | 'complete'
interface UInfo { stops: KCard[]; done: KCard[]; next: KCard | null; focus: KCard | null; status: UStatus; celebrated: boolean; gift: boolean }
function unitInfo(t: KidsTopic, done: Set<string>): UInfo {
  const stops = ORDER.filter(k => t[k].state === 'ok' || t[k].state === 'loading')
  const dn = stops.filter(k => done.has(stepKey(t.id, k)))
  const next = stops.find(k => !done.has(stepKey(t.id, k))) ?? null
  let status: UStatus
  if (stops.length === 0) status = 'empty'
  else if (next) status = 'progress'
  else status = t.approval === 'tamam' ? 'complete' : 'waiting'
  return { stops, done: dn, next, focus: next, status, celebrated: done.has(stepKey(t.id, 'kutlama')), gift: done.has(stepKey(t.id, 'hediye')) }
}
// ── Öğretmen önizlemesi: altı durak her zaman görünür (30 Kasım) ─────────────
// Yapıya karar verirken Hatice her durağı görmeli. İçeriği olan ama çocuklara
// kapalı durak gerçek içeriğiyle, içeriği olmayan durak ÖRNEK içerikle açılır;
// kartın başlığında etiket görünür. Çocukların ekranı değişmez.
const SAMPLE_SEGS: KSeg[] = [
  { start: 0, end: 2.5, text: 'Ömür: I have a cat.' },
  { start: 2.5, end: 5, text: "Öztuğ: I don't have a cat." },
  { start: 5, end: 7.5, text: 'Ömür: Do you have a dog?' },
  { start: 7.5, end: 10, text: "Öztuğ: No, I don't. I have a bee!" },
  { start: 10, end: 12.5, text: 'Ömür: Does it have a home?' },
  { start: 12.5, end: 15, text: 'Öztuğ: Yes, it does.' },
]
const SAMPLE_LINES: KSeg[] = [
  { start: 0, end: 2, text: 'I have a cat.' },
  { start: 2, end: 4, text: "I don't have a dog." },
  { start: 4, end: 6, text: 'She has a bee.' },
]
function withPreviewSamples(t: KidsTopic): KidsTopic {
  const tags: NonNullable<KidsTopic['previewTags']> = {}
  const pick = <T extends { state: KState }>(k: keyof NonNullable<KidsTopic['previewTags']>, cur: T, has: boolean, sample: T): T => {
    if (cur.state === 'ok' || cur.state === 'loading') return cur
    if (has) { tags[k] = 'Önizleme · çocuklara kapalı'; return { ...cur, state: 'ok' } }
    tags[k] = 'Örnek içerik · gerçeği henüz yok'
    return { ...sample, state: 'ok' }
  }
  const di = (instruction: string, cue: string, expected: string, model?: string): KDrillItem => ({ topicId: t.id, topicLabel: t.title, instruction, model, cue, expected })
  const out: KidsTopic = {
    ...t,
    grammar: pick('grammar', t.grammar, t.grammar.slots.length > 0, { state: 'ok', slots: [{ slot: 1, label: 'have / has', blocks: [
      { type: 'HEADER', content: 'have / has' },
      { type: 'TEXT', content: 'I have a cat.\nYou have a dog.\nShe has a bee.' },
      { type: 'NOTE', content: 'he / she / it → has' },
    ] }] }),
    listen: pick('listen', t.listen, !!t.listen.url || t.listen.segments.length > 0, { state: 'ok', url: '', segments: SAMPLE_SEGS }),
    shadowing: pick('shadowing', t.shadowing, t.shadowing.segments.length > 0, { state: 'ok', url: '', segments: SAMPLE_LINES, clips: [] }),
    dictation: pick('dictation', t.dictation, t.dictation.segments.length > 0, { state: 'ok', url: '', segments: SAMPLE_LINES }),
    drill: pick('drill', t.drill, t.drill.items.length > 0, { state: 'ok', items: [
      di('Örnekteki gibi yaz', 'a dog', 'I have a dog.', 'I have a cat.'),
      di('Örnekteki gibi yaz', 'a bee', 'I have a bee.', 'I have a cat.'),
    ] }),
    translate: pick('translate', t.translate, t.translate.items.length > 0, { state: 'ok', items: [
      di('Bunu İngilizce yaz', 'Benim bir kedim var.', 'I have a cat.'),
      di('Bunu İngilizce yaz', 'Senin köpeğin var mı?', 'Do you have a dog?'),
    ] }),
  }
  out.previewTags = tags
  return out
}

// ── Öğretmen önizlemesinde DURUM SEÇİCİ (giriş ekranındaki kutu) ───────────
// Hatice her senaryoyu görmeli. Yalnızca persist=false iken etkili; hiçbir şey
// kaydedilmez. "long" = 8 ünitelik örnek harita (5 bitmiş, 6. yarıda, 7–8 sonra).
export type KidsScenario = 'start' | 'waiting' | 'approved' | 'long'
const SAMPLE_UNITS: [string, string][] = [['My Dog', '🐶'], ['Hello!', '👋'], ['My Family', '👪'], ['At School', '🏫'], ['My Day', '☀️'], ['My Toys', '🧸'], ['Colours', '🎨']]
function sampleUnit(n: number, index: number): KidsTopic {
  const [title, icon] = SAMPLE_UNITS[n % SAMPLE_UNITS.length]
  const empty = { state: 'empty' as KState }
  return {
    id: `ORNEK-${n + 1}`, index, title, subtitle: 'Örnek ünite · gerçeği henüz yok', icon,
    color: kidsColor('', index), isNew: false, date: null, locked: false, bookCode: '', approval: '',
    grammar: { ...empty, slots: [] }, listen: { ...empty, url: '', segments: [] },
    dictation: { ...empty, url: '', segments: [] }, shadowing: { ...empty, url: '', segments: [], clips: [] },
    drill: { ...empty, items: [] }, translate: { ...empty, items: [] },
  }
}
function scenarioTopics(raw: KidsTopic[], sc: KidsScenario): KidsTopic[] {
  const open = raw.filter(t => !t.locked)
  if (sc === 'approved') {
    const out = raw.map(t => (t === open[0] ? { ...t, approval: 'tamam' as const } : t))
    if (open.length < 2) out.push(sampleUnit(0, raw.length))
    return out
  }
  if (sc === 'long') {
    const out = raw.map(t => ({ ...t }))
    let n = 0
    while (out.filter(t => !t.locked).length < 8) out.push(sampleUnit(n++, out.length))
    out.filter(t => !t.locked).slice(0, 5).forEach(t => { t.approval = 'tamam' })
    return out
  }
  return raw
}
// Önizlemede bitmiş sayılacak duraklar (altı durak her zaman açık: withPreviewSamples)
function scenarioDone(topics: KidsTopic[], sc: KidsScenario): Set<string> {
  const s = new Set<string>()
  const open = topics.filter(t => !t.locked)
  const all = (t: KidsTopic) => { ORDER.forEach(k => s.add(stepKey(t.id, k))); s.add(stepKey(t.id, 'hediye')) }
  if ((sc === 'waiting' || sc === 'approved') && open[0]) all(open[0])
  if (sc === 'long') {
    open.slice(0, 5).forEach(t => { all(t); s.add(stepKey(t.id, 'kutlama')) })
    if (open[5]) ORDER.slice(0, 3).forEach(k => s.add(stepKey(open[5].id, k)))
  }
  return s
}

// Ünitenin hediyesi: maskotun hediye listesinden ünite sırasıyla
const giftIndex = (t: KidsTopic, m: Mascot) => ((t.index % m.rewards.length) + m.rewards.length) % m.rewards.length
// Konu haritasında görünenler: geçilen konular + sıradaki konu (sonrası gizli).
// Yeni ünite yalnızca öğretmen onaylayınca açılır (30 Kasım): öğretmen
// bakarken çocuk o ünitede kalır, durakları yeniden oynayabilir.
function visibleTopics(topics: KidsTopic[], done: Set<string>): { t: KidsTopic; inf: UInfo }[] {
  const out: { t: KidsTopic; inf: UInfo }[] = []
  for (const t of topics) {
    if (t.locked) continue
    const inf = unitInfo(t, done)
    out.push({ t, inf })
    if (inf.status !== 'complete') break
  }
  return out
}
// per: maskotun hediye listesindeki sırayla, her hediyeden kaç tane
interface Counts { per: number[]; total: number; trophies: number }
function countRewards(topics: KidsTopic[], done: Set<string>, m: Mascot): Counts {
  const per = m.rewards.map(() => 0)
  for (const t of topics) if (done.has(stepKey(t.id, 'hediye'))) per[giftIndex(t, m)]++
  const trophies = topics.filter(t => !t.locked && unitInfo(t, done).status === 'complete').length
  const total = per.reduce((a, b) => a + b, 0)
  return { per, total, trophies }
}
const stageOf = (trophies: number) => (trophies >= 3 ? 2 : trophies >= 1 ? 1 : 0)
const STAGE_SCALE = [0.72, 0.86, 1]

// ── Harita geometrisi (dikey zikzak yol, YUKARIDAN AŞAĞI) ────────────────────
// İlk durak en üstte; yol aşağı iner. "top" = yolun sonu (kupa / kum saati),
// adı eski; artık en altta duruyor. endRoom: son duraktan sonra alttaki boşluk.
interface Pt { x: number; y: number }
interface Geo { vw: number; vh: number; pts: Pt[]; top: Pt; start: Pt }
function geo(n: number, step = 122, endRoom = 175): Geo {
  const vw = 360
  const vh = 110 + Math.max(0, n - 1) * step + endRoom
  const pts = Array.from({ length: n }, (_, i) => ({ x: i % 2 === 0 ? 96 : 264, y: 110 + i * step }))
  return { vw, vh, pts, top: { x: n % 2 === 0 ? 96 : 264, y: vh - 82 }, start: { x: 34, y: 6 } }
}
const curve = (a: Pt, b: Pt) => `M${a.x} ${a.y} C ${a.x} ${a.y + 72}, ${b.x} ${b.y - 72}, ${b.x} ${b.y}`
const pct = (v: number, of: number) => `${(v / of) * 100}%`

// Geniş ekran (tablet yatay / bilgisayar)
function useWide(): boolean {
  const q = '(min-width: 900px)'
  const [wide, setWide] = useState(() => { try { return window.matchMedia(q).matches } catch { return false } })
  useEffect(() => {
    let mq: MediaQueryList
    try { mq = window.matchMedia(q) } catch { return undefined }
    const on = () => setWide(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [])
  return wide
}

// ── Stil ─────────────────────────────────────────────────────────────────────
const KIDS_CSS = `
@import url('https://fonts.googleapis.com/css2?family=Fredoka:wght@500;600;700&family=Nunito:wght@600;700;800&display=swap');
.kd{min-height:100vh;box-sizing:border-box;font-family:'Nunito',system-ui,sans-serif;-webkit-tap-highlight-color:transparent;overflow-x:hidden}
.kd *{box-sizing:border-box}
.kd button{font-family:inherit}
.kd-in{max-width:560px;margin:0 auto;padding:22px 18px 40px;display:flex;flex-direction:column;gap:18px}
.kd-h,.kd-f{font-family:'Fredoka','Nunito',sans-serif;font-weight:600;margin:0;line-height:1.05;letter-spacing:-.01em}
.kd-wrap{max-width:1180px;margin:0 auto}
.kd-hbody{display:flex;flex-direction:column;gap:18px;padding:0 18px 36px;margin-top:-92px;position:relative}
.kd-ubody{display:flex;flex-direction:column;gap:18px;padding:0 18px 36px;margin-top:-26px;position:relative}
.kd-col{display:flex;flex-direction:column;gap:18px;min-width:0}
.kd-uhead{display:flex;flex-direction:column;gap:14px}
.kd-hud{gap:6px;padding:7px 12px}
.kd-hudav{display:none!important}
.kd-hudhearts{zoom:.6}
@media (min-width:600px){.kd-hud{gap:10px;padding:6px 14px 6px 6px}.kd-hudav{display:flex!important;width:42px;height:42px}.kd-hudhearts{zoom:1}}
.kd-sdot{width:34px;height:34px;border-width:3px!important}
.kd-sline{left:15px}
.kd-sico{width:48px;height:48px;border-radius:15px!important}
.kd-sico img{width:30px;height:30px}
.kd-stitle{font-size:19px}
.kd-ssub{font-size:14px}
.kd-stag{min-width:60px;padding:8px 12px!important;font-size:15px!important}
@media (min-width:900px){
 .kd-hbody{display:grid;grid-template-columns:420px minmax(0,1fr);column-gap:28px;align-items:start;padding:0 32px 40px;margin-top:-96px}
 .kd-ubody{display:grid;grid-template-columns:minmax(0,480px) minmax(0,1fr);column-gap:28px;align-items:start;padding:0 32px 40px}
 .kd-ulist{grid-template-columns:minmax(0,1.35fr) minmax(0,1fr)}
 .kd-uhead{flex-direction:row;align-items:center;justify-content:space-between}
 .kd-sdot{width:46px;height:46px;border-width:4px!important}
 .kd-sline{left:21px}
 .kd-sico{width:60px;height:60px;border-radius:18px!important}
 .kd-sico img{width:38px;height:38px}
 .kd-stitle{font-size:22px}
 .kd-ssub{font-size:15px}
 .kd-stag{min-width:84px;padding:10px 16px!important;font-size:17px!important}
}
.kd-tap{transition:transform .15s ease,box-shadow .15s ease;cursor:pointer;border:none;text-align:left;color:inherit;font:inherit}
@media (hover:hover){.kd-tap:hover{transform:translateY(-2px)}}
.kd-tap:active{transform:scale(.97)}
.kd-tap:disabled{cursor:default;transform:none}
.kd-lift{transition:transform .28s cubic-bezier(.2,.9,.3,1.2),box-shadow .28s ease}
@media (hover:hover){.kd-lift:hover{transform:translateY(-4px);box-shadow:0 22px 40px -16px rgba(80,40,120,.38)}}
.kd-lift:active{transform:translateY(0) scale(.98)}
.kd-btn{position:relative;overflow:hidden;cursor:pointer;border:none;transition:transform .2s ease,filter .2s ease}
.kd-btn::after{content:'';position:absolute;top:0;left:-70%;width:45%;height:100%;background:linear-gradient(100deg,rgba(255,255,255,0),rgba(255,255,255,.55),rgba(255,255,255,0));transform:skewX(-20deg);transition:left .7s ease}
@media (hover:hover){.kd-btn:hover::after{left:140%}.kd-btn:hover{filter:brightness(1.06)}}
.kd-btn:active{transform:scale(.96)}
.kd-btn:disabled{cursor:not-allowed;filter:grayscale(.4);opacity:.7}
.kd-ndw{position:absolute;z-index:3;transform:translate(-50%,-50%)}
.kd-nd{transition:transform .3s cubic-bezier(.3,1.7,.5,1),box-shadow .3s}
@media (hover:hover){.kd-nd:hover{transform:scale(1.1) rotate(-4deg)}}
.kd-nd:active{transform:scale(.95)}
.kd-tip{position:absolute;bottom:calc(100% + 10px);left:50%;transform:translate(-50%,6px);opacity:0;pointer-events:none;transition:opacity .2s,transform .2s;white-space:nowrap;padding:6px 12px;border-radius:12px;background:#2A1838;color:#FFFFFF;font-size:13px;font-weight:800;z-index:9}
@media (hover:hover){.kd-ndw:hover .kd-tip{opacity:1;transform:translate(-50%,0)}}
.kd-back{display:flex;align-items:center;gap:6px;min-height:46px;padding:0 16px;border-radius:14px;background:#FFFFFF;font-size:16px;font-weight:800;color:#3B3650;cursor:pointer;align-self:flex-start}
.kd-big{text-align:center;min-height:60px;border-radius:18px;border:none;font-family:'Fredoka',sans-serif;font-size:23px;font-weight:600;cursor:pointer;color:#FFFFFF;padding:0 24px}
.kd-big:disabled{background:#E9E4EC !important;color:#6B6580 !important;cursor:not-allowed}
.kd-soft{text-align:center;min-height:50px;border-radius:16px;background:#FFFFFF;font-size:16px;font-weight:800;cursor:pointer;padding:0 18px}
.kd-input{width:100%;min-height:62px;padding:10px 18px;border-radius:18px;outline:none;font-family:'Fredoka',sans-serif;font-size:24px;font-weight:500;color:#1E1B2E;background:#FFFFFF}
.kd-chip{padding:4px 10px;border-radius:10px;font-family:'Fredoka',sans-serif;font-size:20px;font-weight:600}
@keyframes kdwig{0%,100%{transform:rotate(0)}25%{transform:rotate(-8deg)}75%{transform:rotate(8deg)}}
@keyframes kdpop{0%{transform:scale(.6);opacity:0}70%{transform:scale(1.06)}100%{transform:scale(1);opacity:1}}
@keyframes kdbob{0%,100%{transform:translateY(0)}50%{transform:translateY(-7px)}}
@keyframes kdshake{0%,100%{transform:translateX(0)}25%{transform:translateX(-6px)}75%{transform:translateX(6px)}}
@keyframes kdstar{0%{transform:scale(.2) rotate(-30deg);opacity:0}60%{transform:scale(1.25) rotate(8deg);opacity:1}100%{transform:scale(1) rotate(0)}}
@keyframes kdfall{0%{transform:translateY(-20px) rotate(0);opacity:1}100%{transform:translateY(105vh) rotate(620deg);opacity:.9}}
@keyframes kdpulse{0%,100%{transform:scale(1)}50%{transform:scale(1.06)}}
@keyframes kdfloaty{0%,100%{transform:translate(0,0)}50%{transform:translate(10px,-6px)}}
@keyframes kddrift{0%{transform:translateX(-30px)}100%{transform:translateX(30px)}}
@keyframes kdtwinkle{0%,100%{transform:scale(.85) rotate(0);opacity:.7}50%{transform:scale(1.1) rotate(12deg);opacity:1}}
@keyframes kdring{0%,100%{box-shadow:0 0 0 0 var(--kd-ring,rgba(255,111,181,.55)),0 12px 24px -8px rgba(80,40,120,.4)}50%{box-shadow:0 0 0 12px rgba(255,255,255,0),0 12px 24px -8px rgba(80,40,120,.4)}}
@keyframes kdhop{0%,100%{transform:translateY(0) rotate(0)}30%{transform:translateY(-30px) rotate(-8deg)}60%{transform:translateY(0) rotate(4deg)}80%{transform:translateY(-8px)}}
@keyframes kdbreathe{0%,100%{transform:scale(1,1) rotate(-6deg)}50%{transform:scale(1.03,1.06) rotate(-6deg)}}
@keyframes kdzz{0%{transform:translate(0,6px) scale(.7);opacity:0}30%{opacity:1}100%{transform:translate(14px,-22px) scale(1.05);opacity:0}}
@keyframes kdheartup{0%{transform:translateY(0) scale(.4);opacity:0}25%{opacity:1;transform:translateY(-10px) scale(1)}100%{transform:translateY(-60px) scale(.8);opacity:0}}
@keyframes kdbubble{0%{transform:scale(.3);opacity:0}20%{transform:scale(1.12);opacity:1}80%{transform:scale(1);opacity:1}100%{transform:scale(.9);opacity:0}}
@keyframes kdroll{0%{left:-18%;transform:rotate(0)}100%{left:110%;transform:rotate(1000deg)}}
@keyframes kdrise{0%{transform:translateY(0) scale(.6);opacity:0}15%{opacity:1}100%{transform:translateY(-420px) scale(1.1);opacity:0}}
@keyframes kdpeek{0%{transform:translateX(120%) rotate(-14deg)}20%{transform:translateX(18%) rotate(-14deg)}35%{transform:translateX(22%) rotate(-6deg)}80%{transform:translateX(18%) rotate(-14deg)}100%{transform:translateX(120%) rotate(-14deg)}}
@keyframes kdscr{0%,10%{stroke-dashoffset:120;opacity:0}30%{stroke-dashoffset:0;opacity:.9}80%{opacity:.75}100%{stroke-dashoffset:0;opacity:0}}
@keyframes kdslide{0%{transform:translateX(-120%)}40%,60%{transform:translateX(0)}100%{transform:translateX(130%)}}
@keyframes kdfade{0%{opacity:0}100%{opacity:1}}
@keyframes kdsheet{0%{transform:translateY(100%)}100%{transform:translateY(0)}}
@keyframes kdgift{0%,100%{transform:rotate(0) scale(1)}10%{transform:rotate(-9deg) scale(1.04)}20%{transform:rotate(9deg) scale(1.04)}30%{transform:rotate(-6deg)}40%{transform:rotate(6deg)}50%{transform:rotate(0)}}
@keyframes kdpopin{0%{transform:scale(.2) rotate(-20deg);opacity:0}65%{transform:scale(1.15) rotate(5deg);opacity:1}100%{transform:scale(1) rotate(0)}}
@keyframes kdspin{0%{transform:translate(-50%,-50%) rotate(0)}100%{transform:translate(-50%,-50%) rotate(360deg)}}
.kd-wig{animation:kdwig 2.4s ease-in-out infinite;transform-origin:50% 80%;display:inline-block}
.kd-pop{animation:kdpop .5s ease-out both}
.kd-bob{animation:kdbob 3s ease-in-out infinite;display:inline-block}
.kd-shake{animation:kdshake .35s ease-in-out}
.kd-star{animation:kdstar .6s ease-out both}
.kd-pulse{animation:kdpulse 1.2s ease-in-out infinite}
.kd-floaty{animation:kdfloaty 7s ease-in-out infinite}
.kd-drift{animation:kddrift 9s ease-in-out infinite alternate}
.kd-twinkle{animation:kdtwinkle 2.6s ease-in-out infinite}
.kd-ring{animation:kdring 1.8s ease-in-out infinite}
.kd-hop{animation:kdhop .9s ease-out;display:block}
.kd-idle{animation:kdbob 3.2s ease-in-out infinite;display:block}
.kd-sleep{animation:kdbreathe 2.8s ease-in-out infinite;transform-origin:50% 100%;display:block;filter:saturate(.8) brightness(.97)}
.kd-zz{animation:kdzz 2.2s ease-out infinite}
.kd-heartup{animation:kdheartup 1.5s ease-out both}
.kd-bubble{animation:kdbubble 1.6s ease-out both;transform-origin:0% 100%}
.kd-roll{animation:kdroll 4s cubic-bezier(.4,.1,.6,.9) both}
.kd-rise{animation:kdrise 3.6s ease-out both}
.kd-peek{animation:kdpeek 4.2s ease-in-out both}
.kd-scr{stroke-dasharray:120;animation:kdscr 4s ease-out both}
.kd-slide{animation:kdslide 4.2s ease-in-out both}
.kd-fade{animation:kdfade .35s ease-out both}
.kd-sheet{animation:kdsheet .45s cubic-bezier(.2,1,.3,1) both}
.kd-gift{animation:kdgift 1.4s ease-in-out infinite}
.kd-popin{animation:kdpopin .7s cubic-bezier(.3,1.5,.5,1) both}
.kd-rays{position:absolute;left:50%;top:44%;width:1100px;height:1100px;border-radius:50%;background:repeating-conic-gradient(rgba(255,255,255,.22) 0 10deg,rgba(255,255,255,0) 10deg 24deg);animation:kdspin 26s linear infinite;pointer-events:none;-webkit-mask-image:radial-gradient(circle,#000 0,transparent 62%);mask-image:radial-gradient(circle,#000 0,transparent 62%)}
.kd-cf{position:fixed;top:-30px;width:10px;height:14px;border-radius:3px;animation:kdfall 2.4s cubic-bezier(.3,.2,.6,1) both;pointer-events:none;z-index:120}
.kd-overlay{position:fixed;inset:0;z-index:100;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;padding:30px;text-align:center;overflow:hidden}
@media (prefers-reduced-motion: reduce){.kd-wig,.kd-pop,.kd-bob,.kd-shake,.kd-star,.kd-pulse,.kd-floaty,.kd-drift,.kd-twinkle,.kd-ring,.kd-hop,.kd-idle,.kd-sleep,.kd-zz,.kd-gift,.kd-rays,.kd-roll,.kd-rise,.kd-peek,.kd-slide{animation:none}.kd-cf{display:none}.kd-tap,.kd-lift,.kd-nd{transition:none}}
`

function KidsStyle() { return <style>{KIDS_CSS}</style> }

// ── Küçük parçalar ───────────────────────────────────────────────────────────
function Chevron({ color = '#FFFFFF', size = 26 }: { color?: string; size?: number }) {
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
}
function StarIcon({ size = 24, className }: { size?: number; className?: string }) {
  return <svg className={className} aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="#F59E0B" stroke="#B45309" strokeWidth="1.3" strokeLinejoin="round"><path d="M12 2.5l2.9 6 6.6.8-4.9 4.5 1.3 6.5L12 17l-5.9 3.3 1.3-6.5L2.5 9.3l6.6-.8z" /></svg>
}
function CheckBadge({ color, size = 28 }: { color: string; size?: number }) {
  return (
    <span aria-hidden="true" style={{ position: 'absolute', top: -4, right: -4, width: size, height: size, borderRadius: '50%', background: color, border: '3px solid #FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
      <svg width={size / 2} height={size / 2} viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12l5 5 9-10" /></svg>
    </span>
  )
}
function RoundBack({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <button className="kd-btn" onClick={onClick} aria-label={label} style={{ width: 48, height: 48, borderRadius: '50%', background: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 6px 14px -8px rgba(40,20,60,.5)', flexShrink: 0 }}>
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2A1838" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
    </button>
  )
}
function BackButton({ label, line, onClick }: { label: string; line: string; onClick: () => void }) {
  return (
    <button className="kd-back kd-tap" onClick={onClick} style={{ border: `2px solid ${line}` }}>
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#3B3650" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M15 6l-6 6 6 6" /></svg>
      {label}
    </button>
  )
}

const CF_COLORS = ['#FF9FCF', '#B9A4FF', '#8CCBFF', '#FFD66B', '#7FE0C2', '#FFB98F']
// Konfeti (hareket azaltma açıkken görünmez)
function Confetti({ burst, colors = CF_COLORS, n = 34 }: { burst: number; colors?: string[]; n?: number }) {
  const [on, setOn] = useState(0)
  useEffect(() => {
    if (!burst) return undefined
    setOn(burst)
    const t = window.setTimeout(() => setOn(0), 3200)
    return () => window.clearTimeout(t)
  }, [burst])
  if (!on) return null
  return (
    <div aria-hidden="true">
      {Array.from({ length: n }, (_, i) => (
        <span key={`${on}-${i}`} className="kd-cf" style={{ left: `${(i * 37) % 100}%`, background: colors[i % colors.length], animationDelay: `${(i % 7) * 0.09}s`, width: `${8 + (i % 3) * 4}px`, height: `${10 + (i % 4) * 3}px`, borderRadius: i % 3 === 0 ? '50%' : '3px' }} />
      ))}
    </div>
  )
}
function Dots({ total, current, done, color }: { total: number; current: number; done: boolean; color: string }) {
  if (total > 14) {
    const pct = Math.round(((current + (done ? 1 : 0)) / total) * 100)
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ flex: 1, height: 12, borderRadius: 999, background: '#FFFFFF', border: `2px solid ${color}`, overflow: 'hidden' }}>
          <div style={{ width: `${pct}%`, height: '100%', background: color, transition: 'width .3s' }} />
        </div>
        <span style={{ fontWeight: 800, fontSize: 15 }}>{Math.min(current + 1, total)} / {total}</span>
      </div>
    )
  }
  return (
    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
      {Array.from({ length: total }, (_, j) => (
        <span key={j} style={{ width: 14, height: 14, borderRadius: '50%', border: `2px solid ${color}`, background: j < current || (j === current && done) ? color : j === current ? `${color}55` : '#FFFFFF' }} />
      ))}
    </div>
  )
}

function StarCounter({ n }: { n: number }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 999, background: '#FFFFFF', border: '2px solid #FDE68A' }} aria-label={`${n} yıldız`}>
      <StarIcon />
      <span className="kd-h" style={{ fontSize: 20 }}>{n}</span>
    </div>
  )
}

// Yanlışta kelime kelime ipucu: doğru kısım, yeşil ipucu kelimesi, kalanı noktalı
function HintRow({ parts }: { parts: HintPart[] }) {
  return (
    <div style={{ marginTop: 8, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
      {parts.map((p, i) => (
        <span key={i} className="kd-chip" style={p.kind === 'ok' ? { background: '#FFFFFF', color: '#3B3650' } : p.kind === 'hint' ? { background: '#BBF7D0', color: '#166534' } : { background: '#FFEDD5', color: '#C2410C' }}>
          {p.kind === 'mask' ? '•'.repeat(Math.max(2, Math.min(10, p.word.length))) : p.word}
        </span>
      ))}
    </div>
  )
}

function DoneBox({ title, line, color, onAgain, onBack, backLabel }: { title: string; line: string; color: string; onAgain?: () => void; onBack: () => void; backLabel: string }) {
  return (
    <div className="kd-pop" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: '30px 20px', borderRadius: 28, background: '#FFFFFF', textAlign: 'center' }}>
      <StarIcon size={104} className="kd-star" />
      <div className="kd-h" style={{ fontSize: 36, color }}>{title}</div>
      <div style={{ fontSize: 18, fontWeight: 800 }}>{line}</div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
        {onAgain && <button className="kd-big kd-tap" style={{ background: color }} onClick={onAgain}>Tekrar oyna</button>}
        <button className="kd-soft kd-tap" style={{ border: `2px solid ${color}55`, color: '#3B3650' }} onClick={onBack}>{backLabel}</button>
      </div>
    </div>
  )
}

// Cümle cümle çalan küçük ses düğmesi (tek ses öğesi; telefonlar için güvenli)
function useKidsAudio() {
  const ref = useRef<HTMLAudioElement | null>(null)
  const raf = useRef(0)
  const token = useRef(0)
  const [playing, setPlaying] = useState(false)
  useEffect(() => {
    const a = new Audio()
    a.preload = 'auto'
    ref.current = a
    const on = () => setPlaying(true)
    const off = () => setPlaying(false)
    a.addEventListener('play', on); a.addEventListener('pause', off); a.addEventListener('ended', off)
    return () => {
      token.current++
      cancelAnimationFrame(raf.current)
      a.removeEventListener('play', on); a.removeEventListener('pause', off); a.removeEventListener('ended', off)
      a.pause()
    }
  }, [])
  const stop = useCallback(() => { token.current++; cancelAnimationFrame(raf.current); ref.current?.pause() }, [])
  // src dosyasını start–end aralığında çalar (end verilmezse sonuna kadar)
  const play = useCallback(async (src: string, start = 0, end?: number, rate = 1) => {
    const a = ref.current
    if (!a || !src) return
    const my = ++token.current
    cancelAnimationFrame(raf.current)
    a.pause()
    let abs = src
    try { abs = new URL(src, window.location.href).href } catch { /* olduğu gibi */ }
    try {
      if (a.src !== abs) {
        a.src = src
        a.muted = true
        const p = a.play().catch(() => undefined)
        if (a.readyState < 1) {
          await new Promise<void>(res => {
            const ok = () => { a.removeEventListener('loadedmetadata', ok); res() }
            a.addEventListener('loadedmetadata', ok)
            window.setTimeout(ok, 5000)
          })
        }
        await p
        if (my !== token.current) { a.pause(); a.muted = false; return }
        a.pause()
        a.muted = false
      }
      a.currentTime = start
      a.playbackRate = rate
      await a.play()
    } catch { a.muted = false; return }
    if (my !== token.current || end == null) return
    const tick = () => {
      if (my !== token.current) return
      if (a.paused) return
      if (a.currentTime >= end - 0.03) { a.pause(); return }
      raf.current = requestAnimationFrame(tick)
    }
    raf.current = requestAnimationFrame(tick)
  }, [])
  return { play, stop, playing }
}

function PlayButton({ playing, onClick, color, label, big }: { playing: boolean; onClick: () => void; color: string; label: string; big?: boolean }) {
  const s = big ? 84 : 64
  return (
    <button className={'kd-tap' + (playing ? ' kd-pulse' : '')} onClick={onClick} aria-label={playing ? 'Durdur' : label}
      style={{ width: s, height: s, borderRadius: '50%', background: color, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: `0 8px 20px ${color}55`, flexShrink: 0 }}>
      {playing
        ? <svg width={s * 0.42} height={s * 0.42} viewBox="0 0 24 24" fill="#FFFFFF"><rect x="6" y="5" width="4" height="14" rx="1.5" /><rect x="14" y="5" width="4" height="14" rx="1.5" /></svg>
        : <svg width={s * 0.46} height={s * 0.46} viewBox="0 0 24 24" fill="#FFFFFF"><path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.5-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5z" /></svg>}
    </button>
  )
}

// "Haritaya dön": durak ekranlarından tek dokunuşla ana haritaya (1 Aralık)
const HomeCtx = createContext<(() => void) | null>(null)
function HomeButton() {
  const goHome = useContext(HomeCtx)
  if (!goHome) return null
  return (
    <button type="button" className="kd-tap" onClick={goHome} aria-label="Haritaya dön" title="Haritaya dön"
      style={{ width: 46, height: 46, flexShrink: 0, borderRadius: 14, background: '#FFFDF4', border: '2px solid #D5E2CC', color: '#245E4A', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2Zm0 0v14m6-12v14" /></svg>
    </button>
  )
}

// Kart ekranlarının ortak çerçevesi (durak rengiyle)
function Frame({ topic, card, onBack, right, sub, children }: { topic: KidsTopic; card: KCard; onBack: () => void; right?: ReactNode; sub?: ReactNode; children: ReactNode }) {
  const s = STOP[card]
  return (
    <div className="kd" style={{ background: `linear-gradient(180deg, ${s.tint} 0%, #FFFFFF 70%)`, color: '#1E1B2E' }}>
      <KidsStyle />
      <div className="kd-in" style={{ gap: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <BackButton label={topic.title} line={s.ring} onClick={onBack} />
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>{right}<HomeButton /></div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
          <img src={IMG(s.img)} alt="" style={{ width: 44, height: 44 }} />
          <h1 className="kd-h" style={{ fontSize: 32, color: s.deep }}>{s.label}</h1>
          {sub}
          {topic.previewTags?.[card] && <span style={{ padding: '4px 10px', borderRadius: 999, background: '#FFFFFF', border: `2px dashed ${s.ring}`, color: s.deep, fontWeight: 800, fontSize: 13 }}>{topic.previewTags[card]}</span>}
        </div>
        {children}
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// Maskot: kendi kendine hareket eder (zıplar, ses çıkarır, oyuncağıyla oynar,
// köşeden bakar); 15 saniye dokunulmazsa uyur; dokununca uyanıp sevinir.
// ═══════════════════════════════════════════════════════════════════════════
type Act = 'hop' | 'sound' | 'toy' | 'peek' | 'scratch' | null
interface Life { sleep: boolean; heart: boolean; act: Act; sound: boolean; tick: number; poke: () => void; tap: () => void }
function useMascotLife(actsKey: string, paused: boolean): Life {
  const [sleep, setSleep] = useState(false)
  const [heart, setHeart] = useState(false)
  const [act, setAct] = useState<Act>(null)
  const [sound, setSound] = useState(false)
  const [tick, setTick] = useState(0)
  const last = useRef(Date.now())
  const nextAt = useRef(Date.now() + 5000)
  const endAt = useRef(0)
  const ai = useRef(0)
  const st = useRef({ sleep, act, paused })
  st.current = { sleep, act, paused }
  const timers = useRef<number[]>([])
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }, [])
  useEffect(() => {
    const acts = actsKey ? (actsKey.split(',') as Exclude<Act, null>[]) : []
    const iv = window.setInterval(() => {
      const now = Date.now()
      const s = st.current
      if (s.sleep) return
      if (!s.act && !s.paused && now - last.current > 15000) { setSleep(true); return }
      if (s.act && now > endAt.current) { setAct(null); nextAt.current = now + 7000 + Math.random() * 4000; return }
      if (!s.act && !s.paused && now > nextAt.current && acts.length > 0) {
        const a = acts[ai.current % acts.length]
        ai.current++
        endAt.current = now + (a === 'sound' || a === 'hop' ? 1600 : 4300)
        setAct(a)
        setTick(t => t + 1)
        if (a === 'sound') { setSound(true); later(() => setSound(false), 1600) }
      }
    }, 400)
    return () => window.clearInterval(iv)
  }, [actsKey, later])
  useEffect(() => () => { timers.current.forEach(t => window.clearTimeout(t)) }, [])
  const poke = useCallback(() => { last.current = Date.now() }, [])
  const tap = useCallback(() => {
    last.current = Date.now()
    setSleep(false); setHeart(true); setSound(true); setAct(null); setTick(t => t + 1)
    later(() => { setHeart(false); setSound(false) }, 1700)
  }, [later])
  return { sleep, heart, act, sound, tick, poke, tap }
}

function MascotBtn({ m, life, style, big }: { m: Mascot; life: Life; style?: CSSProperties; big?: boolean }) {
  const cls = life.sleep ? 'kd-sleep' : (life.act === 'hop' || life.heart ? 'kd-hop' : 'kd-idle')
  const src = life.heart ? m.happy : life.act === 'toy' ? m.play : m.base
  return (
    <button type="button" onClick={e => { e.stopPropagation(); life.tap() }} aria-label={`${m.label}. Dokun, sevinsin.`}
      style={{ position: 'relative', background: 'none', border: 'none', padding: 0, cursor: 'pointer', ...style }}>
      <span key={`${cls}-${life.tick}`} className={cls}>
        <img src={IMG(src)} alt="" draggable={false} style={{ width: '100%', display: 'block', filter: 'drop-shadow(0 6px 6px rgba(60,30,90,.25))' }} />
      </span>
      {life.sleep && <img className="kd-zz" src={IMG('zzz')} alt="" style={{ position: 'absolute', right: '-22%', top: '-26%', width: '46%' }} />}
      {life.heart && <img className="kd-heartup" src={IMG(m.heartImg)} alt="" style={{ position: 'absolute', left: '30%', top: '-12%', width: '32%' }} />}
      {life.sound && (
        <span className="kd-bubble kd-f" style={{ position: 'absolute', left: '72%', top: big ? '-18%' : '-38%', padding: '6px 12px', borderRadius: '16px 16px 16px 4px', background: '#FFFFFF', color: '#2A1838', fontSize: big ? 22 : 17, whiteSpace: 'nowrap', boxShadow: '0 8px 16px -8px rgba(60,30,90,.5)', zIndex: 2 }}>{m.sound}</span>
      )}
    </button>
  )
}

// Haritada maskotun ara sıra yaptıkları (oyuncak geçer, köşeden bakar, tırnak/dalga)
function MapActs({ m, life, orca }: { m: Mascot; life: Life; orca: boolean }) {
  if (!life.act || life.act === 'hop' || life.act === 'sound') return null
  const k = life.tick
  if (life.act === 'toy') {
    return orca ? (
      <div aria-hidden="true" key={k} style={{ position: 'absolute', inset: 0, pointerEvents: 'none', zIndex: 4 }}>
        {[18, 46, 74].map((l, i) => <img key={i} className="kd-rise" src={IMG('bubbles')} alt="" style={{ position: 'absolute', left: `${l}%`, bottom: 10, width: 46 - i * 6, animationDelay: `${i * 0.5}s` }} />)}
      </div>
    ) : (
      <img aria-hidden="true" key={k} className="kd-roll" src={IMG(m.toy)} alt="" style={{ position: 'absolute', bottom: 18, width: 54, zIndex: 4, pointerEvents: 'none' }} />
    )
  }
  if (life.act === 'peek') {
    return <img aria-hidden="true" key={k} className="kd-peek" src={IMG(m.base)} alt="" style={{ position: 'absolute', right: 0, top: '42%', width: 96, zIndex: 6, pointerEvents: 'none' }} />
  }
  // scratch: kedi ekrana tırnak atar; orka dalga sıçratır
  return orca ? (
    <img aria-hidden="true" key={k} className="kd-slide" src={IMG('wave')} alt="" style={{ position: 'absolute', left: 0, bottom: '30%', width: 140, zIndex: 6, pointerEvents: 'none' }} />
  ) : (
    <div aria-hidden="true" key={k} style={{ position: 'absolute', left: '22%', top: '18%', zIndex: 6, pointerEvents: 'none' }}>
      <svg width="200" height="150" viewBox="0 0 200 150">
        <path className="kd-scr" d="M30 10 Q70 70 90 140" stroke="#E86AA6" strokeWidth="7" strokeLinecap="round" fill="none" />
        <path className="kd-scr" d="M70 6 Q110 66 130 136" stroke="#E86AA6" strokeWidth="7" strokeLinecap="round" fill="none" style={{ animationDelay: '.12s' }} />
        <path className="kd-scr" d="M110 10 Q150 70 170 140" stroke="#E86AA6" strokeWidth="7" strokeLinecap="round" fill="none" style={{ animationDelay: '.24s' }} />
      </svg>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// Ana ekran
// ═══════════════════════════════════════════════════════════════════════════
function Hearts({ n, img }: { n: number; img: string }) {
  return (
    <span style={{ display: 'flex', gap: 3 }} aria-label={`Mutluluk ${n} / 5`}>
      {[0, 1, 2, 3, 4].map(i => <img key={i} src={IMG(img)} alt="" style={{ width: 22, height: 22, filter: i < n ? 'none' : 'grayscale(1)', opacity: i < n ? 1 : 0.3 }} />)}
    </span>
  )
}
const happyText = (n: number) => (n >= 5 ? 'Çok çok mutlu!' : n >= 3 ? 'Çok mutlu' : n >= 1 ? 'Mutlu' : 'Seni bekliyor')
// Mutluluk yalnızca artar (ceza yok): her hediyede bir kalp, en çok 5
// (30 Kasım: hediye artık ünite başına bir tane)
function happinessOf(total: number): number {
  return total <= 0 ? 0 : Math.min(5, total)
}

function BrainCard({ theme, items, status, onOpen }: { theme: KTheme; items: MemoryItem[]; status: string; onOpen: () => void }) {
  const known = items.filter(i => i.status === 'known').length
  const words = items.filter(i => i.type === 'word').length
  const sub = status === 'loading' && items.length === 0 ? 'Yükleniyor…'
    : items.length === 0 ? 'Öğrendiğin kelimeler burada parlıyor'
    : `${words} kelime${items.length - words > 0 ? ` · ${items.length - words} yapı` : ''} · ${known} biliyorum`
  return (
    <button className="kd-lift kd-tap" onClick={onOpen} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 16, borderRadius: 26, background: '#F0EAFF', width: '100%', color: theme.ink }}>
      <img src={IMG('brain')} alt="" style={{ width: 58, height: 58 }} />
      <span style={{ flex: 1, minWidth: 0 }}>
        <span className="kd-f" style={{ display: 'block', fontSize: 22 }}>My Brain</span>
        <span style={{ display: 'block', fontSize: 14, fontWeight: 700, color: theme.sub, marginTop: 3 }}>{sub}</span>
      </span>
      <span aria-hidden="true" style={{ width: 40, height: 40, borderRadius: '50%', background: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Chevron color="#5B3FC4" size={18} /></span>
    </button>
  )
}

function MemoryCard({ theme, unut, onOpen }: { theme: KTheme; unut: UnutState; onOpen: () => void }) {
  const sub = unut.status !== 'ok' ? 'Yükleniyor…' : unut.dueCount > 0 ? `${unut.dueCount} kart seni bekliyor` : 'Bugünlük tamam!'
  return (
    <button className="kd-lift kd-tap" onClick={onOpen} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 16, borderRadius: 26, background: '#FFFFFF', width: '100%', color: theme.ink, boxShadow: `0 14px 30px -22px ${theme.shadow}` }}>
      <img src={IMG('sparkles')} alt="" style={{ width: 52, height: 52 }} />
      <span style={{ flex: 1 }}>
        <span className="kd-f" style={{ display: 'block', fontSize: 21 }}>Memory</span>
        <span style={{ display: 'block', fontSize: 14, fontWeight: 700, color: theme.sub }}>{sub}</span>
      </span>
      {unut.dueCount > 0 && <span style={{ minWidth: 30, height: 30, borderRadius: 999, background: theme.accent, color: '#FFFFFF', fontWeight: 800, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '0 8px' }}>{unut.dueCount}</span>}
      <Chevron color={theme.sub} size={22} />
    </button>
  )
}

function TopicMap({ theme, vis, current, onTopic }: { theme: KTheme; vis: { t: KidsTopic; inf: UInfo }[]; current: string | null; onTopic: (id: string) => void }) {
  const g = geo(vis.length, 118, 100)
  return (
    <div style={{ position: 'relative', width: '100%', aspectRatio: `${g.vw} / ${g.vh}`, borderRadius: 24, overflow: 'hidden', background: theme.mapBg }}>
      <svg aria-hidden="true" viewBox="0 0 400 120" preserveAspectRatio="none" style={{ position: 'absolute', left: 0, bottom: 0, width: '100%', height: 120 }}><path d="M0 64 Q100 18 200 56 T400 44 V120 H0Z" fill={theme.hill1} /><path d="M0 92 Q120 58 240 88 T400 76 V120 H0Z" fill={theme.hill2} /></svg>
      <img className="kd-drift" src={IMG('cloud')} alt="" style={{ position: 'absolute', left: '52%', top: 14, width: 70, opacity: 0.9 }} />
      <img src={IMG(theme.deco[1])} alt="" style={{ position: 'absolute', left: 4, bottom: '28%', width: 54 }} />
      <img className="kd-twinkle" src={IMG(theme.deco[0])} alt="" style={{ position: 'absolute', right: '8%', bottom: 24, width: 30 }} />
      <svg aria-hidden="true" viewBox={`0 0 ${g.vw} ${g.vh}`} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}>
        {g.pts.map((p, i) => {
          const a = i === 0 ? g.start : g.pts[i - 1]
          const d = curve(a, p)
          const passed = vis[i].inf.status !== 'progress' && vis[i].inf.status !== 'empty'
          return (
            <g key={i}>
              <path d={d} fill="none" stroke="#FFFFFF" strokeWidth="24" strokeLinecap="round" />
              <path d={d} fill="none" stroke={passed ? theme.road : theme.ring} strokeWidth={passed ? 8 : 4} strokeLinecap="round" strokeDasharray={passed ? undefined : '2 12'} />
            </g>
          )
        })}
      </svg>
      {vis.map(({ t, inf }, i) => {
        const p = g.pts[i]
        const isCur = t.id === current
        const frac = inf.stops.length ? inf.done.length / inf.stops.length : 0
        const size = isCur ? 96 : 80
        const tip = inf.status === 'complete' ? 'Bitti! Kupanı kazandın' : inf.status === 'waiting' ? 'Öğretmenin bakıyor' : inf.status === 'empty' ? 'Hazırlanıyor' : `Devam et · ${inf.done.length}/${inf.stops.length}`
        return (
          <div key={t.id} className="kd-ndw" style={{ left: pct(p.x, g.vw), top: pct(p.y, g.vh), width: size }}>
            <button className={'kd-nd' + (isCur ? ' kd-ring' : '')} onClick={() => onTopic(t.id)} aria-label={`${t.title}: ${tip}`}
              style={{ position: 'relative', width: size, height: size, borderRadius: '50%', border: 'none', background: '#FFFFFF', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0, boxShadow: `0 12px 22px -10px ${theme.shadow}` }}>
              <svg aria-hidden="true" viewBox="0 0 120 120" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', transform: 'rotate(-90deg)' }}>
                <circle cx="60" cy="60" r="54" fill="none" stroke={theme.accentSoft} strokeWidth="9" />
                <circle cx="60" cy="60" r="54" fill="none" stroke={theme.ring} strokeWidth="9" strokeLinecap="round" strokeDasharray={`${Math.round(339 * (inf.status === 'progress' ? frac : 1))} 340`} />
              </svg>
              <span style={{ position: 'relative', fontSize: size * 0.48, lineHeight: 1 }}>{t.icon}</span>
              {inf.status === 'complete' && <img src={IMG('trophy')} alt="" style={{ position: 'absolute', right: -8, bottom: -6, width: 34 }} />}
              {inf.status === 'waiting' && <img src={IMG('hourglass')} alt="" style={{ position: 'absolute', right: -8, bottom: -6, width: 30 }} />}
            </button>
            <span className="kd-f" style={{ position: 'absolute', top: 'calc(100% + 6px)', left: '50%', transform: 'translateX(-50%)', whiteSpace: 'nowrap', padding: '4px 12px', borderRadius: 999, background: isCur ? theme.accent : 'rgba(255,255,255,.92)', color: isCur ? '#FFFFFF' : theme.ink, fontSize: 15 }}>{t.title}</span>
            <span className="kd-tip">{tip}</span>
          </div>
        )
      })}
    </div>
  )
}

// Ekran boyutu (tam ekran harita için; kaydırma çubuğu hariç genişlik)
function useViewport(): { w: number; h: number } {
  const get = () => (typeof window === 'undefined'
    ? { w: 390, h: 844 }
    : { w: document.documentElement?.clientWidth || window.innerWidth, h: window.innerHeight })
  const [v, setV] = useState(get)
  useEffect(() => {
    const on = () => setV(get())
    window.addEventListener('resize', on)
    return () => window.removeEventListener('resize', on)
  }, [])
  return v
}

// ═══════════════════════════════════════════════════════════════════════════
// ORMAN GÖRÜNÜMÜ (1 Aralık): yerleşim ve görünüm Figma Make orman tasarımından,
// çalışma şekli bizim. Zemin resmi public/kids/map-forest.webp (1274×2576,
// dikey, yolda 8 kum ovali). Her resim = bir bölüm = 8 ünite; 8'i geçince
// altına aynı resim aynalanarak eklenir (YER TUTUCU – sonraki bölümün kendi
// resmi gelecek). Üniteler RESMİN KOORDİNATINA bağlı (ekran yüzdesine değil);
// dar ekranda resim ortadan kırpılır (resim en az 1000px genişlikte çizilir).
// Gökyüzü / gece / hava efektleri yok (ayrı oturumda bakılacak).
// ═══════════════════════════════════════════════════════════════════════════
const MAP_RATIO = 2576 / 1274
// Ovallerin resimdeki yeri (% x, % y) ve düğüm boyu (1000px genişlikte, piksel)
const OVALS: [number, number, number][] = [
  [48.0, 4.85, 60], [58.2, 9.24, 62], [44.1, 13.66, 64], [58.2, 18.71, 68],
  [50.2, 28.53, 78], [50.2, 46.12, 82], [54.8, 62.31, 84], [49.6, 92.86, 90],
]
const PER_SECTION = OVALS.length
// Harita ekranın en üstünden başlar (üst şerit yok – Hatice 1 Aralık 13:27)
const MAP_TOP = 0
const SECTIONS = ['Orman Girişi', 'Yaşlı Ağaçlar', 'Çiçekli Çayır', 'Gölet', 'Kıyı', 'Okyanus']   // yer tutucu adlar
const sectionName = (k: number) => SECTIONS[((k % SECTIONS.length) + SECTIONS.length) % SECTIONS.length]
const GROW = [1, 1.12, 1.25]   // maskot kupa kazandıkça büyür (yer tutucu basamaklar; görseller sonra tablodan)

const FOREST_CSS = `
.kf{font-family:'Nunito',system-ui,sans-serif;color:#183a3a}
.kf-map{position:relative;overflow:hidden;background:#2b5438}
.kf-tile{position:absolute;background:url(${MAP_IMG}) 0 0/100% 100% no-repeat}
.kf-tile.flip{transform:scaleX(-1)}
.kf-node{position:absolute;z-index:4;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;pointer-events:none}
.kf-ring{pointer-events:auto;position:relative;display:grid;place-items:center;padding:0;border-radius:50%;background:#fffbe9;border:5px solid rgba(255,255,255,.95);box-shadow:0 10px 22px rgba(26,55,37,.35),0 0 0 3px rgba(47,99,72,.55);line-height:1;cursor:pointer;transition:transform .2s}
@media (hover:hover){.kf-ring:hover{transform:scale(1.07)}}
.kf-ring:active{transform:scale(.95)}
.kf-ring.cur,.kf-ring.wait{box-shadow:0 12px 25px rgba(26,55,37,.4),0 0 0 4px #edb84a,0 0 0 10px rgba(255,255,255,.55)}
.kf-ring.cur{animation:kfbreathe 2.4s ease-in-out infinite}
.kf-ring.lock{background:rgba(225,232,214,.94);color:#7f8d7d;filter:saturate(.5)}
.kf-prog{position:absolute;inset:-5px;border-radius:50%;-webkit-mask:radial-gradient(circle,transparent 62%,#000 63%);mask:radial-gradient(circle,transparent 62%,#000 63%)}
.kf-badge{position:absolute;right:-10px;bottom:-8px;width:32px;height:32px;border-radius:50%;background:#fff;display:grid;place-items:center;box-shadow:0 4px 10px rgba(0,0,0,.25)}
.kf-badge img{width:22px;height:22px}
.kf-lbl{margin-top:5px;padding:4px 12px 3px;border-radius:12px;border:2px solid rgba(255,255,255,.7);background:rgba(30,81,59,.93);color:#fff;text-align:center;white-space:nowrap;box-shadow:0 7px 15px rgba(21,54,39,.3)}
.kf-lbl small{display:block;font-size:9px;font-weight:800;letter-spacing:.1em;color:#efd58e}
.kf-lbl strong{display:block;font:600 16px/1.1 'Fredoka',sans-serif}
.kf-lbl em{display:block;font-style:normal;font-size:11px;font-weight:800;color:#d8e7d5}
.kf-lbl.cur{background:#e97855}
.kf-lbl.lock{background:rgba(60,80,70,.86)}
.kf-mascot{position:absolute;z-index:5;display:grid;place-items:center;border-radius:50%;background:radial-gradient(circle at 40% 35%,#fff,#fff3cf);border:4px solid #fff;box-shadow:0 0 0 6px rgba(255,236,160,.45),0 0 28px 8px rgba(255,236,160,.55),0 10px 20px rgba(20,50,35,.35)}
.kf-soon{position:absolute;z-index:5;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:10px;text-align:center}
.kf-soon span{padding:10px 16px;border-radius:18px;background:#fffdf4;font:600 18px 'Fredoka',sans-serif;box-shadow:0 10px 20px rgba(20,50,35,.3)}
.kf-hud{position:fixed;z-index:20;left:0;right:0;top:0;padding:14px 14px 0;display:flex;justify-content:space-between;align-items:flex-start;gap:10px;pointer-events:none}
.kf-hud>*{pointer-events:auto}
.kf-chip{display:flex;align-items:center;gap:8px;padding:6px 12px 6px 6px;border-radius:22px;background:rgba(255,253,244,.92);border:1px solid rgba(255,255,255,.8);box-shadow:0 10px 26px rgba(18,56,40,.22);white-space:nowrap;min-width:0}
.kf-av{width:40px;height:40px;flex:none;border-radius:14px;display:grid;place-items:center;color:#fff;font:700 21px 'Fredoka',sans-serif;background:linear-gradient(145deg,#ebae48,#d66d45)}
.kf-nm{font:600 18px 'Fredoka',sans-serif}
.kf-cnt{display:flex;align-items:center;gap:3px;font-weight:800;font-size:15px}
.kf-cnt img{width:20px;height:20px}
.kf-hearts{display:flex;gap:1px}
.kf-hudr{display:flex;gap:8px;flex:none}
.kf-hb{display:grid;place-items:center;width:44px;height:44px;border-radius:15px;background:rgba(255,253,244,.9);border:1px solid rgba(255,255,255,.8);color:#245e4a;box-shadow:0 8px 20px rgba(18,56,40,.2);cursor:pointer;padding:0}
.kf-sec{position:fixed;z-index:20;right:10px;bottom:120px;width:46px;height:min(300px,42vh);display:flex;flex-direction:column;align-items:center;gap:8px;padding:10px 0;border-radius:23px;background:rgba(255,253,244,.9);border:1px solid rgba(255,255,255,.8);box-shadow:0 10px 24px rgba(18,56,40,.22)}
.kf-sec .n{font:600 13px 'Fredoka',sans-serif;color:#245e4a}
.kf-sec .ln{position:relative;display:flex;flex-direction:column;gap:9px;align-items:center}
.kf-sec .ln::before{content:"";position:absolute;top:4px;bottom:4px;width:2px;background:#c9dcc0}
.kf-dot{position:relative;width:9px;height:9px;border-radius:50%;background:#c9dcc0}
.kf-dot.on{background:#edb84a;box-shadow:0 0 0 3px rgba(237,184,74,.35)}
.kf-dot.past{background:#245e4a}
.kf-sec .sn{flex:1;writing-mode:vertical-rl;transform:rotate(180deg);font-weight:800;font-size:12px;color:#4d6b58;white-space:nowrap;overflow:hidden}
.kf-dock{position:fixed;z-index:20;left:14px;bottom:14px;display:flex;gap:6px;padding:6px;border-radius:22px;background:rgba(255,253,244,.92);border:1px solid rgba(255,255,255,.8);box-shadow:0 10px 26px rgba(18,56,40,.22)}
.kf-dock button{display:flex;flex-direction:column;align-items:center;gap:1px;min-width:72px;padding:7px 8px 5px;border:0;border-radius:16px;background:none;color:#4f6352;font-size:11px;font-weight:800;cursor:pointer}
.kf-dock button.main{background:#245e4a;color:#fff}
.kf-dock .due{position:absolute;margin:-4px 0 0 30px;min-width:20px;height:20px;padding:0 5px;border-radius:99px;background:#e97855;color:#fff;font-size:11px;line-height:20px}
@keyframes kfbreathe{50%{transform:scale(1.07)}}
@keyframes kfwob{0%,100%{transform:rotate(0)}6%{transform:rotate(-1.4deg)}12%{transform:rotate(1.4deg)}18%{transform:rotate(-.8deg)}24%{transform:rotate(0)}}
@keyframes kfglow{0%,100%{box-shadow:0 0 0 0 rgba(237,184,74,0)}50%{box-shadow:0 0 0 8px rgba(237,184,74,.28),0 0 26px rgba(237,184,74,.45)}}
@keyframes kfwig{0%,70%,100%{transform:rotate(0)}76%{transform:rotate(-12deg)}82%{transform:rotate(10deg)}88%{transform:rotate(-6deg)}}

/* Ünite sayfası (Figma Make düzeni, orman arka planı) */
.kf-unit{position:relative;min-height:100dvh;background:#2b5438}
.kf-bg{position:fixed;inset:0;z-index:0;background:linear-gradient(rgba(37,85,63,.55),rgba(26,66,49,.82)),url(${MAP_IMG}) center 30%/cover}
.kf-unit>header,.kf-unit>.kf-ubody{position:relative;z-index:1}
.kf-uhead{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:20px;min-height:180px;padding:22px 28px;background:linear-gradient(90deg,rgba(28,88,65,.92),rgba(88,132,80,.74)),url(${MAP_IMG}) center 12%/cover;box-shadow:0 6px 24px rgba(25,68,49,.25)}
.kf-uback{display:grid;place-items:center;width:52px;height:52px;padding:0;border:1px solid rgba(255,255,255,.8);border-radius:50%;color:#1d4b3b;background:rgba(255,253,244,.94);box-shadow:0 8px 18px rgba(15,48,35,.2);cursor:pointer}
.kf-utitle{color:#fff;text-shadow:0 2px 8px rgba(18,53,40,.38);min-width:0}
.kf-utitle>small{color:#f3dda0;font-size:12px;font-weight:800;letter-spacing:.1em}
.kf-utitle>div{display:flex;align-items:center;gap:13px}
.kf-upet{display:grid;place-items:center;width:72px;height:72px;flex:none;border:3px solid rgba(255,255,255,.8);border-radius:22px;background:#fff9df}
.kf-upet img{width:60px;height:60px}
.kf-utitle h1{margin:0;font:600 clamp(32px,5vw,50px)/1 'Fredoka',sans-serif}
.kf-utitle p{margin:4px 0 0;font-size:16px;font-weight:700}
.kf-uprog{min-width:190px;padding:15px 17px;border:1px solid rgba(255,255,255,.78);border-radius:20px;color:#1d4b3b;background:rgba(255,253,244,.92);box-shadow:0 10px 25px rgba(18,54,38,.18)}
.kf-uprog>span{display:flex;align-items:baseline;justify-content:space-between}
.kf-uprog strong{font-size:14px}.kf-uprog b{font:600 25px 'Fredoka',sans-serif}
.kf-ubar{height:8px;margin-top:7px;overflow:hidden;border-radius:99px;background:#dce7d8}
.kf-ubar i{display:block;height:100%;border-radius:inherit;background:#edb84a;transition:width .5s}
.kf-ubody{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:36px;width:min(100% - 48px,1280px);margin:0 auto;padding:30px 0 54px}
.kf-trail{position:relative}
.kf-trail::before{content:"";position:absolute;top:35px;bottom:35px;left:25px;width:4px;border-radius:9px;background:#c7dcc8}
.kf-stop{position:relative;display:grid;grid-template-columns:52px 1fr;align-items:center;gap:15px}
.kf-stop+.kf-stop{margin-top:16px}
.kf-tdot{z-index:1;display:grid;place-items:center;width:52px;height:52px;border:4px solid #c7dcc8;border-radius:50%;background:#f4f8f2;color:#fff;font-weight:900}
.kf-stop.focus .kf-tdot{border-color:#f1c861;background:#fff;box-shadow:0 5px 15px rgba(38,83,57,.18)}
.kf-stop.focus .kf-tdot i{width:16px;height:16px;border-radius:50%;background:#245e4a}
.kf-stop.done .kf-tdot{border-color:#3f9a63;background:#3f9a63}
.kf-lcard{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:15px;width:100%;min-height:92px;padding:12px 16px;border:1px solid rgba(78,112,83,.18);border-radius:22px;color:#183a3a;background:rgba(255,255,251,.95);box-shadow:0 9px 23px rgba(20,50,30,.18);text-align:left;font:inherit;cursor:pointer;transition:transform .16s}
@media (hover:hover){.kf-lcard:hover{transform:translateY(-3px)}}
.kf-lcard:disabled{cursor:default;opacity:.75;transform:none}
.kf-stop.focus .kf-lcard{border:2px solid #dfa83e;background:#fffbea}
.kf-licon{display:grid;place-items:center;width:58px;height:58px;border:2px solid;border-radius:18px}
.c-blue{color:#377a91;border-color:#83c8d2;background:#e7f7f5}.c-violet{color:#7463a8;border-color:#b9addf;background:#f1edfa}.c-green{color:#3d8065;border-color:#83caae;background:#e7f6ee}.c-gold{color:#ac742e;border-color:#e8bf69;background:#fff7dc}.c-pink{color:#b95878;border-color:#e9a2bb;background:#fce9f0}.c-orange{color:#aa6848;border-color:#e5a786;background:#fff0e7}
.kf-lcopy strong{display:block;font:600 21px 'Fredoka',sans-serif}.kf-lcopy small{display:block;margin-top:2px;color:#62756d;font-size:14px;font-weight:700}
.kf-ltag{min-width:76px;padding:9px 14px 7px;border:1px solid #c8dbcb;border-radius:999px;color:#245e4a;background:#fff;font-size:14px;font-weight:800;text-align:center;white-space:nowrap}
.kf-stop.focus .kf-ltag{border-color:#245e4a;color:#fff;background:#245e4a}
.kf-stop.done .kf-ltag{border-color:#9fd3b0;color:#23784a;background:#e6f6ec}
.kf-uside{display:flex;flex-direction:column;gap:17px}
.kf-scene{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:355px;overflow:hidden;border:1px solid rgba(78,112,83,.18);border-radius:32px;background:radial-gradient(circle at 50% 50%,rgba(255,244,186,.9),transparent 32%),linear-gradient(160deg,#d9edce,#b8d7ad);box-shadow:0 12px 30px rgba(20,50,30,.2)}
.kf-scene::before,.kf-scene::after{content:"";position:absolute;bottom:-30px;width:220px;height:130px;border-radius:50%;background:#6f9c57}
.kf-scene::before{left:-50px;transform:rotate(18deg)}.kf-scene::after{right:-50px;transform:rotate(-18deg)}
.kf-scene .big{position:relative;z-index:2;width:190px;height:190px;display:grid;place-items:center;font-size:120px;line-height:1;filter:drop-shadow(0 14px 10px rgba(48,82,51,.2))}
.kf-scene .big img{width:100%;height:100%}
.kf-scene p{position:relative;z-index:3;margin:0;padding:8px 16px 6px;border-radius:99px;color:#1d4b3b;background:rgba(255,253,244,.9);font-size:13px;font-weight:800}
.kf-ucard{padding:20px 22px;border:1px solid rgba(78,112,83,.18);border-radius:22px;background:rgba(255,255,251,.95);box-shadow:0 9px 23px rgba(20,50,30,.16)}
.kf-ucard small{color:#b17829;font-size:11px;font-weight:800;letter-spacing:.1em}
.kf-ucard h2{margin:2px 0 0;font:600 23px 'Fredoka',sans-serif}
.kf-gift{display:flex;align-items:center;gap:14px;padding:15px 18px}
.kf-gico{display:grid;place-items:center;flex:none;width:52px;height:52px;border-radius:16px;color:#a36d2f;background:#fff1c7}
.kf-gift.closed .kf-gico svg{animation:kfwig 2.2s ease-in-out infinite}
.kf-gift strong{display:block;font:600 17px 'Fredoka',sans-serif}.kf-gift small{display:block;color:#64766d;font-size:13px;font-weight:700;letter-spacing:0}
.kf-status{position:relative;display:flex;align-items:center;gap:14px;padding:16px 18px;border-radius:22px;background:#fff;border:2px solid #edb84a}
.kf-status b{font-size:34px;line-height:1}.kf-status strong{display:block;font:600 19px 'Fredoka',sans-serif}.kf-status span span{display:block;color:#5e7067;font-size:14px;font-weight:700}
.kf-status.wait{animation:kfwob 2.8s ease-in-out infinite,kfglow 2.8s ease-in-out infinite}
.kf-status.wait::after{content:"";position:absolute;left:34px;bottom:-11px;width:20px;height:20px;background:#fff;border-right:2px solid #edb84a;border-bottom:2px solid #edb84a;transform:rotate(45deg)}
.kf-status.ok{border-color:#9fd3b0;background:#f3fbf5}
@media (max-width:860px){
 .kf-uhead{grid-template-columns:auto 1fr;min-height:150px;padding:18px 22px}
 .kf-uprog{grid-column:1/-1;min-width:0;padding:10px 14px}
 .kf-upet{display:none!important}
 .kf-ubody{grid-template-columns:1fr;gap:20px;width:calc(100% - 28px)}
 .kf-uside{display:contents}
 .kf-status{order:-1}.kf-trail{order:0}.kf-scene{order:1;min-height:250px}.kf-ucard{order:2}
 .kf-scene .big{width:150px;height:150px;font-size:96px}
}
@media (max-width:520px){
 .kf-uhead{gap:12px;padding:16px 14px}
 .kf-uback{width:46px;height:46px}
 .kf-utitle>small{font-size:9px}.kf-utitle h1{font-size:34px}.kf-utitle p{font-size:13px}
 .kf-ubody{width:calc(100% - 20px);padding-top:16px}
 .kf-stop{grid-template-columns:38px 1fr;gap:8px}.kf-trail::before{left:18px}
 .kf-tdot{width:38px;height:38px;border-width:3px;font-size:14px}.kf-stop.focus .kf-tdot i{width:12px;height:12px}
 .kf-lcard{min-height:80px;gap:10px;padding:10px;border-radius:18px}
 .kf-licon{width:48px;height:48px}.kf-licon svg{width:26px;height:26px}
 .kf-lcopy strong{font-size:18px}.kf-lcopy small{font-size:12px}
 .kf-ltag{min-width:0;padding:6px 10px 5px;font-size:12px}
 .kf-chip{gap:6px;padding:5px 10px 5px 5px}.kf-av{width:34px;height:34px;font-size:18px;border-radius:12px}.kf-nm{font-size:16px}.kf-hearts svg{width:12px;height:12px}
 .kf-hb{width:40px;height:40px}
}
@media (prefers-reduced-motion: reduce){.kf-ring.cur,.kf-status.wait,.kf-gift.closed .kf-gico svg{animation:none}}
`
function ForestStyle() { return <style>{FOREST_CSS}</style> }

function HeartIcon({ on }: { on: boolean }) {
  return <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.3-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.7-8 11-8 11Z" fill={on ? '#e97855' : '#d9d4c8'} /></svg>
}
const LockIcon = () => <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3m-11 0h12a1 1 0 0 1 1 1v9H5v-9a1 1 0 0 1 1-1Z" /></svg>

// Haritadaki bir ünite: future = çocuk henüz göremez (yalnızca öğretmen önizlemesinde, kilitli)
interface MapNode { t: KidsTopic; inf: UInfo; future: boolean }

function KidsHome({ childName, m, life, nodes, current, counts, preview, showMemory, dueCount, homeScroll, onBrain, onMemory, onTopic, onNest, onExit }: {
  childName: string; m: Mascot; life: Life; nodes: MapNode[]; current: { t: KidsTopic; inf: UInfo } | null
  counts: Counts; preview: boolean; showMemory: boolean; dueCount: number; homeScroll: { current: number }
  onBrain: () => void; onMemory: () => void; onTopic: (id: string) => void; onNest: () => void; onExit: () => void
}) {
  const happy = happinessOf(counts.total)
  const vp = useViewport()
  const W = vp.w
  const imgW = Math.min(1400, Math.max(W, 1000))   // dar ekranda ortadan kırpılır
  const off = (W - imgW) / 2
  const tileH = imgW * MAP_RATIO
  const k = Math.min(1.2, imgW / 1000)
  const slot = (i: number) => {
    const sec = Math.floor(i / PER_SECTION)
    const [ox, oy, os] = OVALS[i % PER_SECTION]
    const x = sec % 2 ? 100 - ox : ox
    return { x: off + (x / 100) * imgW, y: MAP_TOP + sec * tileH + (oy / 100) * tileH, size: Math.round(os * k) }
  }
  const tiles = Math.max(1, Math.ceil(nodes.length / PER_SECTION))
  const total = MAP_TOP + tiles * tileH
  const curIdx = current ? nodes.findIndex(n => n.t.id === current.t.id) : -1
  let lastOpen = -1
  nodes.forEach((n, i) => { if (!n.future) lastOpen = i })
  // Çocuk: harita son açık ünitenin biraz altında biter. Öğretmen: bütün harita.
  const mapH = preview ? total : Math.min(total, Math.max(vp.h, (lastOpen >= 0 ? slot(lastOpen).y : 0) + vp.h * 0.45))

  // Bölüm çubuğu: kaydırdıkça değişir
  const [sec, setSec] = useState(0)
  useEffect(() => {
    const on = () => setSec(Math.max(0, Math.min(tiles - 1, Math.floor((window.scrollY + window.innerHeight * 0.55 - MAP_TOP) / tileH))))
    on()
    window.addEventListener('scroll', on, { passive: true })
    return () => window.removeEventListener('scroll', on)
  }, [tiles, tileH])
  // İlk açılışta sıradaki ünite ekranın ortasına gelsin
  useLayoutEffect(() => {
    if (homeScroll.current > 0) return
    const y = slot(curIdx >= 0 ? curIdx : 0).y - window.innerHeight * 0.55
    if (y > 0) window.scrollTo(0, y)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const edge = W > imgW ? { WebkitMaskImage: 'linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent)', maskImage: 'linear-gradient(90deg,transparent,#000 5%,#000 95%,transparent)' } : {}
  const grow = GROW[stageOf(counts.trophies)]
  const ms = Math.round(74 * grow)
  let mascot: ReactNode = null
  if (curIdx >= 0) {
    const p = slot(curIdx)
    const ns = p.size + 12
    const left = p.x > W / 2
    mascot = (
      <div className="kf-mascot" style={{ left: left ? p.x - ns / 2 - 16 - ms : p.x + ns / 2 + 16, top: p.y - ms * 0.75, width: ms, height: ms }}>
        <MascotBtn m={m} life={life} style={{ width: ms * 0.8 }} />
      </div>
    )
  } else {
    const p = slot(0)
    mascot = (
      <div className="kf-soon" style={{ left: p.x, top: p.y - 40 }}>
        <div className="kf-mascot" style={{ position: 'relative', width: 96, height: 96 }}><MascotBtn m={m} life={life} style={{ width: 76 }} /></div>
        <span>Yakında yeni konular geliyor!</span>
      </div>
    )
  }

  return (
    <div className="kd kf" style={{ position: 'relative', minHeight: '100dvh', background: '#2b5438', overflowX: 'hidden' }}>
      <KidsStyle />
      <ForestStyle />
      <div className="kf-map" style={{ height: mapH }}>
        {Array.from({ length: tiles }, (_, s) => (
          <div key={s} aria-hidden="true" className={'kf-tile' + (s % 2 ? ' flip' : '')} style={{ left: off, top: MAP_TOP + s * tileH, width: imgW, height: tileH, ...edge }} />
        ))}
        {nodes.map((n, i) => {
          const p = slot(i)
          const isCur = i === curIdx
          const st = n.future ? 'lock' : n.inf.status === 'complete' ? 'done' : n.inf.status === 'waiting' ? 'wait' : isCur ? 'cur' : 'open'
          const size = isCur ? p.size + 12 : n.future ? p.size - 8 : p.size
          const frac = n.inf.stops.length ? n.inf.done.length / n.inf.stops.length : 0
          const sub = st === 'lock' ? 'Sonra açılacak' : st === 'done' ? 'Bitti' : st === 'wait' ? 'Öğretmenin bakıyor'
            : n.inf.status === 'empty' ? 'Hazırlanıyor' : `Devam et · ${n.inf.done.length}/${n.inf.stops.length}`
          return (
            <div key={n.t.id} className="kf-node" style={{ left: p.x, top: p.y - size / 2 }}>
              <button type="button" className={'kf-ring ' + st} onClick={() => onTopic(n.t.id)} aria-label={`Ünite ${i + 1}, ${n.t.title}: ${sub}`}
                style={{ width: size, height: size, fontSize: Math.round(size * 0.44) }}>
                {isCur && frac > 0 && <span className="kf-prog" style={{ background: `conic-gradient(#3f9a63 ${frac * 360}deg, transparent 0)` }} />}
                {st === 'lock' ? <LockIcon /> : <span aria-hidden="true">{n.t.icon}</span>}
                {st === 'done' && <span className="kf-badge"><img src={IMG('trophy')} alt="" /></span>}
                {st === 'wait' && <span className="kf-badge"><img src={IMG('hourglass')} alt="" /></span>}
              </button>
              <span className={'kf-lbl ' + st} aria-hidden="true"><small>ÜNİTE {i + 1}</small><strong>{n.t.title}</strong><em>{sub}</em></span>
            </div>
          )
        })}
        {mascot}
      </div>

      {/* Üst: ad çipi (baş harf, ad, hediye, kupa, kalpler) · sağda yükle ve çıkış */}
      <div className="kf-hud">
        <div className="kf-chip">
          <span className="kf-av" aria-hidden="true">{childName.charAt(0)}</span>
          <span className="kf-nm">{childName}</span>
          <span className="kf-cnt" aria-label={`${counts.total} hediye`}><img src={IMG('paws')} alt="" />{counts.total}</span>
          {counts.trophies > 0 && <span className="kf-cnt" aria-label={`${counts.trophies} kupa`}><img src={IMG('trophy')} alt="" />{counts.trophies}</span>}
          <span className="kf-hearts" aria-label={`Mutluluk ${happy} / 5`}>{[0, 1, 2, 3, 4].map(i => <HeartIcon key={i} on={i < happy} />)}</span>
        </div>
        <div className="kf-hudr">
          <InstallButton variant="round" bg="rgba(255,253,244,.9)" fg="#245e4a" style={{ width: 44, height: 44 }} />
          <button type="button" onClick={onExit} aria-label="Çıkış" className="kf-hb">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11" /></svg>
          </button>
        </div>
      </div>

      {/* Sağ kenar: bölüm çubuğu */}
      <div className="kf-sec" aria-label={`Bölüm ${sec + 1} / ${tiles}: ${sectionName(sec)}`}>
        <span className="n">{sec + 1}/{tiles}</span>
        <span className="ln" aria-hidden="true">{Array.from({ length: tiles }, (_, i) => <i key={i} className={'kf-dot' + (i === sec ? ' on' : i < sec ? ' past' : '')} />)}</span>
        <span className="sn" aria-hidden="true">{sectionName(sec)}</span>
      </div>

      {/* Sol alt: Yuva, My Brain, (atanmış kart varsa) Memory */}
      <nav className="kf-dock" aria-label="Hızlı erişim">
        <button type="button" className="main" onClick={onNest}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M3 11 12 4l9 7v10h-6v-6h-6v6H3V11Z" /></svg>Yuva
        </button>
        <button type="button" onClick={onBrain}>
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M9.5 5.2a3.8 3.8 0 0 0-6 3.1v.5a4 4 0 0 0-1.2 6.8A4 4 0 0 0 6 21.4c1.6 0 3-.9 3.7-2.2V5.5m4.6-.3a3.8 3.8 0 0 1 6 3.1v.5a4 4 0 0 1 1.2 6.8 4 4 0 0 1-3.7 5.8c-1.6 0-3-.9-3.7-2.2V5.5" /></svg>My Brain
        </button>
        {showMemory && (
          <button type="button" onClick={onMemory} aria-label={dueCount > 0 ? `Memory, ${dueCount} kart bekliyor` : 'Memory'}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M12 3l2.2 5.3L20 9l-4.4 3.8L17 19l-5-3-5 3 1.4-6.2L4 9l5.8-.7L12 3Z" /></svg>
            {dueCount > 0 && <span className="due" aria-hidden="true">{dueCount}</span>}Memory
          </button>
        )}
      </nav>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// Ünite sayfası (1 Aralık): Figma Make yerleşimi, orman arka planı. Üstte
// orman resimli başlık bandı; solda altı durak (hepsi açık, sıradaki öne
// çıkar); sağda maskot resim kartı, "Bu ünitede", sürpriz kartı. Telefonda
// sıra: durum balonu → duraklar → resim → kartlar.
// ═══════════════════════════════════════════════════════════════════════════
const STOP_COLOR: Record<KCard, string> = { listen: 'blue', grammar: 'violet', shadowing: 'green', dictation: 'gold', drill: 'pink', translate: 'orange' }
function StopIcon({ k }: { k: KCard }) {
  const p = {
    listen: <path d="M4 17V9a8 8 0 0 1 16 0v8M4 14H2v5h4v-5H4Zm16 0h2v5h-4v-5h2Z" />,
    grammar: <path d="M5 4h12a2 2 0 0 1 2 2v15H7a3 3 0 0 1-3-3V5a1 1 0 0 1 1-1Zm2 0v17m4-12h4m-4 4h4" />,
    shadowing: <><rect height="13" rx="4" width="8" x="8" y="2" /><path d="M5 11a7 7 0 0 0 14 0m-7 7v4m-4 0h8" /></>,
    dictation: <path d="m5 16-1 5 5-1L20 9l-4-4L5 16Zm8-8 4 4" />,
    drill: <><circle cx="11" cy="13" r="8" /><circle cx="11" cy="13" r="4" /><path d="m14 10 7-7m-1 0h-4v4" /></>,
    translate: <path d="M4 5h10M9 3v2c0 5-2 8-6 10m4-5c1 2 3 4 6 5m3-5 5 11m-7 0 5-11m-4 7h5" />,
  }[k]
  return <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{p}</svg>
}

function UnitPage({ topic, num, inf, m, childName, onStart, onBack }: {
  topic: KidsTopic; num: number; inf: UInfo; m: Mascot; childName: string
  onStart: (k: KCard) => void; onBack: () => void
}) {
  const total = inf.stops.length
  const doneN = inf.done.length
  const pct = total ? Math.round((doneN / total) * 100) : 0
  const section = sectionName(Math.floor((num - 1) / PER_SECTION))
  return (
    <div className="kd kf kf-unit">
      <KidsStyle />
      <ForestStyle />
      <div className="kf-bg" aria-hidden="true" />
      <header className="kf-uhead">
        <button type="button" className="kf-uback" onClick={onBack} aria-label="Haritaya dön">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <div className="kf-utitle">
          <small>ÜNİTE {num} · {section.toLocaleUpperCase('tr')}</small>
          <div>
            <span className="kf-upet"><img src={IMG(m.base)} alt="" /></span>
            <span style={{ minWidth: 0 }}>
              <h1>{topic.title}</h1>
              <p>Merhaba {childName}! Hadi başlayalım.</p>
            </span>
          </div>
        </div>
        <div className="kf-uprog" aria-label={`İlerleme ${doneN} / ${total}`}>
          <span><strong>İlerleme</strong><b>{doneN} / {total}</b></span>
          <div className="kf-ubar"><i style={{ width: `${Math.max(6, pct)}%` }} /></div>
        </div>
      </header>

      <div className="kf-ubody">
        <section className="kf-trail" aria-label="Duraklar">
          {inf.stops.map((k, i) => {
            const s = STOP[k]
            const done = inf.done.includes(k)
            const focus = k === inf.focus && inf.status === 'progress'
            const loading = topic[k].state !== 'ok'
            const tag = loading ? 'Hazırlanıyor' : done ? 'Bitti ✓' : focus ? 'Başla' : 'Aç'
            return (
              <div key={k} className={'kf-stop' + (done ? ' done' : focus ? ' focus' : '')}>
                <span className="kf-tdot" aria-hidden="true">{done ? '✓' : focus ? <i /> : null}</span>
                <button type="button" className="kf-lcard" disabled={loading} onClick={() => onStart(k)}
                  aria-label={`${i + 1}. durak: ${s.label}${done ? ', bitti' : focus ? ', sıradaki' : ''}`}>
                  <span className={'kf-licon c-' + STOP_COLOR[k]}><StopIcon k={k} /></span>
                  <span className="kf-lcopy"><strong>{i + 1}. {s.label}</strong><small>{s.sub}</small></span>
                  <span className="kf-ltag">{tag}</span>
                </button>
              </div>
            )
          })}
        </section>

        <aside className="kf-uside">
          {inf.status === 'waiting' && (
            <div className="kf-status wait" role="status"><b>⏳</b><span><strong>Hepsini bitirdin!</strong><span>Öğretmenin bakıyor, kupan yolda.</span></span></div>
          )}
          {inf.status === 'complete' && (
            <div className="kf-status ok"><b>🏆</b><span><strong>Öğretmenin onayladı!</strong><span>Yeni bir ünite açıldı.</span></span></div>
          )}
          <section className="kf-scene">
            <div className="big"><img src={IMG(m.base)} alt="" /></div>
            <p>{m.my} seninle öğrenmeye hazır!</p>
          </section>
          {topic.subtitle && (
            <section className="kf-ucard"><small>BU ÜNİTEDE</small><h2>{topic.subtitle}</h2></section>
          )}
          <section className={'kf-ucard kf-gift' + (inf.gift ? '' : ' closed')}>
            <span className="kf-gico">
              <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true"><path d="M4 10h16v11H4V10Zm-1-4h18v4H3V6Zm9 0v15M12 6C9 6 6 4 7 2c1-2 5 1 5 4Zm0 0c3 0 6-2 5-4-1-2-5 1-5 4Z" /></svg>
            </span>
            <span><strong>{inf.gift ? 'Sürprizini açtın!' : 'Bir sürpriz saklı'}</strong><small>{inf.gift ? 'Hediyen yuvada seni bekliyor.' : 'Bütün durakları bitirince açılır.'}</small></span>
          </section>
        </aside>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// Yuva: maskotun kazandıkları, mutluluk, büyüme, sürpriz misafir
// ═══════════════════════════════════════════════════════════════════════════
function NestPage({ theme, m, life, counts, happy, onBack }: { theme: KTheme; m: Mascot; life: Life; counts: Counts; happy: number; onBack: () => void }) {
  const stage = stageOf(counts.trophies)
  const [guest] = useState(() => (Math.random() < 0.4 ? m.guests[Math.floor(Math.random() * m.guests.length)] : null))
  const [wiggle, setWiggle] = useState<string | null>(null)
  const orca = m.base === 'orca'
  const size = Math.round(190 * STAGE_SCALE[stage])
  return (
    <div className="kd" style={{ background: theme.nestBg, color: theme.ink }}>
      <KidsStyle />
      <div className="kd-wrap" style={{ padding: '18px 18px 40px', display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 760 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <RoundBack onClick={onBack} label="Panele dön" />
          <h1 className="kd-f" style={{ fontSize: 30, fontWeight: 700 }}>{m.of} yuvası</h1>
        </div>

        <div style={{ position: 'relative', minHeight: 330, borderRadius: 34, overflow: 'hidden', background: orca ? 'linear-gradient(180deg,rgba(255,255,255,.35),rgba(255,255,255,0))' : 'linear-gradient(180deg,rgba(255,255,255,.7),rgba(255,255,255,.25))', boxShadow: `inset 0 0 0 3px rgba(255,255,255,.6)` }}>
          <img className="kd-drift" src={IMG('cloud')} alt="" style={{ position: 'absolute', left: '38%', top: 14, width: 84, opacity: 0.9 }} />
          <img src={IMG(theme.deco[2])} alt="" style={{ position: 'absolute', right: '5%', top: 24, width: 96 }} />
          <img src={IMG(theme.deco[1])} alt="" style={{ position: 'absolute', left: '4%', bottom: 26, width: 76 }} />
          <img className="kd-twinkle" src={IMG(theme.deco[0])} alt="" style={{ position: 'absolute', right: '18%', bottom: 40, width: 40 }} />
          {counts.trophies > 0 && (
            <div style={{ position: 'absolute', left: 16, top: 16, display: 'flex', gap: 2 }}>
              {Array.from({ length: Math.min(counts.trophies, 6) }, (_, i) => <img key={i} src={IMG('trophy')} alt="" style={{ width: 34 }} />)}
            </div>
          )}
          <div style={{ position: 'absolute', left: '50%', bottom: 40, transform: 'translateX(-50%)', width: size }}>
            <MascotBtn m={m} life={life} style={{ width: size }} big />
          </div>
          {guest && (
            <div className="kd-fade" style={{ position: 'absolute', right: '8%', bottom: 46, width: 74, animationDelay: '1.2s' }}>
              <img className="kd-bob" src={IMG(guest.img)} alt={guest.name} style={{ width: 74 }} />
              <span className="kd-bubble kd-f" style={{ position: 'absolute', right: '70%', top: -30, padding: '5px 10px', borderRadius: '14px 14px 4px 14px', background: '#FFFFFF', fontSize: 15, whiteSpace: 'nowrap', animationDelay: '1.6s', animationDuration: '3.2s' }}>Merhaba!</span>
            </div>
          )}
          <div style={{ position: 'absolute', left: '50%', bottom: 10, transform: 'translateX(-50%)', padding: '4px 14px', borderRadius: 999, background: 'rgba(255,255,255,.9)', fontSize: 14, fontWeight: 800, whiteSpace: 'nowrap' }}>{m.stages[stage]}</div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, flexWrap: 'wrap', padding: '12px 16px', borderRadius: 22, background: 'rgba(255,255,255,.85)' }}>
          <span className="kd-f" style={{ fontSize: 18 }}>Mutluluk</span>
          <Hearts n={happy} img={m.heartImg} />
          <span style={{ fontSize: 14, fontWeight: 800, color: theme.sub }}>{happyText(happy)}</span>
        </div>

        <div style={{ padding: 18, borderRadius: 30, background: '#FFFFFF', boxShadow: `0 18px 36px -20px ${theme.shadow}`, display: 'flex', flexDirection: 'column', gap: 12 }}>
          <h2 className="kd-f" style={{ fontSize: 22 }}>Topladıkların</h2>
          {counts.total === 0 && <p style={{ margin: 0, fontSize: 15, fontWeight: 700, color: theme.sub }}>Ünitenin bütün duraklarını bitir, {m.to.toLocaleLowerCase('tr')} hediye kazan!</p>}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(96px, 1fr))', gap: 10 }}>
            {m.rewards.map((r, ri) => {
              const k = r.img
              const n = counts.per[ri] ?? 0
              if (n === 0) return null   // yuvada yalnızca kazanılmış hediyeler (gri/soluk hali yok)
              return (
                <button key={k} className="kd-lift kd-tap" disabled={n === 0} aria-label={`${r.name}: ${n}`}
                  onClick={() => { setWiggle(k); life.tap(); window.setTimeout(() => setWiggle(w => (w === k ? null : w)), 900) }}
                  style={{ position: 'relative', aspectRatio: '1', borderRadius: 20, background: theme.page, border: `2px solid ${theme.accentSoft}`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, padding: 6 }}>
                  <img className={wiggle === k ? 'kd-hop' : undefined} src={IMG(r.img)} alt="" style={{ width: '56%', filter: n ? 'none' : 'grayscale(1)', opacity: n ? 1 : 0.3 }} />
                  <span style={{ fontSize: 13, fontWeight: 800, color: theme.sub, textAlign: 'center', lineHeight: 1.1 }}>{r.name}</span>
                  {n > 0 && <span style={{ position: 'absolute', top: 6, right: 8, padding: '1px 7px', borderRadius: 999, background: theme.accent, color: '#FFFFFF', fontSize: 12, fontWeight: 800 }}>×{n}</span>}
                </button>
              )
            })}
          </div>
        </div>
      </div>
    </div>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// Sürpriz kutusu ve ünite kutlaması (tam renkli ekranlar)
// ═══════════════════════════════════════════════════════════════════════════
function SurpriseScreen({ theme, m, gift, onDone }: { theme: KTheme; m: Mascot; gift: number; onDone: () => void }) {
  const [open, setOpen] = useState(false)
  const [burst, setBurst] = useState(() => Date.now())
  const r = m.rewards[gift] ?? m.rewards[0]
  return (
    <div className="kd kd-overlay kd-fade" role="dialog" aria-modal="true" aria-label="Sürpriz kutusu" style={{ background: theme.surprise, color: theme.ink }}>
      <KidsStyle />
      <div className="kd-rays" />
      <img className="kd-floaty" src={IMG('cloud')} alt="" style={{ position: 'absolute', left: -20, top: 60, width: 130, opacity: 0.9 }} />
      <img className="kd-drift" src={IMG('cloud')} alt="" style={{ position: 'absolute', right: -10, bottom: 120, width: 110, opacity: 0.85 }} />
      {!open ? (
        <>
          <button className="kd-gift" onClick={() => { setOpen(true); setBurst(Date.now()) }} aria-label="Sürpriz kutusunu aç" style={{ position: 'relative', background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>
            <img src={IMG('gift')} alt="" style={{ width: 190, height: 190, filter: 'drop-shadow(0 20px 24px rgba(60,20,80,.35))' }} />
          </button>
          <h2 className="kd-f" style={{ position: 'relative', fontSize: 38, fontWeight: 700 }}>Bir sürprizin var!</h2>
          <p style={{ position: 'relative', margin: 0, fontSize: 18, fontWeight: 800 }}>Bütün durakları bitirdin. Kutuya dokun ve aç.</p>
        </>
      ) : (
        <>
          <div style={{ position: 'relative', width: 210, height: 210, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <img className="kd-twinkle" src={IMG('sparkles')} alt="" style={{ position: 'absolute', left: -6, top: 4, width: 60 }} />
            <img className="kd-twinkle" src={IMG('sparkles')} alt="" style={{ position: 'absolute', right: -4, bottom: 16, width: 48, animationDelay: '.7s' }} />
            <img className="kd-popin" src={IMG(r.img)} alt={r.name} style={{ width: 180, height: 180 }} />
          </div>
          <h2 className="kd-f" style={{ position: 'relative', fontSize: 34, fontWeight: 700 }}>{m.to} {r.name.toLocaleLowerCase('tr')} kazandın!</h2>
          <p style={{ position: 'relative', margin: 0, fontSize: 17, fontWeight: 800 }}>{m.of} yuvasına eklendi.</p>
          <button className="kd-btn kd-f" onClick={onDone} style={{ position: 'relative', marginTop: 8, minHeight: 58, padding: '0 34px', borderRadius: 20, background: '#FFFFFF', color: theme.accent, fontSize: 21, boxShadow: '0 14px 24px -12px rgba(40,20,60,.6)' }}>{m.give}</button>
        </>
      )}
      <Confetti burst={burst} colors={theme.conf} n={open ? 46 : 28} />
    </div>
  )
}

function FinaleScreen({ theme, m, topic, grewTo, onNest, onClose }: { theme: KTheme; m: Mascot; topic: KidsTopic; grewTo: string | null; onNest: () => void; onClose: () => void }) {
  const [burst] = useState(() => Date.now())
  return (
    <div className="kd kd-overlay kd-fade" role="dialog" aria-modal="true" aria-label="Ünite tamam" style={{ background: theme.finale, color: theme.ink }}>
      <KidsStyle />
      <div className="kd-rays" />
      <img className="kd-twinkle" src={IMG('party')} alt="" style={{ position: 'absolute', left: '8%', top: '12%', width: 84 }} />
      <img className="kd-twinkle" src={IMG('party')} alt="" style={{ position: 'absolute', right: '8%', top: '16%', width: 76, transform: 'scaleX(-1)', animationDelay: '.6s' }} />
      <div style={{ position: 'relative', display: 'flex', alignItems: 'flex-end', gap: 6 }}>
        <img className="kd-popin" src={IMG(m.happy)} alt="" style={{ width: 96, height: 96, animationDelay: '.25s' }} />
        <img className="kd-popin" src={IMG('trophy')} alt="" style={{ width: 170, height: 170, filter: 'drop-shadow(0 20px 24px rgba(90,40,10,.3))' }} />
      </div>
      <h2 className="kd-f" style={{ position: 'relative', fontSize: 40, fontWeight: 700 }}>Konu tamam!</h2>
      <p style={{ position: 'relative', margin: 0, fontSize: 18, fontWeight: 800 }}>{topic.title} bitti. Kupan {m.of.toLocaleLowerCase('tr')} yuvasına kondu.</p>
      {grewTo && <p className="kd-pop" style={{ position: 'relative', margin: 0, padding: '8px 16px', borderRadius: 16, background: 'rgba(255,255,255,.85)', fontSize: 18, fontWeight: 800 }}>{m.my} büyüdü: {grewTo}!</p>}
      <div style={{ position: 'relative', display: 'flex', gap: 10, flexWrap: 'wrap', justifyContent: 'center', marginTop: 10 }}>
        <button className="kd-btn kd-f" onClick={onNest} style={{ minHeight: 58, padding: '0 30px', borderRadius: 20, background: theme.accent, color: '#FFFFFF', fontSize: 21, boxShadow: '0 14px 24px -12px rgba(40,20,60,.6)' }}>Yuvaya git</button>
        <button className="kd-btn kd-f" onClick={onClose} style={{ minHeight: 58, padding: '0 26px', borderRadius: 20, background: '#FFFFFF', color: theme.accent, fontSize: 20 }}>Haritaya dön</button>
      </div>
      <Confetti burst={burst} colors={theme.conf} n={70} />
    </div>
  )
}

// ═══ Kart ekranları ═══════════════════════════════════════════════════════
// ── Grammar: kurallar büyük kartlarda, tek tek ───────────────────────────────
function KidsGrammar({ topic, deps, onBack, onDone }: { topic: KidsTopic; deps: KidsDeps; onBack: () => void; onDone: () => void }) {
  const slots = topic.grammar.slots
  const [si, setSi] = useState(0)
  const [bi, setBi] = useState(0)
  const [burst, setBurst] = useState(0)
  const slot = slots[Math.min(si, slots.length - 1)]
  const blocks = slot?.blocks ?? []
  const block = blocks[Math.min(bi, blocks.length - 1)]
  const last = bi >= blocks.length - 1
  const lastSlot = si >= slots.length - 1
  const color = CARD_META.grammar.bg
  useEffect(() => { window.scrollTo(0, 0) }, [si, bi])
  const renderLines = (text: string, size: number) => text.split('\n---\n').map((sec, i) => (
    <div key={i} style={{ borderTop: i > 0 ? '2px dashed #E4E0EE' : 'none', paddingTop: i > 0 ? 12 : 0, marginTop: i > 0 ? 12 : 0 }}>
      {sec.split('\n').map((line, li) => {
        if (!line.trim()) return <div key={li} style={{ height: 8 }} />
        const img = line.trim().match(/^\(\(([^\s()]+)\)\)$/)
        if (img) return <img key={li} src={img[1]} alt="" style={{ width: '100%', aspectRatio: '3 / 2', objectFit: 'cover', borderRadius: 18, display: 'block', margin: '8px 0' }} />
        return <p key={li} style={{ margin: '0 0 6px', fontSize: size, lineHeight: 1.55, fontWeight: 700 }}>{deps.renderInline(line)}</p>
      })}
    </div>
  ))
  return (
    <Frame topic={topic} card="grammar" onBack={onBack} sub={blocks.length > 1 ? <Dots total={blocks.length} current={bi} done={false} color={color} /> : undefined}>
      {slots.length > 1 && (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {slots.map((s, i) => (
            <button key={s.slot} className="kd-tap" onClick={() => { setSi(i); setBi(0) }} style={{ minHeight: 44, padding: '0 16px', borderRadius: 999, fontWeight: 800, fontSize: 16, background: i === si ? color : '#FFFFFF', color: i === si ? '#FFFFFF' : '#3B3650', border: `2px solid ${color}44` }}>{s.label}</button>
          ))}
        </div>
      )}
      {block && (
        <div key={`${si}-${bi}`} className="kd-pop" style={
          block.type === 'HEADER' ? { padding: '22px 20px', borderRadius: 26, background: '#EEF2FF', border: `3px solid ${color}`, color: '#1E1B4B' }
          : block.type === 'NOTE' ? { padding: '18px 20px', borderRadius: 24, background: '#FEF9C3', border: '2px solid #FDE047', color: '#713F12' }
          : { padding: '20px', borderRadius: 26, background: '#FFFFFF', border: `3px solid ${color}22` }}>
          {block.type === 'HEADER'
            ? <div className="kd-h" style={{ fontSize: 28, lineHeight: 1.2 }}>{block.content.split('\n').map((l, i) => <div key={i}>{deps.renderInline(l)}</div>)}</div>
            : renderLines(block.content, block.type === 'NOTE' ? 17 : 20)}
        </div>
      )}
      <div style={{ display: 'flex', gap: 10 }}>
        <button className="kd-soft kd-tap" disabled={bi === 0} onClick={() => setBi(b => Math.max(0, b - 1))} style={{ border: `2px solid ${color}44`, color: '#3B3650', opacity: bi === 0 ? .45 : 1, flex: '0 0 auto' }}>← Geri</button>
        {last && lastSlot
          ? <button className="kd-big kd-tap" style={{ background: '#16A34A', flex: 1 }} onClick={() => { setBurst(Date.now()); onDone(); window.setTimeout(onBack, 900) }}>Bitti!</button>
          : last
            ? <button className="kd-big kd-tap" style={{ background: color, flex: 1 }} onClick={() => { setSi(i => i + 1); setBi(0) }}>Sonraki bölüm →</button>
            : <button className="kd-big kd-tap" style={{ background: color, flex: 1 }} onClick={() => setBi(b => b + 1)}>İleri →</button>}
      </div>
      <Confetti burst={burst} />
    </Frame>
  )
}

// ── Dinle: video ya da ses, altında büyük altyazı ───────────────────────────
function KidsListen({ topic, onBack, onDone }: { topic: KidsTopic; onBack: () => void; onDone: () => void }) {
  const { url, segments } = topic.listen
  const isVideo = /\.(mp4|mov|webm|m4v)(\?|$)/i.test(url)
  const mediaRef = useRef<HTMLVideoElement & HTMLAudioElement>(null)
  const [t, setT] = useState(0)
  const [dur, setDur] = useState(0)
  const [playing, setPlaying] = useState(false)
  const counted = useRef(false)
  const [ended, setEnded] = useState(false)
  const [burst, setBurst] = useState(0)
  const color = CARD_META.listen.bg
  const cur = segments.find(s => t >= s.start && t < s.end + 0.15)
  const common = {
    ref: mediaRef, src: url || undefined, preload: 'metadata' as const,
    onTimeUpdate: () => setT(mediaRef.current?.currentTime ?? 0),
    onLoadedMetadata: () => setDur(mediaRef.current?.duration ?? 0),
    onPlay: () => { setPlaying(true); if (!counted.current) { counted.current = true; activityStat('audio', st => bump(st, 'plays')) } },
    onPause: () => setPlaying(false),
    onEnded: () => { setPlaying(false); if (!ended) { setEnded(true); setBurst(Date.now()); onDone() } },
  }
  const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`
  return (
    <Frame topic={topic} card="listen" onBack={onBack}>
      {!url && topic.previewTags?.listen ? (
        <div style={{ width: '100%', aspectRatio: '16 / 9', borderRadius: 24, background: '#1E1B2E', border: `4px solid ${color}`, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#FFFFFF', fontWeight: 800, fontSize: 18, textAlign: 'center', padding: 16 }}>
          Sahne videosu buraya gelecek
        </div>
      ) : isVideo ? (
        <video {...common} controls playsInline style={{ width: '100%', borderRadius: 24, background: '#000', display: 'block', border: `4px solid ${color}` }} />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '26px 20px', borderRadius: 28, background: '#FFFFFF', border: `3px solid ${color}33` }}>
          <audio {...common} />
          <PlayButton big playing={playing} color={color} label="Dinle" onClick={() => { const a = mediaRef.current; if (!a) return; if (a.paused) void a.play().catch(() => undefined); else a.pause() }} />
          <div style={{ width: '100%', display: 'flex', alignItems: 'center', gap: 10 }}>
            <span style={{ fontWeight: 800, fontSize: 14, color: '#5B5670', minWidth: 40 }}>{fmt(t)}</span>
            <input type="range" min={0} max={dur || 0} step={0.1} value={Math.min(t, dur || 0)} aria-label="Konum"
              onChange={e => { const a = mediaRef.current; if (a) { a.currentTime = Number(e.target.value); setT(a.currentTime) } }}
              style={{ flex: 1, accentColor: color, height: 28 }} />
            <span style={{ fontWeight: 800, fontSize: 14, color: '#5B5670', minWidth: 40, textAlign: 'right' }}>{fmt(dur)}</span>
          </div>
        </div>
      )}
      {segments.length > 0 && (
        <div style={{ minHeight: 96, padding: '18px 20px', borderRadius: 24, background: '#FFFFFF', border: `3px solid ${cur ? color : '#E4E0EE'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
          <span className="kd-h" style={{ fontSize: 26, lineHeight: 1.25, color: cur ? '#1E1B2E' : '#9A94AE' }}>{cur ? cur.text : '♪'}</span>
        </div>
      )}
      {ended && (
        <div className="kd-pop" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '20px', borderRadius: 26, background: '#FFFFFF', textAlign: 'center' }}>
          <StarIcon size={64} className="kd-star" />
          <div className="kd-h" style={{ fontSize: 28, color }}>Sonuna kadar dinledin!</div>
          <button className="kd-big kd-tap" style={{ background: color }} onClick={onBack}>Haritaya dön</button>
        </div>
      )}
      <Confetti burst={burst} />
    </Frame>
  )
}

// ── Dictation: cümleyi dinle, yaz; yanlışta ipucu, kırmızı yok ─────────────
function KidsDictation({ topic, deps, onBack, onDone }: { topic: KidsTopic; deps: KidsDeps; onBack: () => void; onDone: () => void }) {
  const segs = topic.dictation.segments
  const url = topic.dictation.url
  const audio = useKidsAudio()
  const color = CARD_META.dictation.bg
  const fresh = () => ({ i: 0, typed: '', status: 'idle' as 'idle' | 'ok' | 'wrong', tried: false, wrongFirst: false, revealed: false, stars: 0, firstOk: 0, done: false, shake: 0 })
  const [st, setSt] = useState(fresh)
  const [slow, setSlow] = useState(false)
  const [burst, setBurst] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const seg = segs[Math.min(st.i, segs.length - 1)]
  const playCur = (idx = st.i) => { const s = segs[idx]; if (s) void audio.play(url, s.start, s.end, slow ? 0.75 : 1) }
  const ok = st.status === 'ok'
  // Dictation kontrolü (dictationCheck): hizalama, kısaltma notu, sayılar, isimler beklenmez
  const nameSet = useMemo(() => buildNameSet(segs.map(s => s.text), { show: topic.dictation.namesShow, ask: topic.dictation.namesAsk }), [segs, topic.dictation.namesShow, topic.dictation.namesAsk])
  const names = seg ? namesInSentence(seg.text, nameSet) : []
  const res = useMemo(() => (st.status !== 'idle' && seg ? checkDictation(seg.text, st.typed, nameSet) : null), [st.status, seg, st.typed, nameSet])
  const hint = st.status === 'wrong' && res ? res : null

  function check() {
    if (!seg || ok || !st.typed.trim()) return
    const r = checkDictation(seg.text, st.typed, nameSet)
    if (!st.tried) {
      activityStat('dictation', s => { bump(s, 'written'); if (r.allOk) bump(s, 'first') })
      if (!r.allOk) activityMiss('dictation', seg.text, st.typed)
    } else if (r.allOk && st.wrongFirst) {
      activityStat('dictation', s => bump(s, 'hinted'))
    }
    if (r.allOk && !st.tried) setBurst(Date.now())
    setSt(p => ({ ...p, status: r.allOk ? 'ok' : 'wrong', tried: true, wrongFirst: p.wrongFirst || (!p.tried && !r.allOk), firstOk: p.firstOk + (r.allOk && !p.tried ? 1 : 0), stars: p.stars + (r.allOk && !p.tried ? 1 : 0), shake: r.allOk ? p.shake : p.shake + 1 }))
  }
  function next() {
    audio.stop()
    if (st.i + 1 >= segs.length) { setSt(p => ({ ...p, done: true, status: 'idle' })); setBurst(Date.now()); onDone(); return }
    const ni = st.i + 1
    setSt(p => ({ ...p, i: ni, typed: '', status: 'idle', tried: false, wrongFirst: false, revealed: false }))
    playCur(ni)
    window.setTimeout(() => inputRef.current?.focus(), 50)
  }
  const canCheck = ok || !!st.typed.trim()
  return (
    <Frame topic={topic} card="dictation" onBack={() => { audio.stop(); onBack() }} right={<StarCounter n={st.stars} />}
      sub={!st.done ? <Dots total={segs.length} current={st.i} done={ok} color={color} /> : undefined}>
      {st.done ? (
        <DoneBox title="Süpersin!" line={`İlk denemede ${st.firstOk} / ${segs.length} doğru`} color={color} onAgain={() => { setSt(fresh()); }} onBack={onBack} backLabel="Haritaya dön" />
      ) : (
        <>
          <div style={{ display: 'flex', alignItems: 'center', gap: 16, padding: 18, borderRadius: 26, background: '#FFFFFF', border: `3px solid ${color}33` }}>
            <PlayButton big playing={audio.playing} color={color} label="Cümleyi dinle" onClick={() => (audio.playing ? audio.stop() : playCur())} />
            <div style={{ flex: 1 }}>
              <div className="kd-h" style={{ fontSize: 24 }}>Dinle ve yaz</div>
              <button className="kd-tap" onClick={() => setSlow(s => !s)} aria-pressed={slow} style={{ marginTop: 6, minHeight: 40, padding: '0 14px', borderRadius: 999, background: slow ? color : '#FFFFFF', color: slow ? '#FFFFFF' : '#3B3650', border: `2px solid ${color}55`, fontWeight: 800, fontSize: 15 }}>🐢 Yavaş</button>
            </div>
          </div>
          {names.length > 0 && (
            <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 6, fontSize: 16, fontWeight: 800, color: '#3B3650' }}>
              İsimler:
              {names.map(n => <span key={n} className="kd-chip" style={{ background: '#FFFFFF', color: '#3B3650', border: `2px dashed ${color}55` }}>{n}</span>)}
              <span style={{ fontSize: 14, fontWeight: 700, color: '#6B6680' }}>(bunları yazmasan da olur)</span>
            </div>
          )}
          <label htmlFor="kd-dict" style={{ fontSize: 16, fontWeight: 800, color: '#3B3650', marginBottom: -8 }}>Cevabın</label>
          <input id="kd-dict" ref={inputRef} key={`${st.i}-${st.shake}`} className={'kd-input' + (st.status === 'wrong' ? ' kd-shake' : '')} value={st.typed} readOnly={ok} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} placeholder="Buraya yaz…"
            onChange={e => { const v = e.target.value; setSt(p => ({ ...p, typed: v, status: p.status === 'ok' ? 'ok' : 'idle' })) }}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (ok) next(); else check() } }}
            style={{ border: ok ? '3px solid #22C55E' : st.status === 'wrong' ? '3px solid #FB923C' : `3px solid ${color}44`, background: ok ? '#F0FDF4' : '#FFFFFF' }} />
          {ok && <OkBox wrongFirst={st.wrongFirst} />}
          {ok && res && res.notes.map((nt, k) => (
            <div key={k} style={{ padding: '10px 14px', borderRadius: 16, background: '#F5F3FF', border: '2px solid #DDD6FE', fontSize: 16, fontWeight: 800, color: '#5B21B6' }}>💡 {dictNoteText(nt)}</div>
          ))}
          {hint && (
            <div style={{ padding: '14px 16px', borderRadius: 20, background: '#FFF7ED', border: '2px solid #FDBA74' }}>
              <div className="kd-h" style={{ fontSize: 22, color: '#9A3412' }}>Neredeyse! Bir daha dene</div>
              {hint.hintParts.some(p => p.kind === 'hint') && <HintRow parts={hint.hintParts} />}
              {hint.extras.length > 0 && <div style={{ marginTop: 6, fontSize: 17, fontWeight: 800, color: '#9A3412' }}>Fazladan kelime var: {hint.extras.join(', ')}</div>}
            </div>
          )}
          {st.revealed && !ok && seg && (
            <div style={{ padding: '12px 16px', borderRadius: 18, background: '#FEF9C3', border: '2px solid #FDE047', fontSize: 18, fontWeight: 800, color: '#713F12' }}>Cevap: {seg.text} <span style={{ fontWeight: 700 }}>— şimdi sen yaz</span></div>
          )}
          <button className="kd-big kd-tap" disabled={!canCheck} style={{ background: ok ? '#16A34A' : color }} onClick={() => (ok ? next() : check())}>{ok ? (st.i + 1 >= segs.length ? 'Bitir' : 'Sonraki') : 'Kontrol et'}</button>
          {!ok && st.wrongFirst && !st.revealed && (
            <button className="kd-soft kd-tap" style={{ border: '2px solid #E9D5FF', color: '#6B21A8' }} onClick={() => setSt(p => ({ ...p, revealed: true }))}>Cevabı göster</button>
          )}
        </>
      )}
      <Confetti burst={burst} />
    </Frame>
  )
}

function OkBox({ wrongFirst }: { wrongFirst: boolean }) {
  return (
    <div className="kd-pop" style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '14px 16px', borderRadius: 20, background: '#DCFCE7', border: '2px solid #86EFAC' }}>
      <StarIcon size={44} className="kd-star" />
      <div>
        <div className="kd-h" style={{ fontSize: 26, color: '#166534' }}>{wrongFirst ? 'Düzelttin!' : 'Harika!'}</div>
        <div style={{ fontSize: 15, fontWeight: 700, color: '#166534' }}>{wrongFirst ? 'Doğru cümle bu.' : 'İlk denemede doğru, bir yıldız!'}</div>
      </div>
    </div>
  )
}

// ── Drill: Drill tablosundaki cevabı belli maddeler, oyun gibi ──────────────
// Tekrar takvimi (A1/A2'deki aralıklı tekrar) burada yok: her girişte bir tur.
// Çeviri kartı da bu ekranı kullanır (card = 'translate'; maddeler cue_response)
function KidsDrill({ topic, deps, onBack, onDone, card = 'drill' }: { topic: KidsTopic; deps: KidsDeps; onBack: () => void; onDone: () => void; card?: 'drill' | 'translate' }) {
  const items = topic[card].items
  const color = CARD_META[card].bg
  // Drill'in renkleri aynen; Çeviri kendi turuncu tonunda
  const tone = card === 'drill' ? { line: '#FBCFE8', ink: '#9D174D', soft: '#FDF2F8' } : { line: '#FED7AA', ink: '#9A3412', soft: '#FFF7ED' }
  const fresh = () => ({ i: 0, typed: '', status: 'idle' as 'idle' | 'ok' | 'wrong', tried: false, wrongFirst: false, revealed: false, stars: 0, firstOk: 0, done: false, shake: 0 })
  const [st, setSt] = useState(fresh)
  const [burst, setBurst] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  const q = items[Math.min(st.i, items.length - 1)]
  const ok = st.status === 'ok'
  const hint = st.status === 'wrong' && q ? deps.answerHint(q.expected, st.typed) : null
  // Mikrofon (P39): Drill tablosundaki "konusma" sütunu açıksa. Söylenen cümle
  // kutuya yazılır; çocuk "Kontrol et"e basar ya da kutuda düzeltir. Ses saklanmaz.
  const [canSpeak] = useState(() => speechSupported())
  const speechOn = canSpeak && !!q?.speech
  const ds = useDrillSpeech(t => setSt(p => (p.status === 'ok' ? p : { ...p, typed: t, status: 'idle' })))

  function check() {
    if (!q || ok || !st.typed.trim()) return
    const r = deps.answerHint(q.expected, st.typed)
    // Konuşma cevapları: yalnızca mikrofonla verilen cevaplar (öğretmen önizlemesi yazılmaz)
    if (speechOn && ds.heard) {
      activitySpeech({
        question_id: `${topic.id}|${card}|${st.i + 1}`,
        question_text: `${card === 'drill' ? 'Drill' : 'Çeviri'}: ${q.cue}`,
        question_type: 'fixed',
        raw_text: ds.heard,
        confirmed_text: st.typed.trim(),
        input_mode: 'voice',
        result: r.allOk ? 'correct' : 'wrong',
      })
    }
    if (!st.tried) {
      activityStat(card, s => {
        const ids: string[] = Array.isArray(s.topics) ? s.topics : (s.topics = [])
        if (q.topicId && !ids.includes(q.topicId) && ids.length < 200) ids.push(q.topicId)
        bump(s, r.allOk ? 'ok' : 'hard')
        if (!r.allOk && q.topicId) {
          const h = s.hard_topics && typeof s.hard_topics === 'object' ? s.hard_topics : (s.hard_topics = {})
          const e = h[q.topicId] || (h[q.topicId] = { label: q.topicLabel || q.topicId, n: 0 })
          e.n = (Number(e.n) || 0) + 1
        }
      })
      if (r.allOk) setBurst(Date.now())
    }
    setSt(p => ({ ...p, status: r.allOk ? 'ok' : 'wrong', tried: true, wrongFirst: p.wrongFirst || (!p.tried && !r.allOk), firstOk: p.firstOk + (r.allOk && !p.tried ? 1 : 0), stars: p.stars + (r.allOk && !p.tried ? 1 : 0), shake: r.allOk ? p.shake : p.shake + 1 }))
  }
  function next() {
    ds.reset()
    if (st.i + 1 >= items.length) { setSt(p => ({ ...p, done: true, status: 'idle' })); setBurst(Date.now()); onDone(); return }
    setSt(p => ({ ...p, i: p.i + 1, typed: '', status: 'idle', tried: false, wrongFirst: false, revealed: false }))
    window.setTimeout(() => inputRef.current?.focus(), 50)
  }
  const canCheck = ok || !!st.typed.trim()
  const listening = ds.rec.listening
  return (
    <Frame topic={topic} card={card} onBack={() => { ds.reset(); onBack() }} right={<StarCounter n={st.stars} />}
      sub={!st.done ? <Dots total={items.length} current={st.i} done={ok} color={color} /> : undefined}>
      {st.done ? (
        <DoneBox title="Süpersin!" line={`İlk denemede ${st.firstOk} / ${items.length} doğru`} color={color} onAgain={() => setSt(fresh())} onBack={onBack} backLabel="Haritaya dön" />
      ) : q && (
        <>
          <div style={{ padding: 20, borderRadius: 26, background: '#FFFFFF', border: `3px solid ${tone.line}` }}>
            <div style={{ fontSize: 15, fontWeight: 800, color: tone.ink, letterSpacing: '.03em' }}>{q.instruction}</div>
            {q.model && <div style={{ marginTop: 8, padding: '8px 12px', borderRadius: 14, background: tone.soft, fontSize: 17, fontWeight: 700, color: '#5B5670' }}>Örnek: <b style={{ color: '#1E1B2E' }}>{deps.renderInline(q.model)}</b></div>}
            <div className="kd-h" style={{ marginTop: 8, fontSize: 30, lineHeight: 1.15 }}>{q.cue}</div>
          </div>
          <label htmlFor="kd-drill" style={{ fontSize: 16, fontWeight: 800, color: '#3B3650', marginBottom: -8 }}>{speechOn ? 'Cevabın · yaz ya da mikrofona söyle' : 'Cevabın'}</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <input id="kd-drill" ref={inputRef} key={`${st.i}-${st.shake}`} className={'kd-input' + (st.status === 'wrong' ? ' kd-shake' : '')} value={st.typed} readOnly={ok} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} placeholder={speechOn ? 'Yaz ya da söyle…' : 'Buraya yaz…'}
              onChange={e => { const v = e.target.value; setSt(p => ({ ...p, typed: v, status: p.status === 'ok' ? 'ok' : 'idle' })) }}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (ok) next(); else check() } }}
              style={{ flex: 1, minWidth: 0, border: ok ? '3px solid #22C55E' : st.status === 'wrong' ? '3px solid #FB923C' : `3px solid ${tone.line}`, background: ok ? '#F0FDF4' : '#FFFFFF' }} />
            {speechOn && !ok && (
              <button type="button" className={'kd-tap' + (listening ? ' kd-pulse' : '')} onClick={() => ds.rec.toggle()} aria-label={listening ? 'Dinlemeyi durdur' : 'Mikrofonla söyle'}
                style={{ width: 62, height: 62, flexShrink: 0, borderRadius: '50%', background: listening ? color : '#FFFFFF', border: `3px solid ${color}`, color: listening ? '#FFFFFF' : color, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                {listening
                  ? <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="3" /></svg>
                  : <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0" /><path d="M12 18v3" /></svg>}
              </button>
            )}
          </div>
          {speechOn && !ok && listening && (
            <div style={{ padding: '10px 14px', borderRadius: 16, background: '#F1F6FB', border: '2px solid #C9DCEC', fontSize: 16, fontWeight: 800, color: '#2F4F6B' }}>
              Dinliyorum… Şimdi söyle!{ds.rec.interim && <div style={{ marginTop: 4, fontWeight: 700 }}>{ds.rec.interim}</div>}
            </div>
          )}
          {speechOn && !ok && !listening && ds.rec.errorText && (
            <div style={{ padding: '10px 14px', borderRadius: 16, background: '#FEF3C7', color: '#92400E', fontSize: 15, fontWeight: 700, lineHeight: 1.45 }}>{ds.rec.errorText}</div>
          )}
          {speechOn && !ok && !listening && ds.heard && st.status !== 'wrong' && (
            <div style={{ padding: '12px 14px', borderRadius: 16, background: '#F1F6FB', border: '2px solid #C9DCEC', color: '#2F4F6B' }}>
              <div style={{ fontSize: 15, fontWeight: 800, marginBottom: 4 }}>Bunu mu söyledin?</div>
              <HighlightedSentence text={ds.heard} size={22} />
              <div style={{ fontSize: 14, fontWeight: 700, marginTop: 6 }}>Doğruysa Kontrol et'e bas. Değilse kutuda düzelt.</div>
            </div>
          )}
          {ok && <OkBox wrongFirst={st.wrongFirst} />}
          {hint && (
            <div style={{ padding: '14px 16px', borderRadius: 20, background: '#FFF7ED', border: '2px solid #FDBA74' }}>
              <div className="kd-h" style={{ fontSize: 22, color: '#9A3412' }}>Neredeyse! Bir daha dene</div>
              {hint.extra ? <div style={{ marginTop: 6, fontSize: 17, fontWeight: 800, color: '#9A3412' }}>Cümlenin sonunda fazladan kelime var.</div> : <HintRow parts={hint.parts} />}
            </div>
          )}
          {st.revealed && !ok && (
            <div style={{ padding: '12px 16px', borderRadius: 18, background: '#FEF9C3', border: '2px solid #FDE047', fontSize: 18, fontWeight: 800, color: '#713F12' }}>Cevap: {deps.showExpected(q.expected)} <span style={{ fontWeight: 700 }}>— şimdi sen yaz</span></div>
          )}
          <button className="kd-big kd-tap" disabled={!canCheck} style={{ background: ok ? '#16A34A' : color }} onClick={() => (ok ? next() : check())}>{ok ? (st.i + 1 >= items.length ? 'Bitir' : 'Sonraki') : 'Kontrol et'}</button>
          {!ok && st.wrongFirst && !st.revealed && (
            <button className="kd-soft kd-tap" style={{ border: '2px solid #E9D5FF', color: '#6B21A8' }} onClick={() => setSt(p => ({ ...p, revealed: true }))}>Cevabı göster</button>
          )}
        </>
      )}
      <Confetti burst={burst} />
    </Frame>
  )
}

// ── Shadowing: büyük cümle kartı, dinle ve tekrar et ────────────────────────
// Konuşma açıksa (Units'te shadowing_konusma boş) büyük mikrofon: çocuk cümleyi
// söyler, söylediği kelimeler yeşil olur; hepsini söyleyince konfeti. Ses
// saklanmaz; tanıyıcının yazdığı cümle çocuğun Konuşma cevaplarına yazılır
// (öğretmen önizlemesi kaydedilmez).
function KidsShadowing({ topic, onBack, onDone }: { topic: KidsTopic; onBack: () => void; onDone: () => void }) {
  const { url, segments, clips } = topic.shadowing
  const audio = useKidsAudio()
  const color = CARD_META.shadowing.bg
  const sentences = clips.length > 0 ? segments.map((s, i) => ({ text: s.text, clip: clips[i] ?? '' })) : segments.map(s => ({ text: s.text, clip: '' }))
  const [i, setI] = useState(0)
  const [slow, setSlow] = useState(false)
  const [burst, setBurst] = useState(0)
  const [canSpeak] = useState(() => speechSupported())
  const [heardLast, setHeardLast] = useState(false)
  const [finished, setFinished] = useState(false)
  const speechOn = canSpeak && topic.shadowing.speech !== false
  const rate = slow ? 0.75 : 1
  const cur = sentences[i]
  const sp = useShadowSpeech(cur?.text ?? '', (heard, r) => {
    activitySpeech({
      question_id: `${topic.id}|shadowing|${i + 1}`,
      question_text: `Shadowing: ${(cur?.text ?? '').trim()}`,
      question_type: 'fixed',
      raw_text: heard,
      confirmed_text: heard,
      input_mode: 'voice',
      result: r.complete ? 'correct' : 'wrong',
    })
    if (r.complete) setBurst(Date.now())
  })
  function track(idx: number) {
    activityStat('shadowing', s => {
      const seen: number[] = Array.isArray(s.s) ? s.s : (s.s = [])
      if (seen.includes(idx)) bump(s, 'replays'); else if (seen.length < 500) seen.push(idx)
      const sp = s.speeds && typeof s.speeds === 'object' ? s.speeds : (s.speeds = {})
      const k = String(rate)
      sp[k] = (Number(sp[k]) || 0) + 1
    })
  }
  function playAt(idx: number) {
    const sen = sentences[idx]
    if (!sen) return
    if (sp.rec.listening) sp.rec.abort()
    track(idx)
    if (idx === sentences.length - 1) setHeardLast(true)
    if (sen.clip) void audio.play(sen.clip, 0, undefined, rate)
    else { const s = segments[idx]; void audio.play(url, s.start, s.end, rate) }
  }
  function go(d: number) {
    const ni = Math.max(0, Math.min(sentences.length - 1, i + d))
    if (ni === i) return
    setI(ni)
    playAt(ni)
  }
  function listen() {
    if (sp.rec.listening) { sp.rec.stop(); return }
    audio.stop()
    sp.start()
  }
  const listening = sp.rec.listening
  const result = !listening ? sp.result : null
  return (
    <Frame topic={topic} card="shadowing" onBack={() => { audio.stop(); sp.rec.abort(); onBack() }} sub={<Dots total={sentences.length} current={i} done={false} color={color} />}>
      <div key={i} className="kd-pop" style={{ minHeight: 150, padding: '24px 20px', borderRadius: 28, background: '#FFFFFF', border: `4px solid ${audio.playing ? color : `${color}33`}`, display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', transition: 'border-color .2s' }}>
        <span className="kd-h" style={{ fontSize: 30, lineHeight: 1.25 }}>{cur?.text}</span>
      </div>
      <p style={{ margin: 0, textAlign: 'center', fontSize: 17, fontWeight: 800, color: '#5B5670' }}>Dinle, sonra sesli tekrar et!</p>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 18 }}>
        <button className="kd-soft kd-tap" disabled={i === 0} onClick={() => go(-1)} aria-label="Önceki cümle" style={{ border: `2px solid ${color}44`, color: '#3B3650', opacity: i === 0 ? .45 : 1, width: 64, padding: 0, fontSize: 24 }}>⏮</button>
        <PlayButton big playing={audio.playing} color={color} label="Cümleyi dinle" onClick={() => (audio.playing ? audio.stop() : playAt(i))} />
        <button className="kd-soft kd-tap" disabled={i >= sentences.length - 1} onClick={() => go(1)} aria-label="Sonraki cümle" style={{ border: `2px solid ${color}44`, color: '#3B3650', opacity: i >= sentences.length - 1 ? .45 : 1, width: 64, padding: 0, fontSize: 24 }}>⏭</button>
      </div>
      <button className="kd-tap" onClick={() => setSlow(s => !s)} aria-pressed={slow} style={{ alignSelf: 'center', minHeight: 44, padding: '0 18px', borderRadius: 999, background: slow ? color : '#FFFFFF', color: slow ? '#FFFFFF' : '#3B3650', border: `2px solid ${color}55`, fontWeight: 800, fontSize: 16 }}>🐢 Yavaş</button>
      {speechOn && cur && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: '18px 16px', borderRadius: 26, background: '#FFFFFF', border: `3px solid ${color}33`, textAlign: 'center' }}>
          <button className={'kd-tap' + (listening ? ' kd-pulse' : '')} onClick={listen} aria-label={listening ? 'Dinlemeyi durdur' : 'Cümleyi söyle'}
            style={{ width: 84, height: 84, borderRadius: '50%', background: listening ? color : '#FFFFFF', border: `4px solid ${color}`, color: listening ? '#FFFFFF' : color, display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: `0 8px 20px ${color}40`, flexShrink: 0 }}>
            {listening
              ? <svg width="32" height="32" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="3" /></svg>
              : <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0" /><path d="M12 18v3" /></svg>}
          </button>
          <div className="kd-h" style={{ fontSize: 22, color: result?.complete ? '#15803D' : '#3B3650' }}>
            {listening ? 'Dinliyorum… Şimdi söyle!' : result ? (result.complete ? 'Harika! Hepsini söyledin!' : 'Bir daha dene!') : 'Şimdi sen söyle!'}
          </div>
          {listening && sp.rec.interim && <div style={{ fontSize: 18, fontWeight: 700, color: '#5B5670' }}>{sp.rec.interim}</div>}
          {sp.rec.errorText && !listening && <div style={{ background: '#FEF3C7', color: '#92400E', borderRadius: 16, padding: '10px 14px', fontSize: 15, fontWeight: 700, lineHeight: 1.45 }}>{sp.rec.errorText}</div>}
          {result && (
            <>
              <div><ShadowWords words={result.words} size={26} /></div>
              {!result.complete && <div style={{ fontSize: 15, fontWeight: 800, color: '#5B5670' }}>{shadowCountText(result)}</div>}
              <button className="kd-soft kd-tap" onClick={() => { audio.stop(); sp.start() }} style={{ border: `2px solid ${color}55`, color: '#3B3650' }}>🔁 Tekrar dene</button>
            </>
          )}
        </div>
      )}
      {heardLast && i === sentences.length - 1 && (
        finished ? (
          <div className="kd-pop" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, padding: 20, borderRadius: 26, background: '#FFFFFF', textAlign: 'center' }}>
            <StarIcon size={64} className="kd-star" />
            <div className="kd-h" style={{ fontSize: 28, color }}>Bütün cümleleri söyledin!</div>
            <button className="kd-big kd-tap" style={{ background: color }} onClick={() => { audio.stop(); sp.rec.abort(); onBack() }}>Haritaya dön</button>
          </div>
        ) : (
          <button className="kd-big kd-tap kd-pop" style={{ background: '#16A34A' }} onClick={() => { audio.stop(); setFinished(true); setBurst(Date.now()); onDone() }}>Bitirdim!</button>
        )
      )}
      <Confetti burst={burst} />
    </Frame>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// Panelin tamamı: ana ekran → konu haritası → kart; yuva. Telefonun geri tuşu
// bir üst ekrana döner; geri dönünce ekran kaldığı kaydırma yerinden açılır.
// ═══════════════════════════════════════════════════════════════════════════
type Nav = { topic: string | null; card: KCard | null; nest: boolean }
const depthOf = (n: Nav) => (n.card ? 2 : n.topic || n.nest ? 1 : 0)
const HOME: Nav = { topic: null, card: null, nest: false }

export function KidsArea({ childName, childArea, account, topics: rawTopics, deps, brainItems, brainStatus, unut, showMemory, persist, scenario = 'start', onBrain, onMemory, onExit, homeScroll }: {
  childName: string
  childArea: ChildArea
  account: Account
  topics: KidsTopic[]
  deps: KidsDeps
  brainItems: MemoryItem[]
  brainStatus: string
  unut: UnutState
  showMemory: boolean
  persist: boolean      // false: öğretmen önizliyor, hiçbir şey kaydedilmez
  scenario?: KidsScenario   // yalnızca önizlemede: giriş ekranındaki durum seçici
  onBrain: () => void
  onMemory: () => void
  onExit: () => void
  homeScroll: { current: number }
}) {
  const theme = THEMES[childArea]
  const m = MASCOTS[childArea]
  const uid = account.id
  const wide = useWide()
  const [nav, setNav] = useState<Nav>(HOME)
  const navRef = useRef(nav)
  navRef.current = nav
  const pushed = useRef(0)
  const scrolls = useRef<number[]>([])
  const prevDepth = useRef(0)

  // ── Durak kayıtları ──
  // Öğretmen önizlemesinde altı durak hep görünür (boşlar örnek içerikle)
  const topics = useMemo(() => (persist ? rawTopics : scenarioTopics(rawTopics, scenario).map(withPreviewSamples)), [rawTopics, persist, scenario])
  const [done, setDone] = useState<Set<string>>(() => (persist ? new Set(readKidsLocal(uid).map(r => stepKey(r.unit_id, r.step))) : scenarioDone(topics, scenario)))
  useEffect(() => {
    if (!persist) return undefined
    let alive = true
    loadKidsProgress(uid)
      .then(rows => { if (alive) setDone(prev => { const s = new Set(prev); rows.forEach(r => s.add(stepKey(r.unit_id, r.step))); return s }) })
      .catch(() => { /* çevrimdışı: cihazdaki kayıtlarla devam */ })
    return () => { alive = false }
  }, [uid, persist])
  const doneRef = useRef(done)
  doneRef.current = done
  const markDone = useCallback((unit: string, step: string): boolean => {
    const k = stepKey(unit, step)
    if (doneRef.current.has(k)) return false
    const s = new Set(doneRef.current); s.add(k)
    doneRef.current = s
    setDone(s)
    if (persist) void saveKidsStep(uid, unit, step)
    return true
  }, [persist, uid])

  // Önizleme "Hepsi bitti · öğretmen bakıyor": açılışta ilk ünitenin sürpriz kutusu
  const [surprise, setSurprise] = useState<{ topic: string; gift: number } | null>(() => {
    if (persist || scenario !== 'waiting') return null
    const t0 = topics.find(t => !t.locked)
    return t0 ? { topic: t0.id, gift: giftIndex(t0, m) } : null
  })

  const vis = useMemo(() => visibleTopics(topics, done), [topics, done])
  const counts = useMemo(() => countRewards(topics, done, m), [topics, done, m])
  const current = vis.find(v => v.inf.status !== 'complete') ?? vis[vis.length - 1] ?? null
  // Haritadaki üniteler: çocukta yalnızca görünenler; öğretmen önizlemesinde
  // sonraki üniteler de kilitli olarak (çocuk hiç görmez)
  const openTopics = useMemo(() => topics.filter(t => !t.locked), [topics])
  const nodes: MapNode[] = useMemo(() => (persist
    ? vis.map(v => ({ ...v, future: false }))
    : openTopics.map((t, i) => ({ t, inf: unitInfo(t, done), future: i >= vis.length }))), [persist, vis, openTopics, done])

  const topic = nav.topic ? topics.find(t => t.id === nav.topic) ?? null : null
  const tInf = topic ? unitInfo(topic, done) : null
  // Konu tablodan kalktıysa ya da kilitlendiyse ana ekrana dön
  useEffect(() => { if (nav.topic && (!topic || topic.locked)) setNav(HOME) }, [nav.topic, topic])

  // Kutlanmamış, öğretmenin "tamam" dediği konu (kart açık değilken gösterilir)
  const finaleTopic = !nav.card && !surprise && !nav.nest ? vis.find(v => v.inf.status === 'complete' && !v.inf.celebrated)?.t ?? null : null
  const grewTo = finaleTopic && stageOf(counts.trophies) > stageOf(counts.trophies - 1) ? m.stages[stageOf(counts.trophies)] : null

  const showSurprise = !!surprise && !nav.card
  const actsKey = nav.card ? '' : nav.topic ? (m.base === 'orca' ? 'toy,peek,sound,scratch' : 'toy,peek,scratch,sound') : 'hop,sound'
  const life = useMascotLife(actsKey, showSurprise || !!finaleTopic || !!nav.card)

  useLayoutEffect(() => {
    const d = depthOf(nav)
    if (d < prevDepth.current) {
      const y = d === 0 ? homeScroll.current : (scrolls.current[d] ?? 0)
      window.scrollTo(0, y)
      requestAnimationFrame(() => window.scrollTo(0, y))
    } else if (d > prevDepth.current) {
      window.scrollTo(0, 0)
    }
    prevDepth.current = d
  }, [nav, homeScroll])

  function open(next: Nav) {
    const d = depthOf(navRef.current)
    if (d === 0) homeScroll.current = window.scrollY
    else scrolls.current[d] = window.scrollY
    try { window.history.pushState({ ncKids: depthOf(next) }, ''); pushed.current++ } catch { /* yoksa yalnızca ekran değişir */ }
    setNav(next)
  }
  const up = (n: Nav): Nav => (n.card ? { topic: n.topic, card: null, nest: false } : HOME)
  // Haritaya dön: bütün ara ekranları atlar
  const goHome = useCallback(() => {
    const n = pushed.current
    pushed.current = 0
    setNav(HOME)
    if (n > 0) { try { window.history.go(-n) } catch { /* yoksa yalnızca ekran değişir */ } }
  }, [])
  function back() {
    if (pushed.current > 0) { try { window.history.back(); return } catch { /* aşağıda */ } }
    setNav(up(navRef.current))
  }
  useEffect(() => {
    const onPop = () => {
      const n = navRef.current
      if (depthOf(n) === 0) return
      pushed.current = Math.max(0, pushed.current - 1)
      setNav(up(n))
    }
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [])

  // Öğrenci etkinliği: konu sayfası, kartlar ve yuva
  useActivityPlace(topic
    ? (nav.card ? { card: ACT_CARD[nav.card], level: 'Çocuk', unit: topic.id, depth: 3 } : { card: 'unit', level: 'Çocuk', unit: topic.id, depth: 2 })
    : nav.nest ? { card: 'nest', level: 'Çocuk', depth: 2 } : null)

  // Bir kart bitince: kaydet; ünitenin bütün durakları ilk kez bitmişse
  // TEK hediye (kids_progress "hediye" satırı) → geri dönünce sürpriz kutusu
  function cardDone(t: KidsTopic, k: KCard) {
    markDone(t.id, k)
    const inf = unitInfo(t, doneRef.current)
    if (inf.stops.length > 0 && !inf.next && markDone(t.id, 'hediye')) setSurprise({ topic: t.id, gift: giftIndex(t, m) })
  }

  const pokeRoot = (el: ReactNode) => <div onPointerDown={life.poke}>{el}</div>

  if (topic && nav.card) {
    const k = nav.card
    const onDone = () => cardDone(topic, k)
    const screen = k === 'grammar' ? <KidsGrammar topic={topic} deps={deps} onBack={back} onDone={onDone} />
      : k === 'listen' ? <KidsListen topic={topic} onBack={back} onDone={onDone} />
      : k === 'dictation' ? <KidsDictation topic={topic} deps={deps} onBack={back} onDone={onDone} />
      : k === 'drill' ? <KidsDrill topic={topic} deps={deps} onBack={back} onDone={onDone} />
      : k === 'translate' ? <KidsDrill key="translate" topic={topic} deps={deps} onBack={back} onDone={onDone} card="translate" />
      : <KidsShadowing topic={topic} onBack={back} onDone={onDone} />
    return <HomeCtx.Provider value={goHome}>{screen}</HomeCtx.Provider>
  }

  const overlays = (
    <>
      {showSurprise && surprise && <SurpriseScreen key={surprise.topic} theme={theme} m={m} gift={surprise.gift} onDone={() => { setSurprise(null); life.tap() }} />}
      {finaleTopic && (
        <FinaleScreen key={finaleTopic.id} theme={theme} m={m} topic={finaleTopic} grewTo={grewTo}
          onNest={() => { markDone(finaleTopic.id, 'kutlama'); open({ topic: null, card: null, nest: true }) }}
          onClose={() => { markDone(finaleTopic.id, 'kutlama'); life.tap() }} />
      )}
    </>
  )

  if (nav.nest) {
    return pokeRoot(<NestPage theme={theme} m={m} life={life} counts={counts} happy={happinessOf(counts.total)} onBack={back} />)
  }
  if (topic && tInf) {
    return pokeRoot(
      <>
        <UnitPage topic={topic} num={Math.max(1, openTopics.findIndex(t => t.id === topic.id) + 1)} inf={tInf} m={m} childName={childName}
          onStart={k => { life.poke(); open({ topic: topic.id, card: k, nest: false }) }}
          onBack={back} />
        {overlays}
      </>
    )
  }
  return pokeRoot(
    <>
      <KidsHome childName={childName} m={m} life={life} nodes={nodes} current={current} counts={counts} preview={!persist}
        showMemory={showMemory} dueCount={unut.dueCount} homeScroll={homeScroll}
        onBrain={onBrain} onMemory={onMemory} onExit={onExit}
        onTopic={id => open({ topic: id, card: null, nest: false })}
        onNest={() => open({ topic: null, card: null, nest: true })} />
      {overlays}
    </>
  )
}
