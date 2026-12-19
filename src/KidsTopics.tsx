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
import { createContext, useContext, Fragment } from 'react'
import { SceneProvider, SceneBg, SceneTile, useScene, OceanRain, MoonCorner, WeatherLayer, FOREST_W, FOREST_H, OCEAN_W, OCEAN_H } from './KidsSky'
import { UnitScene } from './UnitScene'
import { CardScene, LunaLog, useCardView } from './CardScene'
import { NestRoom, NEST_ROOM_SLOTS, NEST_ROOM_SEAT, ROOM_VIEW, roomX, roomW, roomY } from './NestRoom'
import { TreeHouseOutside } from './TreeHouseOutside'
import { OceanScene } from './OceanScene'
import { ForestMap, forestLayout } from './ForestMap'
import { useActivityPlace, activityStat, activityMiss, activitySpeech, bump } from './activityStore'
import { speechSupported, useShadowSpeech, ShadowWords, shadowCountText, useDrillSpeech, HighlightedSentence } from './speechInput'
import { checkDictation, buildNameSet, namesInSentence, dictNoteText } from './dictationCheck'
import { readKidsLocal, loadKidsProgress, saveKidsStep, stepKey } from './kidsStore'
import { SceneBalloons } from './app/SceneBalloons'
import { BALLOON_CSS } from './app/balloonCss'
import { sceneMode, useTwoPassScene, buildSlides, useSlideScene } from './app/scenePlay'
import type { KBalloonRow } from './app/sheetParsers'
import { LunaRig, RigPreviewBar, lunaMeow, useBoxWidth, LUNA_RATIO } from './Luna'
import type { LunaPose } from './Luna'
import { OrkaRig, orkaSqueak, ORKA_RATIO } from './Orka'
import type { OrkaPose } from './Orka'

// ── Veri biçimleri ───────────────────────────────────────────────────────────
export type KState = 'ok' | 'locked' | 'empty' | 'loading'
export interface KSeg { start: number; end: number; text: string; tr?: string; kw?: string; pic?: string }   // tr: Sahne'de Türkçesi (Units: audio_video_srt_tr_url) · kw: anahtar kelime (sahne_kelimeler) · pic: cümlenin resmi (sahne_gorseller) – isteğe bağlı
// Maskot sayfası (Sheets "maskot"): kupa eşiğine göre maskotun hâli – 3A, 1 Aralık
export interface KMascotRow { cocuk: string; sira: number; evre: string; hal: string; kiyafet: string; kupa: number; boyut: number; gorsel: string; ad: string; hava?: string }   // hava: çocuğun satırlarından ilk dolu olan geçerli (P47); mevsim tarihe göre
// Hediyeler sayfası (Sheets "hediyeler"): sürpriz kutusundan çıkan eşyalar, ünite sırasıyla
export interface KGiftRow { cocuk: string; sira: number; ad: string; en: string; gorsel: string }
export interface KGrammarSlot { slot: number; label: string; blocks: { type: string; content: string }[] }
export interface KDrillItem { topicId: string; topicLabel: string; instruction: string; model?: string; cue: string; expected: string; speech?: boolean; tip?: string; stage?: string }   // stage: Drill aşaması (dönüştürmede "Örnek:" yerine "Bu cümleyi değiştir:" – 14 Aralık)   // tip: Çeviri'deki ipucu kutusu (Drill satırının target_structure'ı)   // speech: Drill tablosundaki "konusma" sütununa göre mikrofon açık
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
  dictation: { state: KState; url: string; segments: KSeg[]; namesShow?: string[]; namesAsk?: string[]; gaps?: string[]; fullN?: number }   // gaps/fullN: Units'teki dictation_bosluk / dictation_tam   // names*: Units'teki dictation_goster / dictation_sor
  shadowing: { state: KState; url: string; segments: KSeg[]; clips: string[]; speech?: boolean }   // speech: Units'teki shadowing_konusma (boş = açık)
  drill: { state: KState; items: KDrillItem[]; choices?: KChoice[] }   // choices: Drill tablosundaki secmeli_items (hızlı tur)
  translate: { state: KState; items: KDrillItem[]; distract?: string[] }   // distract: ceviri_sasirtma   // Drill tablosundaki cue_response maddeleri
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
const IMG = (n: string) => (/^(https?:|\/)/.test(n) ? n : n.includes('.') ? `/kids/${n}` : `/kids/${n}.webp`)
const OCEAN_IMG = '/kids/map-ocean.webp'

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
interface Reward { img: string; name: string; en?: string }   // en: İngilizce adı (dokununca söylenir; ezber yok)
interface Mascot {
  base: string; happy: string; play: string; heartImg: string; toy: string; sound: string; label: string
  my: string; to: string; of: string; give: string   // Kedin / Kedine / Kedinin / Kediye ver
  stages: [string, string, string]
  rewards: Reward[]   // ünite başına tek hediye; ünite sırasıyla dönerek
  guests: Reward[]
  // Maskot sayfasından gelen o anki hâl (KidsArea doldurur)
  stageName?: string; mapScale?: number; nestScale?: number
  name?: string   // maskotun adı (Ömür'ün kedisi: Luna – 1 Aralık)
  rig?: 'luna' | 'orka'   // parçalı, canlı maskot (P44 Luna, P45 orka): maskot tablosunun "gorsel" sütununda "luna" / "orka"
}
const MASCOTS: Record<ChildArea, Mascot> = {
  child_omur: {
    // Figma Make'teki çizgi kedi (yer tutucu; kendi maskot görsellerimiz gelince değişecek)
    base: 'cat-line.svg', happy: 'cat-line.svg', play: 'cat-line.svg', heartImg: 'heart-pink', toy: 'yarn', sound: 'Miyav!', label: 'Kedi', name: 'Luna',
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
  { start: 0, end: 2.5, text: 'Ömür: I have a cat.', tr: 'Benim bir kedim var.', kw: 'cat', pic: 'cat' },
  { start: 2.5, end: 5, text: "Öztuğ: I don't have a cat.", tr: 'Benim kedim yok.', kw: "don't have" },
  { start: 5, end: 7.5, text: 'Ömür: Do you have a dog?', tr: 'Senin köpeğin var mı?', kw: 'dog', pic: 'dog' },
  { start: 7.5, end: 10, text: "Öztuğ: No, I don't. I have a bee!", tr: 'Hayır, yok. Benim bir arım var!', kw: 'bee' },
  { start: 10, end: 12.5, text: 'Ömür: Does it have a home?', tr: 'Onun bir evi var mı?', kw: 'home', pic: 'house' },
  { start: 12.5, end: 15, text: 'Öztuğ: Yes, it does.', tr: 'Evet, var.' },
]
const SAMPLE_DICT: KSeg[] = [
  { start: 0, end: 2, text: 'I have a cat.' },
  { start: 2, end: 4, text: 'She has a bike.' },
  { start: 4, end: 6, text: 'They have a ball.' },
  { start: 6, end: 8, text: "I don't have a dog." },
  { start: 8, end: 10, text: 'Does he have a cat?' },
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
      { type: 'HEADER', content: '**~~have / has~~** — sahip olmak' },
      { type: 'BLOCK', content: '**have mi, has mi?**\n👉 **I · you · we · they** → **have**\n👉 **he · she · it** → **has**\n---\n[[~~I have~~ a cat.]] → Benim bir kedim var.\n[[~~She has~~ a bike.]] → Onun bir bisikleti var.\n---\n**İpucu:** he, she, it gelirse → **has**.' },
      { type: 'SORU', content: 'She ___ a bike.:has/have' },
      { type: 'NOTE', content: '**Aferin!**\nArtık [[I have a cat.]] diyebiliyorsun.' },
    ] }] }),
    listen: pick('listen', t.listen, !!t.listen.url || t.listen.segments.length > 0, { state: 'ok', url: '', segments: SAMPLE_SEGS }),
    shadowing: pick('shadowing', t.shadowing, t.shadowing.segments.length > 0, { state: 'ok', url: '', segments: SAMPLE_LINES, clips: [] }),
    dictation: pick('dictation', t.dictation, t.dictation.segments.length > 0, { state: 'ok', url: '', segments: SAMPLE_DICT, gaps: ['have', 'has', "don't", 'does'], fullN: 2 }),
    drill: pick('drill', t.drill, t.drill.items.length > 0 || (t.drill.choices?.length ?? 0) > 0, { state: 'ok', choices: parseKidsChoices('((dog)) I have a ___.:dog/cat/fish|It ___ a long tail.:has/have'), items: [
      di('Örnekteki gibi yaz', 'a dog', 'I have a dog.', 'I have a cat.'),
      di('Örnekteki gibi yaz', 'She', 'She has a cat.', 'I have a cat.'),
    ] }),
    translate: pick('translate', t.translate, t.translate.items.length > 0, { state: 'ok', items: [
      { ...di('Bunu İngilizce yaz', 'Benim bir kedim var.', 'I have a cat.'), tip: 'I have / she has · Do / Does … have?' },
      { ...di('Bunu İngilizce yaz', 'Senin köpeğin var mı?', 'Do you have a dog?'), tip: 'I have / she has · Do / Does … have?' },
      { ...di('Bunu İngilizce yaz', 'Onun (kız) bisikleti yok.', "She doesn't have a bike.//She does not have a bike."), tip: 'I have / she has · Do / Does … have?' },
      { ...di('Bunu İngilizce yaz', 'Onun (erkek) bir kedisi var mı?', 'Does he have a cat?'), tip: 'I have / she has · Do / Does … have?' },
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

// ── Maskot hâlleri ve hediyeler: Sheets'ten (3A, 1 Aralık) ───────────────────
// Tablo okunamazsa (ya da adresi henüz yoksa) aşağıdaki hazır listeler kullanılır –
// Hatice'ye verilen Excel'le BİREBİR aynı. Basamaklar ünite başına değil, kupa
// eşiğine göre (Hatice: "çok sık hayvan değişmesin"). Görsel boşsa şimdiki maskot.
export const DEFAULT_MASCOT_ROWS: KMascotRow[] = [
  { cocuk: 'omur', sira: 1, evre: 'yavru', hal: '1', kiyafet: '', kupa: 0, boyut: 72, gorsel: 'luna', ad: 'Minik yavru' },
  { cocuk: 'omur', sira: 2, evre: 'yavru', hal: '1', kiyafet: 'atkı', kupa: 2, boyut: 72, gorsel: 'luna', ad: 'Atkılı minik yavru' },
  { cocuk: 'omur', sira: 3, evre: 'yavru', hal: '2', kiyafet: '', kupa: 4, boyut: 82, gorsel: 'luna', ad: 'Yavru' },
  { cocuk: 'omur', sira: 4, evre: 'yavru', hal: '2', kiyafet: 'atkı', kupa: 6, boyut: 82, gorsel: 'luna', ad: 'Atkılı yavru' },
  { cocuk: 'omur', sira: 5, evre: 'yavru', hal: '3', kiyafet: '', kupa: 8, boyut: 92, gorsel: 'luna', ad: 'Büyük yavru' },
  { cocuk: 'omur', sira: 6, evre: 'yavru', hal: '3', kiyafet: 'atkı', kupa: 10, boyut: 92, gorsel: 'luna', ad: 'Atkılı büyük yavru' },
  { cocuk: 'oztug', sira: 1, evre: 'yavru', hal: '1', kiyafet: '', kupa: 0, boyut: 72, gorsel: 'orka', ad: 'Yeni doğmuş orka' },
  { cocuk: 'oztug', sira: 2, evre: 'yavru', hal: '2', kiyafet: '', kupa: 2, boyut: 86, gorsel: 'orka', ad: 'Yavru orka' },
  { cocuk: 'oztug', sira: 3, evre: 'genç', hal: '1', kiyafet: '', kupa: 4, boyut: 100, gorsel: 'orka', ad: 'Genç orka' },
]
export const DEFAULT_GIFT_ROWS: KGiftRow[] = [
  { cocuk: 'omur', sira: 1, ad: 'Yün yumağı', en: 'a ball of yarn', gorsel: 'yarn' },
  { cocuk: 'omur', sira: 2, ad: 'Oyuncak fare', en: 'a toy mouse', gorsel: '' },
  { cocuk: 'omur', sira: 3, ad: 'Minder', en: 'a cushion', gorsel: '' },
  { cocuk: 'omur', sira: 4, ad: 'Mama kabı', en: 'a food bowl', gorsel: '' },
  { cocuk: 'omur', sira: 5, ad: 'Tırmalama direği', en: 'a scratching post', gorsel: '' },
  { cocuk: 'omur', sira: 6, ad: 'Zilli tasma', en: 'a collar with a bell', gorsel: 'bell' },
  { cocuk: 'omur', sira: 7, ad: 'Kedi yatağı', en: 'a cat bed', gorsel: '' },
  { cocuk: 'omur', sira: 8, ad: 'Oyuncak balık', en: 'a toy fish', gorsel: 'fish' },
  { cocuk: 'oztug', sira: 1, ad: 'Balık', en: 'a fish', gorsel: 'fish' },
  { cocuk: 'oztug', sira: 2, ad: 'Kalamar', en: 'a squid', gorsel: 'squid' },
  { cocuk: 'oztug', sira: 3, ad: 'Deniz kabuğu', en: 'a seashell', gorsel: 'shell' },
  { cocuk: 'oztug', sira: 4, ad: 'Mercan', en: 'coral', gorsel: 'coral' },
  { cocuk: 'oztug', sira: 5, ad: 'Baloncuklar', en: 'bubbles', gorsel: 'bubbles' },
]
const whoOf = (area: ChildArea) => (area === 'child_omur' ? 'omur' : 'oztug')
const rowsFor = <T extends { cocuk: string; sira: number }>(rows: T[] | undefined, def: T[], area: ChildArea): T[] => {
  const w = whoOf(area)
  const pick = (a: T[]) => a.filter(r => normTr(r.cocuk).includes(w)).sort((x, y) => x.sira - y.sira)
  const fromSheet = rows ? pick(rows) : []
  return fromSheet.length ? fromSheet : pick(def)
}
// O anki hâl: kupa eşiği kupaya ulaşmış son satır (eşiğe göre sıralı)
function mascotRowAt(rows: KMascotRow[], trophies: number): { row: KMascotRow | null; idx: number } {
  const sorted = rows.slice().sort((a, b) => a.kupa - b.kupa || a.sira - b.sira)
  let idx = -1
  sorted.forEach((r, i) => { if (r.kupa <= trophies) idx = i })
  return { row: idx >= 0 ? sorted[idx] : sorted[0] ?? null, idx: Math.max(0, idx) }
}
// Tablodaki maskot hâliyle maskot (görsel boşsa şimdiki görsel kalır)
function withStage(m: Mascot, rows: KMascotRow[], trophies: number): Mascot {
  const { row } = mascotRowAt(rows, trophies)
  if (!row) return m
  const pct = row.boyut > 0 ? Math.min(140, Math.max(40, row.boyut)) / 100 : 1
  const img = row.gorsel.trim()
  // "luna": parçalı Luna seti (boy yine bu satırdan); atkılı satırlar atkı
  // çizimi gelene kadar atkısız görünür. Öteki ekranlar eski görselle kalır.
  const key = normTr(img)
  if (key === 'luna' || key === 'orka') return { ...m, rig: key, stageName: row.ad || undefined, nestScale: pct, mapScale: Math.max(0.9, pct * 1.25) }
  return { ...m, rig: undefined, base: img || m.base, happy: img || m.happy, play: img || m.play, stageName: row.ad || undefined, nestScale: pct, mapScale: Math.max(0.9, pct * 1.25) }
}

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
// Çıkış: nerede olursa olsun ilk giriş paneline (haritadaki "Çıkış" ile aynı)
const ExitCtx = createContext<(() => void) | null>(null)
const EXIT_ICON = <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11" /></svg>
function ExitButton() {
  const exit = useContext(ExitCtx)
  if (!exit) return null
  return (
    <button type="button" className="kd-tap" onClick={exit} aria-label="Çıkış" title="Çıkış"
      style={{ width: 46, height: 46, flexShrink: 0, borderRadius: 14, background: '#FFFDF4', border: '2px solid #D5E2CC', color: '#245E4A', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center' }}>
      {EXIT_ICON}
    </button>
  )
}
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

// Luna'yı maskotun "yaşam" saatine bağlar (P44): dokununca sevinir ve miyavlar;
// kendi kendine ara sıra hafif zıplar / ağzını açar ("Miyav!" balonu).
// Yuvada (rest): bir süre dokunulmazsa önce UZANIR, 8 sn sonra UYUR;
// dokununca uyanıp miyavlar. Haritada hep oturur.
function LunaLive({ m, life, size, pose, flip, jump = 0, meow = 0, rest = false, onTap, big }: {
  m: Mascot; life: Life; size: number; pose?: LunaPose; flip?: boolean; jump?: number; meow?: number; rest?: boolean; onTap?: () => void; big?: boolean
}) {
  const [hop, setHop] = useState(0)
  const [mw, setMw] = useState(0)
  const seen = useRef(life.tick)
  useEffect(() => {
    if (life.tick === seen.current) return
    seen.current = life.tick
    if (life.heart) { setHop(h => h + 1); setMw(n => n + 1) }
    else if (life.act === 'hop') setHop(h => h + 1)
    else if (life.act === 'sound') setMw(n => n + 1)
  }, [life.tick, life.heart, life.act])
  const [lie, setLie] = useState<'' | 'uzan' | 'uyu'>('')
  useEffect(() => {
    if (!rest || !life.sleep) { setLie(''); return undefined }
    setLie('uzan')
    const t = window.setTimeout(() => setLie('uyu'), 8000)
    return () => window.clearTimeout(t)
  }, [rest, life.sleep])
  const p: LunaPose = pose ?? (lie || 'otur')
  return (
    <LunaRig size={size} pose={p} flip={flip} hop={hop} meow={mw + meow} jump={jump} label={`${m.name ?? m.label}. Dokun, sevinsin.`}
      onTap={() => { life.tap(); lunaMeow(); onTap?.() }}>
      {life.heart && <img className="kd-heartup" src={IMG(m.heartImg)} alt="" style={{ position: 'absolute', left: '42%', top: '-10%', width: '28%', pointerEvents: 'none' }} />}
      {life.sound && p === 'otur' && (
        <span className="kd-bubble kd-f" style={{ position: 'absolute', left: '78%', top: big ? '-4%' : '-16%', padding: '6px 12px', borderRadius: '16px 16px 16px 4px', background: '#FFFFFF', color: '#2A1838', fontSize: big ? 22 : 17, whiteSpace: 'nowrap', boxShadow: '0 8px 16px -8px rgba(60,30,90,.5)', zIndex: 2, pointerEvents: 'none' }}>{m.sound}</span>
      )}
    </LunaRig>
  )
}
// Kutlamada Luna sevinçle zıplar (2,3 sn'de bir)
function LunaCheer({ m, size }: { m: Mascot; size: number }) {
  const [j, setJ] = useState(0)
  const [mw, setMw] = useState(0)
  useEffect(() => {
    let n = 0
    const t0 = window.setTimeout(() => setJ(++n), 500)
    const iv = window.setInterval(() => setJ(++n), 2300)
    return () => { window.clearTimeout(t0); window.clearInterval(iv) }
  }, [])
  return <LunaRig size={size} pose="otur" jump={j} meow={mw} label={`${m.name ?? m.label} seviniyor`} onTap={() => { lunaMeow(); setMw(x => x + 1) }} />
}

// Orkayı maskotun "yaşam" saatine bağlar (P45): dokununca geniş güler, zıplar,
// "ıık" sesi + kalp; kendi kendine ara sıra sevinir ya da balon çıkarır.
// Yuvada (rest): bir süre dokunulmazsa yan dönüp UYUR; dokununca uyanıp sevinir.
// Haritada hep önden süzülür (yeni üniteye giderken yandan yüzer).
function OrkaLive({ m, life, size, pose, flip, jump = 0, hop = 0, rest = false, onTap, big }: {
  m: Mascot; life: Life; size: number; pose?: OrkaPose; flip?: boolean; jump?: number; hop?: number; rest?: boolean; onTap?: () => void; big?: boolean
}) {
  const [hp, setHp] = useState(0)
  const seen = useRef(life.tick)
  useEffect(() => {
    if (life.tick === seen.current) return
    seen.current = life.tick
    if (life.heart || life.act === 'hop') setHp(h => h + 1)
  }, [life.tick, life.heart, life.act])
  const p: OrkaPose = pose ?? (rest && life.sleep ? 'uyu' : 'on')
  return (
    <OrkaRig size={size} pose={p} flip={flip} hop={hp + hop} jump={jump} label={`${m.name ?? m.label}. Dokun, sevinsin.`}
      onTap={() => { life.tap(); orkaSqueak(); onTap?.() }}>
      {life.heart && <img className="kd-heartup" src={IMG(m.heartImg)} alt="" style={{ position: 'absolute', left: '36%', top: '-12%', width: '32%', pointerEvents: 'none' }} />}
      {life.sound && p === 'on' && (
        <span className="kd-bubble kd-f" style={{ position: 'absolute', left: '74%', top: big ? '-2%' : '-12%', padding: '6px 12px', borderRadius: '16px 16px 16px 4px', background: '#FFFFFF', color: '#123A52', fontSize: big ? 22 : 17, whiteSpace: 'nowrap', boxShadow: '0 8px 16px -8px rgba(20,60,90,.5)', zIndex: 2, pointerEvents: 'none' }}>{m.sound}</span>
      )}
    </OrkaRig>
  )
}
// Kutlamada orka sevinçle sıçrar (2,4 sn'de bir; su damlaları + halka)
function OrkaCheer({ m, size }: { m: Mascot; size: number }) {
  const [j, setJ] = useState(0)
  const [h, setH] = useState(0)
  useEffect(() => {
    let n = 0
    const t0 = window.setTimeout(() => setJ(++n), 500)
    const iv = window.setInterval(() => setJ(++n), 2400)
    return () => { window.clearTimeout(t0); window.clearInterval(iv) }
  }, [])
  return <OrkaRig size={size} pose="on" jump={j} hop={h} label={`${m.name ?? m.label} seviniyor`} onTap={() => { orkaSqueak(); setH(x => x + 1) }} />
}

// Ünite sayfası ve durak ekranlarındaki maskot resmi (P45): canlı maskot varsa
// Luna oturur / orka süzülür (kendi kendine nefes, göz kırpma), dokununca sevinir;
// yoksa eski resim. Kutusunu doldurur (kare kutu varsayılır).
function PetFigure({ m, fill = 1 }: { m: Mascot; fill?: number }) {
  const [hp, setHp] = useState(0)
  const [w, ref] = useBoxWidth<HTMLDivElement>()
  if (!m.rig) return <img src={IMG(m.base)} alt="" />
  const box: CSSProperties = { width: '100%', height: '100%', display: 'grid', placeItems: 'center' }
  return (
    <div ref={ref} style={box}>
      {w > 0 && (m.rig === 'luna'
        ? <LunaRig size={Math.round(w * 0.95 * fill)} pose="otur" hop={hp} meow={hp} label={`${m.name ?? m.label}. Dokun, sevinsin.`} onTap={() => { lunaMeow(); setHp(x => x + 1) }} />
        : <OrkaRig size={Math.round(w * fill)} pose="on" hop={hp} label={`${m.name ?? m.label}. Dokun, sevinsin.`} onTap={() => { orkaSqueak(); setHp(x => x + 1) }} />)}
    </div>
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
    if (m.rig) return null   // canlı maskotun köşeden bakan resmi yok (P45)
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
// çalışma şekli bizim. Zemin resmi map-forest.webp idi (19 Aralık'ta silindi; bu resimli yerleşim artık yalnız okyanusta; 1274×2576,
// dikey, yolda 8 kum ovali). Her resim = bir bölüm = 8 ünite; 8'i geçince
// altına aynı resim aynalanarak eklenir (YER TUTUCU – sonraki bölümün kendi
// resmi gelecek). Üniteler RESMİN KOORDİNATINA bağlı (ekran yüzdesine değil).
// P47 (3 Aralık): YATAY ekranda resim ekran genişliğinde çizilir (kırpma yok);
// dik ekranda (telefon) eski kural: en az 1000px, ortadan kırpılır.
// Zemin resmi, gece, mevsim, hava, ay ve hareketler KidsSky.tsx'te.
// ═══════════════════════════════════════════════════════════════════════════
// Ovallerin resimdeki yeri ve boyu (P47, 3 Aralık): yeni orman resminden
// (1035×2576) piksel olarak ölçüldü – [merkez x, merkez y, genişlik, yükseklik].
// Bütün mevsim resimleri aynı düzende (ovaller aynı yerde).
const OVALS: [number, number, number, number][] = [
  [500, 525, 116, 59], [598, 615, 105, 60], [461, 708, 116, 65], [597, 825, 160, 79],
  [516, 1020, 161, 100], [512, 1384, 163, 75], [562, 1746, 213, 87], [512, 2379, 293, 200],
]
const PER_SECTION = OVALS.length
// Harita ekranın en üstünden başlar (üst şerit yok – Hatice 1 Aralık 13:27)
const MAP_TOP = 0
const SECTIONS = ['Orman Girişi', 'Yaşlı Ağaçlar', 'Çiçekli Çayır', 'Gölet', 'Kıyı', 'Okyanus']   // yer tutucu adlar
const sectionName = (k: number, area: ChildArea = 'child_omur') => {
  const L = isOcean(area) ? OCEAN_SECTIONS : SECTIONS
  return L[((k % L.length) + L.length) % L.length]
}
// ── Öztuğ: SUALTI (3A, 1 Aralık) ────────────────────────────────────────────
// Yapı ormanla BİREBİR aynı; yalnızca zemin resmi, ünite yerleri ve renkler
// değişir (renkler Figma Make'teki sualtı paletinden). Şimdiki resimde yolda 4
// taş halka var: ünite yerleri = 4 halka + aradaki kum yolda 4 nokta (YER TUTUCU).
// Hatice 8 halkalı resmi verince halkalar ölçülüp buraya yazılacak.
// Okyanus (1274×2576): resimdeki 4 taş halka ölçüldü, aradaki 4 yer kum yolunda
// GEÇİCİ (8 halkalı resim gelince ölçülecek). Sıra yukarıdan aşağı.
const OCEAN_OVALS: [number, number, number, number][] = [
  [643, 721, 160, 56], [710, 902, 225, 62], [662, 1159, 200, 75], [792, 1482, 326, 146],
  [506, 1734, 360, 210], [573, 1971, 260, 100], [650, 2180, 420, 240], [624, 2447, 300, 110],
]
const OCEAN_SECTIONS = ['Sığ Resif', 'Mercan Bahçesi', 'Yosun Ormanı', 'Batık Gemi', 'Derin Mavi']   // yer tutucu adlar (onaylanmadı)
const AreaCtx = createContext<ChildArea>('child_omur')
// 19 Aralık: Öztuğ da şimdilik ormanda (Hatice: "okyanus gelene kadar"); Orka
// Luna'nın yerini alır. Okyanus kodu duruyor: true yapılınca Öztuğ yeniden okyanusta.
const OKYANUS_ACIK = false
const isOcean = (a: ChildArea) => OKYANUS_ACIK && a === 'child_oztug'
const useOcean = () => isOcean(useContext(AreaCtx))
// Orman renkleri → sualtı renkleri (FOREST_CSS ve KS_CSS için). Doğru/yanlış
// renkleri (yeşil/turuncu) ve altın sarısı değişmez.
const OCEAN_SWAP: [string, string][] = [
  ['#2b5438', '#0b3044'], ['#245e4a', '#07566d'], ['#1d4b3b', '#0b4a5e'], ['#183a3a', '#123c50'], ['#3f9a63', '#238f78'],
  ['rgba(30,81,59,.93)', 'rgba(7,86,109,.93)'], ['rgba(60,80,70,.86)', 'rgba(40,70,90,.86)'], ['#e97855', '#f06f68'],
  ['#c7dcc8', '#b7deda'], ['#dce7d8', '#d8efec'], ['#f4f8f2', '#f2fbfa'], ['#c9dcc0', '#b7deda'], ['#4d6b58', '#3d6577'], ['#4f6352', '#3f6070'],
  ['#d5e2cc', '#c9e3e1'], ['#cfe0d1', '#bfdcdc'], ['#f3f9f1', '#eef8f8'], ['#f1f8ef', '#eef8f8'], ['#e6eee2', '#dcecec'], ['#dce7d9', '#d4e8e8'],
  ['#eef4ec', '#e8f4f4'], ['#f6faf4', '#f2f9f9'], ['#8fc1a3', '#7fc3c8'], ['#9cc4a8', '#8cc6cc'], ['#b9cdbd', '#a9cfd2'], ['#e9f4e6', '#e3f3f3'],
  ['#a9cfae', '#9dd0d3'], ['#e9f3e6', '#e3f2f2'], ['#3f5a48', '#2f5566'], ['#eef6ea', '#e8f5f5'], ['#cfe3c7', '#bfe0e0'], ['#e3efe1', '#ddf0f0'],
  ['#b9d3bd', '#a9d3d6'], ['#c8dbcb', '#b6d9da'], ['#62756d', '#557080'], ['#5e7067', '#55707e'], ['#64766d', '#5a7380'], ['#69796f', '#5e7682'],
  ['#55695e', '#4d6876'], ['#647a6e', '#5a7684'], ['#6b7c72', '#5f7682'], ['#60736a', '#56707e'], ['#839189', '#7d8f99'], ['#45604f', '#3d5e6e'],
  ['#687a70', '#5e7684'], ['#8a9a90', '#7f949e'], ['#88948c', '#87969e'], ['#dcefd8', '#d6eff0'], ['#d8e7d5', '#cfe8ea'], ['#7f8d7d', '#7d8e98'],
  ['rgba(225,232,214,.94)', 'rgba(214,232,234,.94)'], ['#cfe8c5,#a9cf9c 58%,#83af72', '#cdeef0,#9ad3da 58%,#5fb3c2'],
  ['#568d54', '#2f8f8a'], ['#6ca05f', '#3fa59c'], ['#4d814c', '#287f7c'], ['#8eb179', '#7cc3c9'], ['#d9edce,#b8d7ad', '#d6f1f1,#a8dde0'], ['#6f9c57', '#3c9c98'],
  ['rgba(78,126,78,.38)', 'rgba(40,120,140,.38)'], ['rgba(248,250,235,.96)', 'rgba(244,251,250,.96)'],
  ...['rgba(26,55,37,', 'rgba(47,99,72,', 'rgba(20,50,35,', 'rgba(18,56,40,', 'rgba(15,48,35,', 'rgba(10,35,22,', 'rgba(15,45,28,', 'rgba(20,50,30,',
    'rgba(21,54,39,', 'rgba(35,88,63,', 'rgba(20,60,40,', 'rgba(30,70,50,', 'rgba(62,89,52,', 'rgba(45,66,38,', 'rgba(48,82,51,', 'rgba(49,79,53,',
    'rgba(38,83,57,', 'rgba(78,112,83,', 'rgba(59,112,76,', 'rgba(30,60,40,'].map(a => [a, 'rgba(8,48,70,'] as [string, string]),
]
// 19 Aralık: arayüz rengi çocuğa göre (Hatice'nin eski pembe temasındaki gibi
// tatlı tonlar; orman sahnesi aynen). Lacivert + bal takımının yerine Ömür'de
// pembe → mercan, Öztuğ'da turkuaz → mavi. Bal sarısı arayüzden çıktı. Doğru/bitti
// yeşili ve kartların kendi renkleri (Grammar moru vb.) değişmez.
interface ChildInk { line: string; g1: string; g2: string; edge: string; deep: string; soft: string; g1rgb: string; deepRgb: string; glass: [string, string]; trail: string; lbl: string }
const CHILD_INK: Record<ChildArea, ChildInk> = {
  child_omur: { line: '#ffcde1', g1: '#ff8ab8', g2: '#ff6f91', edge: '#d4507a', deep: '#c2376f', soft: '#ffe6f0', g1rgb: '255,138,184', deepRgb: '194,55,111',
    glass: ['rgba(255,238,246,.84)', 'rgba(255,212,231,.64)'], trail: 'rgba(255,214,231,.92)', lbl: '#ffe3ef' },
  child_oztug: { line: '#c3e8f4', g1: '#3cc6d6', g2: '#3a8fe0', edge: '#2369b0', deep: '#1f6aa8', soft: '#e2f4fb', g1rgb: '60,198,214', deepRgb: '31,106,168',
    glass: ['rgba(236,250,253,.84)', 'rgba(204,238,248,.64)'], trail: 'rgba(200,236,246,.92)', lbl: '#dff6fb' },
}
function childSwap(c: ChildInk): [string, string][] {
  const grad = `linear-gradient(135deg,${c.g1},${c.g2})`
  return [
    // ana düğmeler: düz lacivert → renk geçişli
    ['background:#2f3b5c;color:#fff;box-shadow:0 4px 0 #161d31', `background:${grad};color:#fff;box-shadow:0 4px 0 ${c.edge}`],
    ['background:#2f3b5c;box-shadow:0 6px 18px rgba(47,59,92,.45)', `background:${grad};box-shadow:0 6px 18px rgba(${c.deepRgb},.4)`],
    ['rgba(22,29,49,.4)', `rgba(${c.deepRgb},.35)`],
    ['#161d31', c.edge],
    // cam kartlar: hafif renkli cam
    ['linear-gradient(160deg,rgba(255,255,255,.74),rgba(255,255,255,.52))', `linear-gradient(160deg,${c.glass[0]},${c.glass[1]})`],
    ['linear-gradient(160deg,rgba(255,255,255,.72),rgba(255,255,255,.5))', `linear-gradient(160deg,${c.glass[0]},${c.glass[1]})`],
    ['.kf-trail::before{background:rgba(255,255,255,.78)}', `.kf-trail::before{background:${c.trail}}`],
    // bal sarısı → çocuğun rengi
    ['background:#edb84a;color:#4a3208', `background:${grad};color:#fff`],
    ['#ffd75e', c.g1], ['#fec031', c.g2], ['#edb84a', c.g1],
    ['rgba(254,192,49', `rgba(${c.g1rgb}`], ['rgba(237,184,74', `rgba(${c.g1rgb}`], ['rgba(183,121,31', `rgba(${c.deepRgb}`],
    ['#b7791f', c.deep], ['#ffe7a6', c.lbl],
    // kalan lacivertler (yazı/ikon rengi yedekleri, seçili seçenek)
    ['rgba(47,59,92', `rgba(${c.deepRgb}`], ['#2f3b5c', c.deep], ['#eef1f8', c.soft],
    // krem/sarımsı zeminler → beyaz (şeker görünümü)
    ['rgba(255,253,244', 'rgba(255,255,255'], ['rgba(255,255,251', 'rgba(255,255,255'], ['#fffdf7', '#fff'], ['#fffdf4', '#fff'], ['#fffbea', '#fff'], ['#fffaf0', '#fff'],
  ]
}
// Şeker görünümü (Hatice'nin örnekleri, 19 Aralık): kartlar neredeyse dolu beyaz +
// çocuğun pastel çerçevesi (arkadaki orman yeşili içinden geçmesin), ikon kareleri
// açık zeminde renkli ikon, biten duraklar da çocuğun renginde (yeşil yalnız
// alıştırmadaki doğru cevap geri bildiriminde kalır).
function childLook(c: ChildInk): string {
  const grad = `linear-gradient(135deg,${c.g1},${c.g2})`
  const card = `background:rgba(255,255,255,.93);border:2px solid ${c.line};box-shadow:0 10px 26px -8px rgba(${c.deepRgb},.28)`
  return `
.kf-unit .kf-lcard,.kf-unit .kf-ucard,.kf-unit .kf-stop.done .kf-lcard{${card}}
.kf-unit .kf-stop.focus .kf-lcard{border:2px solid ${c.g2};background:linear-gradient(160deg,#fff,${c.soft});box-shadow:0 16px 34px -10px rgba(${c.deepRgb},.35),0 0 0 5px rgba(${c.g1rgb},.22)}
.kf-licon{color:var(--ic);background:color-mix(in srgb,var(--ic) 15%,#fff);box-shadow:none}
.kf-unit .kf-stop.done .kf-ltag,.kf-stop.done .kf-ltag{border-color:${c.line};color:${c.deep};background:${c.soft}}
.kf-unit .kf-tdot{border-color:${c.line};background:#fff}
.kf-unit .kf-stop.done .kf-tdot,.kf-stop.done .kf-tdot{border-color:#fff;background:${grad};box-shadow:0 4px 12px rgba(${c.deepRgb},.3)}
.kf-unit .kf-uback,.kf-unit .kf-uprog,.kf-unit .kf-scene{background:rgba(255,255,255,.9);border:2px solid ${c.line}}
.kf-unit .kf-useg i:not(.on){background:${c.soft}}
.kf-unit .kf-scene{background:radial-gradient(circle at 50% 64%,${c.soft} 0%,rgba(${c.g1rgb},.16) 45%,transparent 72%),rgba(255,255,255,.9)}
.kf-unit .kf-scene p.kf-bub{border-color:${c.line}}
.kf-status.ok{border-color:${c.line};background:${c.soft}}
.kf-spot.done{border-color:${c.line};box-shadow:0 0 0 2px rgba(${c.g1rgb},.6),0 0 14px rgba(${c.g1rgb},.45)}
.ks-work{background:rgba(255,255,255,.93);border:2px solid ${c.line}}
.ks-back,.ks-step{background:rgba(255,255,255,.9);border:2px solid ${c.line}}
.ks-step .kf-useg i:not(.on):not(.cur){background:${c.soft}}
.ks-btn.fin{background:${grad};box-shadow:0 4px 0 ${c.edge},0 10px 18px -6px rgba(${c.deepRgb},.35)}
.kf-unit .kf-tdot,.kf-unit .kf-stop.done .kf-tdot{color:${c.deep};border:3px solid ${c.line};background:#fff;box-shadow:0 4px 12px rgba(${c.deepRgb},.16)}
.kf-unit .kf-tdot svg{width:24px;height:24px;opacity:.8}
.kf-unit .kf-stop.done .kf-tdot{background:${c.soft}}
.kf-unit .kf-stop.focus .kf-tdot{color:#fff;border:3px solid #fff;background:${grad};box-shadow:0 6px 18px rgba(${c.deepRgb},.4)}
.kf-unit .kf-stop.focus .kf-tdot svg{opacity:1}
.kf-unit .kf-stop.focus .kf-tdot::before{border-color:${c.g1}}
.kf-unit .kf-trail::after{background:linear-gradient(180deg,${c.g1},${c.g2});box-shadow:none}
.kf-lcard{grid-template-columns:1fr auto}
.kf-lcopy strong{display:flex;align-items:center;flex-wrap:wrap;gap:4px 10px}
.kf-pill{padding:3px 9px 2px;border:1px solid;border-radius:8px;font:800 11px/1.3 'Nunito',sans-serif;font-style:normal;letter-spacing:.06em}
.p-listen{color:#d6336c;background:#ffe3ef;border-color:#ffc9de}.p-grammar{color:#8b4fd8;background:#f1e8ff;border-color:#e0ccff}
.p-shadowing{color:#e8590c;background:#fff0e3;border-color:#ffd8b8}.p-dictation{color:#2b7bd1;background:#e5f1ff;border-color:#c6defc}
.p-drill{color:#e0465b;background:#ffe6e9;border-color:#ffc9d0}.p-translate{color:#ad3fc9;background:#fae8ff;border-color:#f0c9fb}
.kf-chev{padding:0 6px;color:${c.deep};font:600 30px/1 'Nunito',sans-serif;opacity:.55}
.kf-unit .kf-stop.done .kf-ltag{border-color:${c.line};color:${c.deep};background:${c.soft}}
.kf-gico{background:${grad};box-shadow:0 4px 0 ${c.edge}}
.kf-ucard small,.ks-cap small,.ks-intro small,.ks-qcard small{color:${c.deep}}
.ks{--kc:${c.deep} !important}
.ks-stars{background:${c.soft};color:${c.deep}}
`
}
const CHILD_SWAP: Record<ChildArea, [string, string][]> = { child_omur: childSwap(CHILD_INK.child_omur), child_oztug: childSwap(CHILD_INK.child_oztug) }
function themedCss(css: string, area: ChildArea): string {
  let out = css
  for (const [a, b] of CHILD_SWAP[area]) out = out.split(a).join(b)
  if (isOcean(area)) for (const [a, b] of OCEAN_SWAP) out = out.split(a).join(b)
  return out
}
const GROW = [1, 1.12, 1.25]   // maskot kupa kazandıkça büyür (yer tutucu basamaklar; görseller sonra tablodan)

const FOREST_CSS = `
.kf{font-family:'Nunito',system-ui,sans-serif;color:#26304a}
.kf-map{position:relative;overflow:hidden;background:#2b5438}
.kf-credit{position:absolute;right:10px;bottom:6px;z-index:3;font:600 10px/1.2 'Nunito',system-ui,sans-serif;color:rgba(255,255,255,.55);text-decoration:none}
.kf-tile{position:absolute;background:0 0/100% 100% no-repeat}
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
.kf-spot{position:absolute;z-index:4;transform:translate(-50%,-50%);padding:0;border-radius:50%;background:rgba(255,251,233,.06);border:2px solid rgba(255,255,255,.8);box-shadow:0 0 0 2px rgba(47,99,72,.3),0 0 14px rgba(255,255,255,.4);cursor:pointer;transition:filter .2s}
@media (hover:hover){.kf-spot:hover{filter:brightness(1.15)}}
.kf-spot.cur,.kf-spot.wait{border:3px solid #ffd76a;box-shadow:0 0 0 3px rgba(255,255,255,.55),0 0 22px 6px rgba(255,215,106,.65),inset 0 0 18px rgba(255,236,160,.6)}
.kf-spot.cur{animation:kfspot 2.4s ease-in-out infinite}
.kf-spot.done{border-color:#a8e6b8;box-shadow:0 0 0 2px rgba(63,154,99,.55),0 0 14px rgba(168,230,184,.6)}
.kf-spot.lock{border:2px dashed rgba(255,255,255,.6);background:rgba(40,60,50,.2);box-shadow:none}
@keyframes kfspot{50%{box-shadow:0 0 0 5px rgba(255,255,255,.6),0 0 34px 12px rgba(255,215,106,.75),inset 0 0 22px rgba(255,236,160,.75)}}
.kf-disc{position:absolute;z-index:5;transform:translate(-50%,-50%);display:grid;place-items:center;border-radius:50%;background:#fffbe9;border:3px solid #fff;box-shadow:0 6px 14px rgba(26,55,37,.35);line-height:1;pointer-events:none}
.kf-disc.lock{background:rgba(225,232,214,.94);color:#7f8d7d;filter:saturate(.5)}
.kf-disc .kf-badge{right:-12px;bottom:-10px}
.kf-lbl{position:absolute;z-index:5;transform:translateY(-50%);pointer-events:none;padding:4px 12px 3px;border-radius:12px;border:0;background:rgba(255,255,255,.96);color:#26304a;text-align:center;white-space:nowrap;box-shadow:0 8px 18px rgba(21,54,39,.28)}
.kf-lbl small{display:block;font-size:9px;font-weight:800;letter-spacing:.1em;color:#b7791f}
.kf-lbl strong{display:block;font:600 16px/1.1 'Fredoka',sans-serif}
.kf-lbl em{display:block;font-style:normal;font-size:11px;font-weight:800;color:#5d6782}
.kf-lbl.cur{background:#2f3b5c;color:#fff}.kf-lbl.cur small,.kf-lbl.cur em{color:#ffe7a6}
.kf-lbl.lock{background:rgba(238,240,245,.92);color:#7a8299}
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
.kf-hb{display:grid;place-items:center;width:44px;height:44px;border-radius:15px;background:rgba(255,253,244,.9);border:1px solid rgba(255,255,255,.8);color:var(--kc,#2f3b5c);box-shadow:0 8px 20px rgba(18,56,40,.2);cursor:pointer;padding:0}
.kf-sec{position:fixed;z-index:20;right:10px;bottom:120px;width:46px;height:min(300px,42vh);display:flex;flex-direction:column;align-items:center;gap:8px;padding:10px 0;border-radius:23px;background:rgba(255,253,244,.9);border:1px solid rgba(255,255,255,.8);box-shadow:0 10px 24px rgba(18,56,40,.22)}
.kf-sec .n{font:600 13px 'Fredoka',sans-serif;color:var(--kc,#2f3b5c)}
.kf-sec .ln{position:relative;display:flex;flex-direction:column;gap:9px;align-items:center}
.kf-sec .ln::before{content:"";position:absolute;top:4px;bottom:4px;width:2px;background:#c9dcc0}
.kf-dot{position:relative;width:9px;height:9px;border-radius:50%;background:#c9dcc0}
.kf-dot.on{background:#edb84a;box-shadow:0 0 0 3px rgba(237,184,74,.35)}
.kf-dot.past{background:var(--kc,#2f3b5c)}
.kf-sec .sn{flex:1;writing-mode:vertical-rl;transform:rotate(180deg);font-weight:800;font-size:12px;color:#5d6782;white-space:nowrap;overflow:hidden}
.kf-dock{position:fixed;z-index:20;left:14px;bottom:14px;display:flex;gap:6px;padding:6px;border-radius:22px;background:rgba(255,253,244,.92);border:1px solid rgba(255,255,255,.8);box-shadow:0 10px 26px rgba(18,56,40,.22)}
.kf-dock button{display:flex;flex-direction:column;align-items:center;gap:1px;min-width:72px;padding:7px 8px 5px;border:0;border-radius:16px;background:none;color:#5d6782;font-size:11px;font-weight:800;cursor:pointer}
.kf-dock button.main{background:#2f3b5c;color:#fff;box-shadow:0 4px 0 #161d31,0 10px 18px -6px rgba(22,29,49,.4)}
.kf-nest{position:fixed;z-index:20;right:14px;bottom:14px;display:flex;align-items:center;gap:10px;padding:7px 16px 7px 7px;border:2px solid rgba(255,255,255,.9);border-radius:22px;background:rgba(255,253,244,.95);color:var(--kc,#2f3b5c);box-shadow:0 12px 28px rgba(20,57,40,.28);text-align:left;font:inherit;cursor:pointer;transition:transform .18s}
@media (hover:hover){.kf-nest:hover{transform:translateY(-3px) rotate(-1deg)}}
.kf-nesti{display:grid;place-items:center;width:54px;height:54px;border-radius:16px;color:#5d432d;background:#e9f0cc}
.kf-nest strong{display:block;font:600 20px/1.1 'Fredoka',sans-serif}
.kf-nest small{display:block;margin-top:2px;color:#5d6782;font-size:11px;font-weight:800}
.kf-dock .due{position:absolute;margin:-4px 0 0 30px;min-width:20px;height:20px;padding:0 5px;border-radius:99px;background:#e97855;color:#fff;font-size:11px;line-height:20px}
@keyframes kfbreathe{50%{transform:scale(1.07)}}
@keyframes kfwob{0%,100%{transform:rotate(0)}6%{transform:rotate(-1.4deg)}12%{transform:rotate(1.4deg)}18%{transform:rotate(-.8deg)}24%{transform:rotate(0)}}
@keyframes kfglow{0%,100%{box-shadow:0 0 0 0 rgba(237,184,74,0)}50%{box-shadow:0 0 0 8px rgba(237,184,74,.28),0 0 26px rgba(237,184,74,.45)}}
@keyframes kfwig{0%,70%,100%{transform:rotate(0)}76%{transform:rotate(-12deg)}82%{transform:rotate(10deg)}88%{transform:rotate(-6deg)}}

/* Ünite sayfası (Figma Make düzeni, orman arka planı) */
.kf-unit{position:relative;min-height:100dvh;background:#2b5438}
.kf-bg{position:fixed;inset:0;z-index:0;background:center 22%/cover no-repeat}
.kf-unit>header,.kf-unit>.kf-ubody{position:relative;z-index:1}
.kf-uhead{display:grid;grid-template-columns:auto 1fr auto auto;align-items:center;gap:20px;width:min(100% - 48px,1280px);margin:0 auto;padding:26px 0 4px}
.kf-uback{display:grid;place-items:center;width:52px;height:52px;padding:0;border:1px solid rgba(255,255,255,.8);border-radius:50%;color:#26304a;background:rgba(255,253,244,.94);box-shadow:0 8px 18px rgba(15,48,35,.2);cursor:pointer}
.kf-utitle{color:#fff;text-shadow:0 2px 3px rgba(10,35,22,.75),0 0 14px rgba(10,35,22,.6);min-width:0}
.kf-utitle>small{color:#ffe7a6;font-size:12px;font-weight:800;letter-spacing:.1em}
.kf-utitle>div{display:flex;align-items:center;gap:13px}
.kf-upet{display:grid;place-items:center;width:72px;height:72px;flex:none;border:3px solid rgba(255,255,255,.8);border-radius:22px;background:#fff9df}
.kf-upet img{width:60px;height:60px}
.kf-utitle h1{margin:0;font:600 clamp(32px,5vw,50px)/1 'Fredoka',sans-serif}
.kf-utitle p{margin:4px 0 0;font-size:16px;font-weight:700}
.kf-uprog{min-width:190px;padding:15px 17px;border:1px solid rgba(255,255,255,.78);border-radius:20px;color:#26304a;background:rgba(255,253,244,.95);box-shadow:0 10px 25px rgba(10,35,22,.3)}
.kf-uprog>span{display:flex;align-items:baseline;justify-content:space-between}
.kf-uprog strong{font-size:14px}.kf-uprog b{font:600 25px 'Fredoka',sans-serif}
.kf-useg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:5px;margin-top:9px}
.kf-useg i{height:9px;border-radius:99px;background:#dce7d8;transition:background .4s}
.kf-useg i.on{background:linear-gradient(90deg,#ffd75e,#fec031);box-shadow:0 2px 7px rgba(63,154,99,.35)}
.kf-ubody{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:36px;width:min(100% - 48px,1280px);margin:0 auto;padding:30px 0 54px}
.kf-trail{position:relative}
.kf-trail::before{content:"";position:absolute;top:35px;bottom:35px;left:25px;width:4px;border-radius:9px;background:#c7dcc8}
.kf-stop{position:relative;display:grid;grid-template-columns:52px 1fr;align-items:center;gap:15px}
.kf-stop+.kf-stop{margin-top:16px}
.kf-tdot{z-index:1;display:grid;place-items:center;width:52px;height:52px;border:4px solid #c7dcc8;border-radius:50%;background:#f4f8f2;color:#fff;font-weight:900}
.kf-stop.focus .kf-tdot{border-color:#f1c861;background:#fff;box-shadow:0 5px 15px rgba(38,83,57,.18)}
.kf-stop.focus .kf-tdot i{width:16px;height:16px;border-radius:50%;background:var(--kc,#2f3b5c)}
.kf-stop.done .kf-tdot{border-color:#3f9a63;background:#3f9a63}
.kf-lcard{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:15px;width:100%;min-height:92px;padding:12px 16px;border:1px solid rgba(78,112,83,.18);border-radius:22px;color:#26304a;background:rgba(255,255,251,.95);box-shadow:0 9px 23px rgba(20,50,30,.18);text-align:left;font:inherit;cursor:pointer;transition:transform .16s}
@media (hover:hover){.kf-lcard:hover{transform:translateY(-3px)}}
.kf-lcard:disabled{cursor:default;opacity:.75;transform:none}
.kf-stop.focus .kf-lcard{border:2px solid #dfa83e;background:#fffbea}
.kf-licon{display:grid;place-items:center;width:58px;height:58px;border:0;border-radius:18px;color:#fff;background:var(--ic);box-shadow:0 4px 0 color-mix(in srgb,var(--ic) 72%,#000),0 8px 16px -6px color-mix(in srgb,var(--ic) 60%,transparent)}
/* durak renkleri = kart ekranındaki rozet renkleri (CARD_INK) */
.c-blue{--ic:#377a91}.c-violet{--ic:#7463a8}.c-green{--ic:#3d8065}.c-gold{--ic:#ac742e}.c-pink{--ic:#b95878}.c-orange{--ic:#aa6848}
.kf-lcopy strong{display:block;font:600 21px 'Fredoka',sans-serif}.kf-lcopy small{display:block;margin-top:2px;color:#5d6782;font-size:14px;font-weight:700}
.kf-ltag{min-width:76px;padding:9px 14px 7px;border:2px solid #d7dae3;border-radius:999px;color:#26304a;background:#fff;font-size:14px;font-weight:800;text-align:center;white-space:nowrap}
.kf-stop.focus .kf-ltag{border-color:#2f3b5c;background:#2f3b5c;color:#fff;box-shadow:0 4px 0 #161d31,0 10px 18px -6px rgba(22,29,49,.4)}
.kf-stop.done .kf-ltag{border-color:#9fd3b0;color:#23784a;background:#e6f6ec}
.kf-uside{display:flex;flex-direction:column;gap:17px}
.kf-scene{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:355px;overflow:hidden;border:1px solid rgba(78,112,83,.18);border-radius:32px;background:radial-gradient(circle at 50% 50%,rgba(255,244,186,.9),transparent 32%),linear-gradient(160deg,#d9edce,#b8d7ad);box-shadow:0 12px 30px rgba(20,50,30,.2)}
.kf-scene .big{position:relative;z-index:2;width:190px;height:190px;display:grid;place-items:center;font-size:120px;line-height:1;filter:drop-shadow(0 14px 10px rgba(48,82,51,.2))}
.kf-scene .big img{width:100%;height:100%}
.kf-ucard{padding:20px 22px;border:1px solid rgba(78,112,83,.18);border-radius:22px;background:rgba(255,255,251,.95);box-shadow:0 9px 23px rgba(20,50,30,.16)}
.kf-ucard small{color:#b7791f;font-size:11px;font-weight:800;letter-spacing:.1em}
.kf-ucard h2{margin:2px 0 0;font:600 23px 'Fredoka',sans-serif}
.kf-gift{display:flex;align-items:center;gap:14px;padding:15px 18px}
.kf-gico{display:grid;place-items:center;flex:none;width:52px;height:52px;border-radius:16px;color:#fff;background:#f89b2c;box-shadow:0 4px 0 #c46f12}
.kf-gift.closed .kf-gico svg{animation:kfwig 2.2s ease-in-out infinite}
.kf-gift strong{display:block;font:600 17px 'Fredoka',sans-serif}.kf-gift small{display:block;color:#5d6782;font-size:13px;font-weight:700;letter-spacing:0}
.kf-status{position:relative;display:flex;align-items:center;gap:14px;padding:16px 18px;border-radius:22px;background:#fffdf7;border:2px solid #fec031;box-shadow:0 14px 30px -10px rgba(15,25,40,.3)}
.kf-status b{font-size:34px;line-height:1}.kf-status strong{display:block;font:600 19px 'Fredoka',sans-serif}.kf-status span span{display:block;color:#5d6782;font-size:14px;font-weight:700}
.kf-status.wait{animation:kfwob 2.8s ease-in-out infinite,kfglow 2.8s ease-in-out infinite}
.kf-status.wait::after{content:"";position:absolute;left:34px;bottom:-11px;width:20px;height:20px;background:#fff;border-right:2px solid #edb84a;border-bottom:2px solid #edb84a;transform:rotate(45deg)}
.kf-status.ok{border-color:#9fd3b0;background:#f3fbf5}
@media (max-width:860px){
 .kf-uhead{grid-template-columns:auto 1fr auto;width:calc(100% - 28px);padding:18px 0 0}
 .kf-uexit{grid-column:3;grid-row:1}
 .kf-uprog{grid-column:1/-1;min-width:0;padding:10px 14px}
 .kf-upet{display:none!important}
 .kf-ubody{grid-template-columns:1fr;gap:20px;width:calc(100% - 28px)}
 .kf-uside{display:contents}
 .kf-status{order:-1}.kf-trail{order:0}.kf-scene{order:1;min-height:250px}.kf-ucard{order:2}
 .kf-scene .big{width:150px;height:150px;font-size:96px}
}
@media (max-width:520px){
 .kf-uhead{gap:12px;width:calc(100% - 20px);padding:14px 0 0}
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
@media (prefers-reduced-motion: reduce){.kf-ring.cur,.kf-spot.cur,.kf-status.wait,.kf-gift.closed .kf-gico svg{animation:none}}
/* Ünite sayfası yeni görünüm (16 Aralık, Gemini denemesinden 7 arayüz öğesi): buzlu cam kartlar, sıradaki durak
   (nabız halkası, büyük kart), biten durak yeşil + "Tamamlandı", dolan yol çizgisi, parçalı çubuk, maskot balonu, düğmeler */
.kf-unit .kf-lcard,.kf-unit .kf-ucard{background:linear-gradient(160deg,rgba(255,255,255,.74),rgba(255,255,255,.52));-webkit-backdrop-filter:blur(20px) saturate(160%);backdrop-filter:blur(20px) saturate(160%);border:1px solid rgba(255,255,255,.75);box-shadow:inset 0 1px 0 rgba(255,255,255,.95),0 16px 34px -14px rgba(15,25,40,.45)}
.kf-unit .kf-stop.done .kf-lcard{background:linear-gradient(160deg,rgba(240,250,243,.78),rgba(226,245,232,.56))}
.kf-unit .kf-uback,.kf-unit .kf-uprog,.kf-unit .kf-scene{background:rgba(255,253,244,.7);-webkit-backdrop-filter:blur(12px) saturate(140%);backdrop-filter:blur(12px) saturate(140%);border:1px solid rgba(255,255,255,.8);box-shadow:0 10px 26px rgba(15,48,35,.16),inset 0 1px 0 rgba(255,255,255,.95)}
.kf-unit .kf-uback{transition:transform .2s}
@media (hover:hover){.kf-unit .kf-uback:hover{transform:scale(1.07)}}
.kf-unit .kf-uback:active{transform:scale(.94)}
.kf-unit .kf-trail::before{background:rgba(255,255,255,.78)}
.kf-unit .kf-trail::after{content:"";position:absolute;top:35px;left:25px;width:4px;height:calc((100% - 70px) * var(--fill,0));border-radius:9px;background:linear-gradient(180deg,#3f9a63,#fec031);box-shadow:0 0 10px rgba(254,192,49,.6);transition:height .6s ease}
.kf-unit .kf-tdot{position:relative;border-color:#fff;background:#fffdf7;box-shadow:0 4px 10px rgba(15,25,40,.18)}
.kf-unit .kf-stop.focus .kf-tdot{border:3px solid #fff;background:#2f3b5c;box-shadow:0 6px 18px rgba(47,59,92,.45)}
.kf-unit .kf-stop.focus .kf-tdot i{background:#fff}
.kf-unit .kf-stop.focus .kf-tdot::before{content:"";position:absolute;inset:-7px;border:2px solid #fec031;border-radius:50%;animation:kfpulse 2.2s cubic-bezier(.215,.61,.355,1) infinite;pointer-events:none}
@keyframes kfpulse{0%{transform:scale(1);opacity:.8}70%,100%{transform:scale(1.45);opacity:0}}
.kf-unit .kf-stop.done .kf-tdot{border-color:#3f9a63;background:#3f9a63;box-shadow:0 4px 12px rgba(63,154,99,.35)}
.kf-unit .kf-lcard{transition:transform .22s cubic-bezier(.22,1,.36,1),background .22s}
@media (hover:hover){.kf-unit .kf-lcard:hover{transform:translateX(4px)}}
.kf-unit .kf-lcard:active{transform:scale(.985)}
.kf-unit .kf-stop.focus .kf-lcard{min-height:106px;padding:16px 18px;border:2px solid #fec031;background:rgba(255,255,255,.82);box-shadow:0 18px 36px -10px rgba(183,121,31,.35),0 0 0 5px rgba(254,192,49,.28)}
.kf-unit .kf-stop.done .kf-lcard{border-color:rgba(255,255,255,.75)}
.kf-unit .kf-stop.focus .kf-ltag{border:0;padding:11px 20px 9px;background:#2f3b5c;color:#fff;box-shadow:0 4px 0 #161d31,0 10px 18px -6px rgba(22,29,49,.4);font-size:15px}
.kf-unit .kf-stop.done .kf-ltag{border-color:#9fd3b0;color:#23784a;background:#e6f6ec}
.kf-unit .kf-scene{justify-content:space-between;padding:22px 20px 30px;background:radial-gradient(circle at 50% 64%,rgba(255,246,205,.95) 0%,rgba(255,232,160,.38) 42%,transparent 72%),rgba(255,253,244,.6)}
.kf-unit .kf-scene::before{content:"";position:absolute;z-index:1;left:50%;bottom:30px;width:150px;height:22px;border-radius:50%;background:rgba(255,255,255,.92);filter:blur(3px);transform:translateX(-50%);box-shadow:0 6px 18px rgba(237,184,74,.4)}
.kf-unit .kf-scene p.kf-bub{position:relative;z-index:3;max-width:300px;margin:0 0 6px;padding:10px 18px;border:1px solid rgba(237,184,74,.5);border-radius:18px;background:rgba(255,255,255,.97);color:#26304a;font-size:15px;font-weight:800;text-align:center;box-shadow:0 8px 20px rgba(120,80,20,.14)}
.kf-unit .kf-scene p.kf-bub::after{content:"";position:absolute;left:50%;bottom:-7px;width:13px;height:13px;background:#fff;border-right:1px solid rgba(237,184,74,.5);border-bottom:1px solid rgba(237,184,74,.5);transform:translateX(-50%) rotate(45deg)}
@media (max-width:520px){.kf-unit .kf-trail::after{left:18px}.kf-unit .kf-stop.focus .kf-lcard{min-height:92px;padding:12px}.kf-unit .kf-stop.focus .kf-ltag{padding:8px 13px 6px;font-size:13px}}
@media (prefers-reduced-motion: reduce){.kf-unit .kf-stop.focus .kf-tdot::before{animation:none}}
`
function ForestStyle() { const area = useContext(AreaCtx); return <style>{themedCss(FOREST_CSS, area) + childLook(CHILD_INK[area])}</style> }

function HeartIcon({ on }: { on: boolean }) {
  return <svg width="15" height="15" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8-5.3-8-11a4.5 4.5 0 0 1 8-2.8A4.5 4.5 0 0 1 20 10c0 5.7-8 11-8 11Z" fill={on ? '#e97855' : '#d9d4c8'} /></svg>
}
const LockIcon = () => <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3m-11 0h12a1 1 0 0 1 1 1v9H5v-9a1 1 0 0 1 1-1Z" /></svg>

// Haritadaki bir ünite: future = çocuk henüz göremez (yalnızca öğretmen önizlemesinde, kilitli)
interface MapNode { t: KidsTopic; inf: UInfo; future: boolean }

function KidsHome({ childName, m, life, nodes, current, counts, preview, hold = false, showMemory, dueCount, homeScroll, onBrain, onMemory, onTopic, onNest, onExit }: {
  childName: string; m: Mascot; life: Life; nodes: MapNode[]; current: { t: KidsTopic; inf: UInfo } | null
  counts: Counts; preview: boolean; showMemory: boolean; dueCount: number; homeScroll: { current: number }
  hold?: boolean   // üstte sürpriz/kutlama ekranı açık: Luna yürümeye başlamaz
  onBrain: () => void; onMemory: () => void; onTopic: (id: string) => void; onNest: () => void; onExit: () => void
}) {
  const happy = happinessOf(counts.total)
  const area = useContext(AreaCtx)
  const ocean = isOcean(area)
  const ovals = ocean ? OCEAN_OVALS : OVALS
  const IW = ocean ? OCEAN_W : FOREST_W, IH = ocean ? OCEAN_H : FOREST_H
  const vp = useViewport()
  const W = vp.w
  // Yatay ekranda resim ekran genişliğinde (kırpma yok); dik ekranda en az 1000px
  const imgW = W >= vp.h ? W : Math.max(W, 1000)
  const off = (W - imgW) / 2
  const sc = imgW / IW
  // Ömür: kodla çizilmiş orman haritası (16 Aralık) – yerleşim hesapla, ekran genişliğine uyar.
  // Öztuğ: okyanus haritası şimdilik resim (sırada).
  const fm = useMemo(() => (ocean ? null : forestLayout(W, nodes.length)), [ocean, W, nodes.length])
  const tileH = fm ? fm.secH : IH * sc
  const slot = (i: number) => {
    if (fm) return fm.slot(i)
    const sec = Math.floor(i / PER_SECTION)
    const [ox, oy, ow, oh] = ovals[i % PER_SECTION]
    const x = sec % 2 ? IW - ox : ox
    return { x: off + x * sc, y: MAP_TOP + sec * tileH + oy * sc, w: ow * sc, h: oh * sc }
  }
  // Etiket ovalin ekranda geniş kalan tarafında; maskot öbür tarafta
  const labelRight = (p: { x: number }) => p.x <= W / 2
  const tiles = fm ? fm.sections : Math.max(1, Math.ceil(nodes.length / PER_SECTION))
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
  const grow = m.mapScale ?? GROW[stageOf(counts.trophies)]
  const ms = Math.round(74 * grow)
  // ── Canlı maskot (P44 Luna, P45 orka): açık ünitenin yanında durur; yeni
  // ünite açılınca bir önceki ünitenin yanından Luna YÜRÜYEREK, orka YÜZEREK
  // gelir (yön değişince döner).
  const rig = m.rig
  const luna = rig === 'luna'
  const orka = rig === 'orka'
  const lH = Math.round(ms * (orka ? 1.9 : 1.5))  // Luna: oturan boyu · orka: önden duran boyu
  const lW = Math.round(lH * (orka ? ORKA_RATIO : LUNA_RATIO))
  const lunaSpot = (i: number): Pt => {
    const p = slot(i)
    const x = labelRight(p) ? p.x - p.w / 2 - lW + 10 : p.x + p.w / 2 - 10
    return { x, y: orka ? p.y - lH * 0.6 : p.y + p.h * 0.25 - lH }
  }
  const lunaKey = `nc_luna_at_${area}`
  // Maskotun en son durduğu ünite (cihazda; öğretmen önizlemesinde kaydedilmez)
  const [lunaFrom, setLunaFrom] = useState<number>(() => {
    if (!rig || preview || curIdx < 0) return -1
    try {
      const id = localStorage.getItem(lunaKey)
      const i = id ? nodes.findIndex(n => n.t.id === id) : -1
      return i >= 0 && i < curIdx ? i : -1
    } catch { return -1 }
  })
  const [walk, setWalk] = useState<{ a: Pt; b: Pt } | null>(null)
  const lunaEl = useRef<HTMLDivElement>(null)
  const lastCur = useRef(curIdx)
  useEffect(() => {
    if (!rig || preview || curIdx < 0) return undefined
    let from = lunaFrom
    if (from < 0 && lastCur.current >= 0 && curIdx > lastCur.current) { from = lastCur.current; setLunaFrom(from) }
    lastCur.current = curIdx
    if (hold || from < 0) return undefined
    try { localStorage.setItem(lunaKey, nodes[curIdx].t.id) } catch { /* kayıt yoksa her seferinde durur */ }
    const t = window.setTimeout(() => setWalk({ a: lunaSpot(from), b: lunaSpot(curIdx) }), 700)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rig, preview, hold, curIdx])
  useEffect(() => {
    if (!rig || preview || hold || curIdx < 0 || lunaFrom >= 0) return
    try { localStorage.setItem(lunaKey, nodes[curIdx].t.id) } catch { /* yok */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rig, preview, hold, curIdx])
  useEffect(() => {
    if (!walk) return undefined
    const { a, b } = walk
    const dist = Math.hypot(b.x - a.x, b.y - a.y)
    const dur = Math.min(4500, Math.max(1200, (dist / 120) * 1000))
    const t0 = performance.now()
    let raf = 0
    const step = (t: number) => {
      const f = Math.min(1, (t - t0) / dur)
      const el = lunaEl.current
      if (el) { el.style.left = `${a.x + (b.x - a.x) * f}px`; el.style.top = `${a.y + (b.y - a.y) * f}px` }
      if (f < 1) raf = requestAnimationFrame(step)
      else { setWalk(null); setLunaFrom(-1) }
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [walk])
  // Öğretmen önizlemesi: bütün hâller
  const [lPose, setLPose] = useState<string | undefined>(undefined)
  const [lJump, setLJump] = useState(0)
  const [lMeow, setLMeow] = useState(0)
  const walkDemo = () => {
    if (curIdx < 0 || walk) return
    setLPose(undefined)
    const b = lunaSpot(curIdx)
    const a = curIdx > 0 ? lunaSpot(curIdx - 1) : { x: b.x + (b.x > W / 2 ? -220 : 220), y: b.y }
    setWalk({ a, b })
  }
  const rigCmd = (c: string) => {
    if (c === 'zipla' || c === 'sicra') { setLPose(undefined); setLJump(j => j + 1) }
    else if (c === 'miyav') { setLPose(undefined); lunaMeow(); setLMeow(n => n + 1) }
    else if (c === 'sevin') { setLPose(undefined); orkaSqueak(); setLMeow(n => n + 1) }
    else if (c === 'yuru' || c === 'yuz') walkDemo()
    else setLPose(c === 'otur' || c === 'on' ? undefined : c)
  }
  const moving = luna ? 'yuru' : 'yuz'
  const live = (size: number, extra?: { pose?: string; flip?: boolean; jump?: number; meow?: number; onTap?: () => void }) => luna
    ? <LunaLive m={m} life={life} size={size} pose={extra?.pose as LunaPose | undefined} flip={extra?.flip} jump={extra?.jump} meow={extra?.meow} onTap={extra?.onTap} />
    : <OrkaLive m={m} life={life} size={size} pose={extra?.pose as OrkaPose | undefined} flip={extra?.flip} jump={extra?.jump} hop={extra?.meow} onTap={extra?.onTap} />

  let mascot: ReactNode = null
  if (rig && curIdx >= 0) {
    const at = walk ? walk.a : lunaSpot(lunaFrom >= 0 ? lunaFrom : curIdx)
    mascot = (
      <div ref={lunaEl} style={{ position: 'absolute', zIndex: 5, left: at.x, top: at.y, width: lW, height: lH }}>
        {live(lH, { pose: walk ? moving : lPose, flip: !!walk && walk.b.x < walk.a.x, jump: lJump, meow: lMeow, onTap: () => setLPose(undefined) })}
      </div>
    )
  } else if (rig) {
    const p = slot(0)
    mascot = (
      <div className="kf-soon" style={{ left: p.x, top: p.y - 40 }}>
        {live(110)}
        <span>Yakında yeni konular geliyor!</span>
      </div>
    )
  } else if (curIdx >= 0) {
    const p = slot(curIdx)
    const left = labelRight(p)
    mascot = (
      <div className="kf-mascot" style={{ left: left ? p.x - p.w / 2 - 10 - ms : p.x + p.w / 2 + 10, top: p.y - ms * 0.75, width: ms, height: ms }}>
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
    <div className="kd kf" style={{ position: 'relative', minHeight: '100dvh', background: ocean ? '#0b3044' : '#2b5438', overflowX: 'hidden' }}>
      <KidsStyle />
      <ForestStyle />
      <div className="kf-map" style={{ height: mapH }}>
        {fm ? <ForestMap L={fm} name={k => sectionName(k, area)} />
          : Array.from({ length: tiles }, (_, s) => (
            <SceneTile key={s} className={'kf-tile' + (s % 2 ? ' flip' : '')} style={{ left: off, top: MAP_TOP + s * tileH, width: imgW, height: tileH, ...edge }} />
          ))}
        {/* Ünite işareti = resimdeki oval (P47): ovali saran ışık + ortada simge + yanda etiket */}
        {nodes.map((n, i) => {
          const p = slot(i)
          const isCur = i === curIdx
          const st = n.future ? 'lock' : n.inf.status === 'complete' ? 'done' : n.inf.status === 'waiting' ? 'wait' : isCur ? 'cur' : 'open'
          const d = Math.round(Math.max(40, Math.min(p.h * 0.78, 74)))
          const frac = n.inf.stops.length ? n.inf.done.length / n.inf.stops.length : 0
          const sub = st === 'lock' ? 'Sonra açılacak' : st === 'done' ? 'Bitti' : st === 'wait' ? 'Öğretmenin bakıyor'
            : n.inf.status === 'empty' ? 'Hazırlanıyor' : `Devam et · ${n.inf.done.length}/${n.inf.stops.length}`
          const right = labelRight(p)
          return (
            <Fragment key={n.t.id}>
              <button type="button" className={'kf-spot ' + st} onClick={() => onTopic(n.t.id)} aria-label={`Ünite ${i + 1}, ${n.t.title}: ${sub}`}
                style={{ left: p.x, top: p.y, width: p.w, height: p.h }} />
              <span className={'kf-disc ' + st} aria-hidden="true" style={{ left: p.x, top: p.y, width: d, height: d, fontSize: Math.round(d * 0.48) }}>
                {isCur && frac > 0 && <span className="kf-prog" style={{ background: `conic-gradient(#3f9a63 ${frac * 360}deg, transparent 0)` }} />}
                {st === 'lock' ? <LockIcon /> : <span>{n.t.icon}</span>}
                {st === 'done' && <span className="kf-badge"><img src={IMG('trophy')} alt="" /></span>}
                {st === 'wait' && <span className="kf-badge"><img src={IMG('hourglass')} alt="" /></span>}
              </span>
              <span className={'kf-lbl ' + st} aria-hidden="true" style={right ? { top: p.y, left: p.x + p.w / 2 + 8 } : { top: p.y, right: W - (p.x - p.w / 2 - 8) }}>
                <small>ÜNİTE {i + 1}</small><strong>{n.t.title}</strong><em>{sub}</em>
              </span>
            </Fragment>
          )
        })}
        {mascot}
        {/* Freepik ücretsiz lisansı atıf istiyor (mantarlı orman serisi: harita ve ünite sayfası).
            Premium lisansa geçilince bu satır silinir. */}
        {!ocean && <a className="kf-credit" href="https://www.freepik.com" target="_blank" rel="noopener noreferrer">Designed by Freepik</a>}
      </div>

      {/* Gece sağ üstte ay (dokununca kart) ve tablodan açılan yağmur/kar */}
      <MoonCorner say={t => sayEn(t, 0.9)} />
      <WeatherLayer />
      <OceanRain />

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
          <InstallButton variant="round" bg="rgba(255,253,244,.9)" fg={ocean ? '#07566d' : '#26304a'} style={{ width: 44, height: 44 }} />
          <button type="button" onClick={onExit} aria-label="Çıkış" className="kf-hb">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11" /></svg>
          </button>
        </div>
      </div>

      {/* Sağ kenar: bölüm çubuğu */}
      <div className="kf-sec" aria-label={`Bölüm ${sec + 1} / ${tiles}: ${sectionName(sec, area)}`}>
        <span className="n">{sec + 1}/{tiles}</span>
        <span className="ln" aria-hidden="true">{Array.from({ length: tiles }, (_, i) => <i key={i} className={'kf-dot' + (i === sec ? ' on' : i < sec ? ' past' : '')} />)}</span>
        <span className="sn" aria-hidden="true">{sectionName(sec, area)}</span>
      </div>

      {/* Sağ alt: Yuvam kartı (Figma Make, 1 Aralık) */}
      <button type="button" className="kf-nest" onClick={onNest}>
        <span className="kf-nesti"><TreeHouseIcon size={40} /></span>
        <span><strong>Yuvam</strong><small>{ocean ? 'Deniz evine git' : area === 'child_oztug' ? "Orka'nın evine git" : 'Kedi evine git'}</small></span>
      </button>

      {/* Öğretmen önizlemesi: Luna'nın bütün hâlleri (çocuk görmez) */}
      <RigPreviewBar on={preview && !!rig} name={luna ? 'Luna' : 'Orka'} onCmd={rigCmd} style={{ bottom: W < 700 ? 96 : 14 }}
        active={walk ? moving : lPose ?? (luna ? 'otur' : 'on')}
        items={luna
          ? [{ k: 'otur', label: 'Otur', state: true }, { k: 'yuru', label: 'Yürü', state: true }, { k: 'zipla', label: 'Zıpla' }, { k: 'miyav', label: 'Miyav' }, { k: 'uzan', label: 'Uzan', state: true }, { k: 'uyu', label: 'Uyu', state: true }]
          : [{ k: 'on', label: 'Süzül', state: true }, { k: 'yuz', label: 'Yüz', state: true }, { k: 'sevin', label: 'Sevin' }, { k: 'sicra', label: 'Sıçra' }, { k: 'uyu', label: 'Uyu', state: true }]} />

      {/* Sol alt: My Brain, (atanmış kart varsa) Memory */}
      <nav className="kf-dock" aria-label="Hızlı erişim">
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
// kart ekranında rozet/ikon rengi: ünite sayfasındaki durak ikonunun rengi (.c-*)
const CARD_INK: Record<KCard, string> = { listen: '#377a91', grammar: '#7463a8', shadowing: '#3d8065', dictation: '#ac742e', drill: '#b95878', translate: '#aa6848' }
// Ünite sayfası satırları (19 Aralık, Hatice'nin örneği): Türkçe başlık + İngilizce kart adı hapı
const ROW: Record<KCard, { t: string; pill: string; sub: string }> = {
  listen: { t: 'Hikâyeyi İzle', pill: 'SAHNE', sub: 'Hikâyeyi izle ve dinle' },
  grammar: { t: 'Kuralı Keşfet', pill: 'GRAMMAR', sub: 'Kuralı öğren' },
  shadowing: { t: 'Tekrar Et', pill: 'SHADOWING', sub: 'Dinle ve tekrar et' },
  dictation: { t: 'Dinle ve Yaz', pill: 'DICTATION', sub: 'Duyduğunu yaz' },
  drill: { t: 'Oyna ve Pekiştir', pill: 'DRILL', sub: 'Cümleleri sen kur' },
  translate: { t: 'İngilizce Yaz', pill: 'ÇEVİRİ', sub: 'Türkçe cümleyi İngilizce yaz' },
}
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

function UnitPage({ topic, num, inf, m, childName, onStart, onBack, onExit }: {
  topic: KidsTopic; num: number; inf: UInfo; m: Mascot; childName: string
  onStart: (k: KCard) => void; onBack: () => void; onExit?: () => void
}) {
  const total = inf.stops.length
  const doneN = inf.done.length
  // Yol çizgisinin dolacağı yer = sıradaki durak (hepsi bittiyse son durak)
  const fi = inf.focus ? inf.stops.indexOf(inf.focus) : total - 1
  const fill = total > 1 ? Math.max(0, fi) / (total - 1) : 0
  const scene = useScene()
  const section = sectionName(Math.floor((num - 1) / PER_SECTION), useContext(AreaCtx))
  return (
    <div className="kd kf kf-unit">
      <KidsStyle />
      <ForestStyle />
      {/* Arka plan: Ömür'e mantarlı serinin fenerli orman sahnesi (haritayla aynı tema),
          Öztuğ'a okyanus (mevsim tarihe göre, gece/gündüz haritayla aynı). Sahne bilgisi yoksa eski resim. */}
      {!scene ? <SceneBg cls="kf-bg" />
        : scene.ocean ? <OceanScene season={scene.season} time={scene.night ? 'gece' : 'gunduz'} />
        : <UnitScene season={scene.season} time={scene.night ? 'gece' : 'gunduz'} weather={scene.weather} />}
      {/* Haritadaki gibi: gece gerçek evreli ay (dokununca kart), tablodan yağmur/kar */}
      <MoonCorner say={t => sayEn(t, 0.9)} back />
      <WeatherLayer />
      <OceanRain />
      <header className="kf-uhead">
        <button type="button" className="kf-uback" onClick={onBack} aria-label="Haritaya dön">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <div className="kf-utitle">
          <small>ÜNİTE {num} · {section.toLocaleUpperCase('tr')}</small>
          <div>
            <span className="kf-upet"><PetFigure m={m} fill={0.85} /></span>
            <span style={{ minWidth: 0 }}>
              <h1>{topic.title}</h1>
              <p>Merhaba {childName}! Hadi başlayalım.</p>
            </span>
          </div>
        </div>
        <div className="kf-uprog" aria-label={`İlerleme ${doneN} / ${total}`}>
          <span><strong>İlerleme</strong><b>{doneN} / {total}</b></span>
          <div className="kf-useg" aria-hidden="true">{inf.stops.map((k, i) => <i key={k} className={i < doneN ? 'on' : ''} />)}</div>
        </div>
        {onExit && <button type="button" className="kf-hb kf-uexit" onClick={onExit} aria-label="Çıkış" title="Çıkış">{EXIT_ICON}</button>}
      </header>

      <div className="kf-ubody">
        <section className="kf-trail" aria-label="Duraklar" style={{ '--fill': fill } as CSSProperties}>
          {inf.stops.map((k, i) => {
            const s = STOP[k]
            const done = inf.done.includes(k)
            const focus = k === inf.focus && inf.status === 'progress'
            const loading = topic[k].state !== 'ok'
            const tag = loading ? 'Hazırlanıyor' : done ? 'Tamamlandı' : focus ? 'Başla' : 'Aç'
            return (
              <div key={k} className={'kf-stop' + (done ? ' done' : focus ? ' focus' : '')}>
                <span className="kf-tdot" aria-hidden="true"><StopIcon k={k} /></span>
                <button type="button" className="kf-lcard" disabled={loading} onClick={() => onStart(k)}
                  aria-label={`${i + 1}. durak: ${s.label}${done ? ', bitti' : focus ? ', sıradaki' : ''}`}>
                  <span className="kf-lcopy"><strong>{i + 1}. {ROW[k].t}<em className={'kf-pill p-' + k}>{ROW[k].pill}</em></strong><small>{ROW[k].sub}</small></span>
                  {loading || done || focus ? <span className="kf-ltag">{tag}</span> : <span className="kf-chev" aria-hidden="true">›</span>}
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
            <p className="kf-bub">{m.my} seninle öğrenmeye hazır!</p>
            <div className="big"><PetFigure m={m} /></div>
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
// YUVA (3B, 1 Aralık): Figma Make'teki "Yuvam" – ormanın üstünde çerçeveli
// ağaç ev odası. 18 Aralık: Ömür'ün odası mantarlı serinin tarzında çizilmiş vektör
// oda (NestRoom.tsx; mevsim/gece, sallanan fener), arkası kart ekranlarının sahnesi
// (CardScene); eski resim (nest-forest.webp) 19 Aralık'ta silindi. 19 Aralık: Öztuğ da
// ormanda, odada Luna'nın yerinde Orka. Kazanılan
// eşyalar odadaki SABİT YERLERE dizilir (1. eşya 1. yere…); kazanılmamış yer
// boş durur (gri/soluk hâl yok). Eşyaya dokununca İngilizce adı söylenir ve
// kısa süre 🔊 etiketiyle görünür (ezber/soru yok). Kedi kilimin ortasında,
// boyu maskot tablosundan. Öztuğ: deniz kabuğu evinin içi resmi gelene kadar
// sualtı zemini YER TUTUCU.
// ═══════════════════════════════════════════════════════════════════════════
// Odadaki eşya yerleri: [% x (orta), % y (eşyanın oturduğu çizgi), % genişlik]
const NEST_SLOTS: [number, number, number][] = [
  [42, 34.5, 8], [77, 82, 10], [84, 28.5, 7.5], [23, 82, 10], [58, 34.5, 8],
  [84, 42.5, 7.5], [11, 70, 9], [67, 93, 10], [33, 94, 10], [92, 90, 9],
]
// Türkçe -nın/-nin/-nun/-nün (Luna → Luna'nın)
function genitive(name: string): string {
  const low = name.toLocaleLowerCase('tr')
  const vow = low.match(/[aeıioöuü](?=[^aeıioöuü]*$)/)?.[0] ?? 'a'
  const suf = 'aı'.includes(vow) ? 'ın' : 'ei'.includes(vow) ? 'in' : 'ou'.includes(vow) ? 'un' : 'ün'
  return `${name}'${/[aeıioöuü]$/.test(low) ? 'n' : ''}${suf}`
}
const NEST_CSS = `
.kn{position:relative;min-height:100dvh;overflow:hidden;font-family:'Nunito',system-ui,sans-serif;color:#26304a}
.kn-head{position:relative;z-index:3;display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:16px;width:min(calc(100% - 40px),1200px);margin:0 auto;padding-top:14px}
.kn-title{display:flex;align-items:center;gap:10px;color:#fffaf0;text-shadow:0 2px 3px rgba(10,35,22,.75),0 0 14px rgba(10,35,22,.55);min-width:0}
.kn-ticon{display:grid;place-items:center;flex:none;width:56px;height:56px;border:2px solid rgba(255,255,255,.82);border-radius:17px;color:#5d432d;background:rgba(255,250,232,.95);box-shadow:0 7px 18px rgba(28,57,37,.2)}
.kn-title small{display:block;color:#ffe7a6;font-size:11px;font-weight:800;letter-spacing:.12em}
.kn-title h1{margin:0;font:600 clamp(30px,4vw,42px)/1 'Fredoka',sans-serif}
.kn-count{display:flex;align-items:center;gap:7px;padding:9px 14px 7px;border:2px solid rgba(255,255,255,.72);border-radius:18px;background:#fffaf0;box-shadow:0 8px 20px rgba(58,39,25,.16);white-space:nowrap}
.kn-count strong{font:600 23px/1 'Fredoka',sans-serif}.kn-count span{color:#5d6782;font-size:11px;font-weight:800}
.kn-count img{width:22px;height:22px}
.kn-stage{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;padding:12px 20px 18px}
.kn-room{position:relative;width:min(100%,1200px,calc((100dvh - 118px) * 1.5));aspect-ratio:3/2;border:7px solid rgba(104,68,40,.94);border-radius:40px;overflow:hidden;background:#c98d52 center/cover no-repeat;box-shadow:0 0 0 3px rgba(239,203,140,.72),0 22px 55px rgba(42,30,21,.4)}
.kn-hint{position:absolute;z-index:2;pointer-events:none;top:6%;left:50%;max-width:min(46%,420px);padding:10px 18px 8px;border:2px solid rgba(100,64,37,.14);border-radius:18px;background:#fff8e5;color:#5f4939;box-shadow:0 8px 18px rgba(70,39,20,.15);font-size:clamp(12px,1.25vw,15px);font-weight:700;text-align:center;transform:translateX(-50%) rotate(-1deg)}
.kn-hint b{display:block}
.kn-hint.out{display:none}
.kn-item{position:absolute;z-index:3;padding:0;border:0;background:none;cursor:pointer;transform:translate(-50%,-100%);transition:transform .18s,filter .18s}
.kn-item img{display:block;width:100%;filter:drop-shadow(0 6px 4px rgba(60,38,24,.28))}
.kn-item.sel{z-index:6;transform:translate(-50%,-100%) translateY(-6px) scale(1.06)}
@media (hover:hover){.kn-item:hover{transform:translate(-50%,-100%) translateY(-4px)}}
.kn-n{position:absolute;right:-6px;top:-6px;padding:1px 7px;border-radius:99px;background:#795037;color:#fff8e7;font:700 12px 'Nunito',sans-serif}
.kn-lbl{position:absolute;z-index:7;left:50%;top:calc(100% + 4px);display:flex;align-items:center;gap:6px;width:max-content;padding:7px 12px 6px;border:2px solid #e8d7b9;border-radius:99px;background:#fffaf0;color:var(--kc,#2f3b5c);font:600 clamp(13px,1.3vw,16px)/1 'Fredoka',sans-serif;box-shadow:0 7px 15px rgba(68,42,25,.2);transform:translateX(-50%);white-space:nowrap}
.kn-cat{position:absolute;z-index:4;left:50%;bottom:6%;display:flex;flex-direction:column;align-items:center;transform:translateX(-50%)}
.kn-cname{margin-top:-6px;padding:6px 15px 5px;border-radius:99px;background:#795037;color:#fff8e7;font:600 15px/1 'Fredoka',sans-serif;white-space:nowrap}
.kn-cname small{display:block;margin-top:2px;font:700 10px 'Nunito',sans-serif;opacity:.8;text-align:center}
.kn-guest{position:absolute;z-index:3;left:8%;bottom:8%;width:8%}
.kn-guest img{width:100%}
/* vektör oda: çerçeve yok, gövde sahnenin üstünde ekranın altına oturur; tacı yukarı taşar */
.kn.orman{display:flex;flex-direction:column}
.kn-room.orman{border:0;border-radius:0;background:none;box-shadow:none;overflow:visible}
.kn-room .nr{position:absolute;inset:0;width:100%;height:100%;display:block;z-index:0}
/* vektör odada yönlendirme yazısı odanın içinde değil, kısa bildirim olarak (.kn-tip) */
.kn.orman .kn-room .kn-hint{display:none}
.kn-room.orman .kn-guest{left:27%;bottom:27%;width:6.5%;z-index:2}
/* vektör odada kedinin kutusu ayak çizgisinde biter (kilimin ortası); ad etiketi altına taşar */
.kn-room.orman .kn-cat .kn-cname{position:absolute;top:100%;left:50%;margin-top:-4px;transform:translateX(-50%)}
.kn-item.front{z-index:5}

/* dış görünüş (18 Ara gece): sahne ve ağaç ev birlikte bir "kamera" katmanında; kapıya dokununca
   kamera odanın ortasına yaklaşır (konum ve ölçek NestPage'de, useNestCam). Oda kameranın dışında,
   ekranın üstünde, yaklaşma bitince belirir. */
.kn-cam{position:fixed;inset:0;z-index:0;overflow:hidden;transition:transform .9s cubic-bezier(.45,0,.2,1)}
.kn-out{position:absolute;z-index:3;margin:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
.kn-out>svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.kn-out.ic{cursor:default}
.kn-out .kn-cat-dis{z-index:4}
.kn-room.orman.kn-in{position:fixed;z-index:2;animation:knIn .45s .8s both}
@keyframes knIn{from{opacity:0;transform:scale(.96)}to{opacity:1;transform:none}}
/* yönlendirme yazısı: kısa bildirim, birkaç saniye görünür ve kaybolur; dokununca da kapanır */
.kn-tip{position:fixed;z-index:8;top:84px;left:50%;width:max-content;max-width:min(92vw,460px);margin:0;padding:10px 18px 8px;border:2px solid rgba(100,64,37,.14);border-radius:18px;background:#fff8e5;color:#5f4939;box-shadow:0 8px 18px rgba(70,39,20,.18);font-size:15px;font-weight:700;text-align:center;cursor:pointer;transform:translateX(-50%) rotate(-1deg);animation:knTip 4s both}
.kn-tip b{display:block}
.kn-tip.ic{animation-delay:.9s}
@keyframes knTip{0%{opacity:0;margin-top:-8px}8%,85%{opacity:1;margin-top:0}100%{opacity:0}}
.kn-exit{position:fixed;z-index:20;left:14px;bottom:14px;display:flex;align-items:center;gap:8px;padding:6px 16px 6px 8px;border:2px solid rgba(255,255,255,.9);border-radius:20px;background:rgba(255,253,244,.95);color:#2f3b5c;box-shadow:0 10px 24px rgba(20,57,40,.25);font:600 17px/1 'Fredoka',sans-serif;cursor:pointer;animation:knIn .3s .8s both}
@media (max-width:640px){.kn-tip{top:70px;font-size:14px}.kn-exit{font-size:15px;padding:4px 12px 4px 6px}}
@media (prefers-reduced-motion:reduce){.kn-cam{transition:none}.kn-room.orman.kn-in,.kn-tip,.kn-exit{animation:none}}
.kn-title small{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
@media (max-width:640px){.kn-head{gap:8px;width:calc(100% - 20px)}.kn-title h1{font-size:28px}.kn-count{padding:6px 9px 5px;gap:4px}.kn-count strong{font-size:18px}.kn-count span{display:none}.kn-count img{width:18px;height:18px}.kn-ticon{width:46px;height:46px}.kn-ticon svg{width:34px;height:34px}.kn-stage{padding:10px 10px 16px}.kn-room{border-width:5px;border-radius:24px}.kn-room .kn-hint{display:none}.kn-hint.out{display:block;position:static;max-width:none;margin:0 auto 10px;transform:none}.kn-cname{font-size:13px}}
`
// Yuva simgesi (haritadaki "Yuvam" düğmesi ve yuva sayfasının başlığı): Luna'nın ağaç evinin dış
// çizimi (agac-ev-dis.svg, çizim sohbeti), küçük resim olarak (18 Ara gece).
export function TreeHouseIcon({ size = 43 }: { size?: number }) {
  return <img src="/kids/agac-ev-ikon.webp" width={size} height={size} alt="" aria-hidden="true" draggable={false} style={{ display: 'block', objectFit: 'contain' }} />
}
// Yuvanın yerleşimi (18 Ara gece, Hatice'nin iki örnek görselinden ölçüldü):
// - Yatay ekranda sahnenin tamamı yükseklikçe görünür (UnitScene wide), ağaç ev sahneye göre
//   konur: sahne yüksekliğinin %77'si boyunda (yandaki ağaçlar kadar), kökleri %85,4'te zemine
//   basar, kapısı sahnenin x 251'inde. Ağaç ev: dış çizim, viewBox −40 −20 696 923, zemin y 903.
// - Dik telefonda sahne kırpılır; ağaç evin boyunu ekranın eni belirler, ortada durur.
// - Oda dış çizimin üstünde: eni 321 birim, ortası x 306, alt kenarı balkonun üstü (y 670).
// - Kapıya dokununca kamera yaklaşır (telefonda 2,1 kat; yatay ekranda oda ekran yüksekliğinin
//   ~%64'ü olacak kadar, en az 2,1); odanın ortası ekranın ortasına (başlığın altına) gelir.
const TH_VB = { x: -40, y: -20, w: 696, h: 923, ground: 903 }
const NEST_ROOM_ON_TREE = { cx: 306, bottom: 670, w: 321 }
const NEST_ZOOM = 2.1
function nestCam() {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800
  const H = Math.min(vh * 0.77, vw * TH_VB.h / TH_VB.w, 1500)
  const sc = H / TH_VB.h, ground = vh * 0.854
  // yatay: kapı sahnenin x 251'ine (sahne ortada, kenarı (vw − vh) / 2); dik: ortada
  const left = vw >= vh ? (vw - vh) / 2 + vh * 251 / 500 - (314.6 - TH_VB.x) * sc : (vw - TH_VB.w * sc) / 2
  const rw = NEST_ROOM_ON_TREE.w * sc, rh = rw * ROOM_VIEW.h / ROOM_VIEW.w
  const fx = left + (NEST_ROOM_ON_TREE.cx - TH_VB.x) * sc
  const fy = ground - (TH_VB.ground - NEST_ROOM_ON_TREE.bottom) * sc - rh / 2
  // yatay ekranda oda büyük açılır (ekran yüksekliğinin ~%64'ü), en az 2,1 kat; ekrana sığar
  const z = Math.min(vw >= vh ? Math.max(NEST_ZOOM, vh * 0.64 / rh) : NEST_ZOOM, vw * 0.96 / rw)
  const zw = rw * z, zh = rh * z
  const cy = Math.max(vh / 2 + 10, (vw <= 640 ? 66 : 80) + zh / 2 + 12)
  return {
    tree: { left, top: ground - H, width: TH_VB.w * sc, height: H },
    fx, fy, z, tx: vw / 2 - fx, ty: cy - fy,
    room: { left: vw / 2 - zw / 2, top: cy - zh / 2, width: zw },
  }
}
function useNestCam() {
  const [c, setC] = useState(nestCam)
  useEffect(() => { const on = () => setC(nestCam()); addEventListener('resize', on); return () => removeEventListener('resize', on) }, [])
  return c
}
function NestPage({ m, life, counts, preview = false, onBack }: { m: Mascot; life: Life; counts: Counts; preview?: boolean; onBack: () => void }) {
  const rig = m.rig
  const luna = rig === 'luna'
  const [boxW, boxRef] = useBoxWidth<HTMLDivElement>()
  const [lPose, setLPose] = useState<string | undefined>(undefined)
  const [lJump, setLJump] = useState(0)
  const [lMeow, setLMeow] = useState(0)
  const rigCmd = (c: string) => {
    if (c === 'zipla' || c === 'sicra') { setLPose(undefined); setLJump(j => j + 1) }
    else if (c === 'miyav') { setLPose(undefined); lunaMeow(); setLMeow(n => n + 1) }
    else if (c === 'sevin') { setLPose(undefined); orkaSqueak(); setLMeow(n => n + 1) }
    else setLPose(c === 'otur' || c === 'on' ? undefined : c)
  }
  const area = useContext(AreaCtx)
  const ocean = useOcean()
  const scene = useScene()
  const view = useCardView()
  const room = !ocean && !!scene                                  // vektör oda (Ömür)
  const rv = ROOM_VIEW
  const slots: [number, number, number, number?][] = room ? NEST_ROOM_SLOTS : NEST_SLOTS
  const stage = stageOf(counts.trophies)
  const [guest] = useState(() => (Math.random() < 0.3 ? m.guests[Math.floor(Math.random() * m.guests.length)] : null))
  const [sel, setSel] = useState<number | null>(null)
  const timer = useRef(0)
  // 18 Ara gece (Hatice): yuva ağaç evin DIŞIYLA açılır (çizim sohbetinin dış çizimi, oranları
  // aynen, ünite sayfasının yollu fenerli sahnesinde, yandaki ağaçlar kadar uzun). Kapıya / eve
  // dokununca kapı açılır, kamera 2,1 kat yaklaşır (kapı arkadan kapanır) ve oda dış çizimin
  // ÜSTÜNDE belirir.
  // "Dışarı çık" kamerayı geri çeker.
  const [inside, setInside] = useState(!room)
  const [opening, setOpening] = useState(false)
  const cam = useNestCam()
  const enterTimer = useRef(0)
  useEffect(() => () => window.clearTimeout(enterTimer.current), [])
  const enter = () => {
    if (opening) return
    life.tap()
    setOpening(true)
    const still = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    enterTimer.current = window.setTimeout(() => setInside(true), still ? 0 : 380)
  }
  const exit = () => { window.clearTimeout(enterTimer.current); setInside(false); setOpening(false) }
  // yönlendirme yazısı: dışarıda ve içeri girince birer kez, birkaç saniye (dokununca kapanır)
  const [tip, setTip] = useState(true)
  useEffect(() => {
    setTip(true)
    const t = window.setTimeout(() => setTip(false), inside && room ? 4900 : 4000)
    return () => window.clearTimeout(t)
  }, [inside, room])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const owner = m.name ? genitive(m.name) : m.of
  // odanın genişliğine göre %; vektör odada eşyalar ve raflarla oranlı olsun diye daha küçük
  const catW = Math.round((room ? 15 : luna ? 24 : rig === 'orka' ? 22 : 20) * (m.nestScale ?? STAGE_SCALE[stage]))
  const hintText = counts.total > 0
    ? <>Kazandığın eşyalar burada seni bekliyor.<b>Adını duymak için birine dokun!</b></>
    : <>Henüz eşya yok.<b>Ünitenin bütün duraklarını bitir, {(m.name ?? m.label).trim()} için hediye kazan!</b></>
  const tap = (i: number, en?: string) => {
    life.tap()
    if (en) sayEn(en, 0.85)
    setSel(i)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setSel(s => (s === i ? null : s)), 2200)
  }
  // maskot (kilimde ya da dışarıda kapının yanında); boyu ve pozları aynı
  const catBox = (st: CSSProperties, cls = '') => (
    <div className={'kn-cat' + cls} style={st} ref={rig ? boxRef : undefined} onClick={e => e.stopPropagation()}>
            {rig
        ? (boxW > 0
          ? (luna
            ? <LunaLive m={m} life={life} size={Math.round(boxW / LUNA_RATIO)} pose={lPose as LunaPose | undefined} jump={lJump} meow={lMeow} rest big onTap={() => setLPose(undefined)} />
            : <OrkaLive m={m} life={life} size={Math.round(boxW / ORKA_RATIO)} pose={lPose as OrkaPose | undefined} jump={lJump} hop={lMeow} rest big onTap={() => setLPose(undefined)} />)
          : <div style={{ width: '100%', aspectRatio: String(luna ? LUNA_RATIO : ORKA_RATIO) }} />)
        : <MascotBtn m={m} life={life} style={{ width: '100%' }} big />}
      <span className="kn-cname">{m.name ?? m.label}{m.stageName && <small>{m.stageName}</small>}</span>
    </div>
  )
  // oda (Ömür: ağacın ortasında üst katman; Öztuğ: eskisi gibi sayfada)
  const roomEl = (
        <div className={'kn-room' + (room ? ' orman kn-in' : '')} style={room ? { aspectRatio: `${rv.w} / ${rv.h}`, left: cam.room.left, top: cam.room.top, width: cam.room.width } : (ocean ? { backgroundImage: `url(${OCEAN_IMG})`, backgroundPosition: 'center 20%' } : {})}>
          {room && scene && <NestRoom season={scene.season} night={scene.night} />}
          <p className="kn-hint">{hintText}</p>
          {m.rewards.map((r, ri) => {
            const n = counts.per[ri] ?? 0
            if (n === 0) return null
            const [x, y, w, front] = slots[ri % slots.length]
            return (
              <button key={ri} type="button" className={'kn-item' + (sel === ri ? ' sel' : '') + (front ? ' front' : '')} style={room ? { left: `${roomX(x, rv)}%`, top: `${roomY(y, rv)}%`, width: `${roomW(w, rv)}%` } : { left: `${x}%`, top: `${y}%`, width: `${w}%` }}
                onClick={() => tap(ri, r.en)} aria-label={`${r.name}${r.en ? ` – ${r.en}` : ''}`}>
                <img className={sel === ri ? 'kd-hop' : undefined} src={IMG(r.img)} alt="" draggable={false} />
                {n > 1 && <span className="kn-n">×{n}</span>}
                {sel === ri && <span className="kn-lbl">{KS_SPK}{r.en || r.name}</span>}
              </button>
            )
          })}
          {guest && <div className="kn-guest kd-fade" style={room ? { animationDelay: '1.2s', left: `${roomX(27, rv)}%`, bottom: `${100 - roomY(73, rv)}%`, width: `${roomW(6.5, rv)}%` } : { animationDelay: '1.2s' }}><img className="kd-bob" src={IMG(guest.img)} alt={guest.name} /></div>}
          {inside && catBox(room ? { width: `${roomW(catW, rv)}%`, left: `${roomX(NEST_ROOM_SEAT.x, rv)}%`, bottom: `${100 - roomY(NEST_ROOM_SEAT.y, rv)}%` } : { width: `${catW}%` })}
        </div>
  )
  return (
    <div className={'kd kf kn' + (room ? ' orman' : '') + (room && !inside ? ' dis' : '') + (room && inside ? ' ic' : '')}>
      <KidsStyle />
      <ForestStyle />
      <style>{themedCss(NEST_CSS, area)}</style>
      {room && scene ? (
        <div className="kn-cam" style={{ transformOrigin: `${cam.fx}px ${cam.fy}px`, transform: inside ? `translate(${cam.tx}px, ${cam.ty}px) scale(${cam.z})` : 'none' }}>
          <UnitScene season={scene.season} time={scene.night ? 'gece' : 'gunduz'} cls="kf-bg" wide />
          <div className={'kn-out' + (inside ? ' ic' : '')} style={cam.tree} role={inside ? undefined : 'button'} tabIndex={inside ? -1 : 0} aria-label={inside ? undefined : 'Ağaç evin içine gir'}
            onClick={inside ? undefined : enter} onKeyDown={inside ? undefined : e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); enter() } }}>
            <TreeHouseOutside season={scene.season} night={scene.night} opening={opening && !inside} />
            {!inside && catBox({ width: '18%', left: '80%', bottom: '3%' }, ' kn-cat-dis')}
          </div>
        </div>
      ) : <SceneBg cls="kf-bg" forceDay />}
      <header className="kn-head">
        <button type="button" className="kf-uback" onClick={onBack} aria-label="Haritaya dön">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
        </button>
        <div className="kn-title">
          <span className="kn-ticon"><TreeHouseIcon /></span>
          <span style={{ minWidth: 0 }}><small>{owner.toLocaleUpperCase('tr')} {ocean ? 'DENİZ EVİ' : 'AĞAÇ EVİ'}</small><h1>Yuvam</h1></span>
        </div>
        <span style={{ display: 'flex', gap: 8 }}>
          {counts.trophies > 0 && <span className="kn-count" aria-label={`${counts.trophies} kupa`}><img src={IMG('trophy')} alt="" /><strong>{counts.trophies}</strong></span>}
          <span className="kn-count" aria-label={`${counts.total} eşya`}><HeartIcon on /><strong>{counts.total}</strong><span>eşya</span></span>
        </span>
      </header>
      {room && scene ? (<>
        {inside && roomEl}
        {tip && <p key={inside ? 'ic' : 'dis'} className={'kn-tip' + (inside ? ' ic' : '')} onClick={() => setTip(false)}>
          {inside ? hintText : <>{(m.name ?? m.label).trim()} burada yaşıyor.<b>Kapıya dokun, içeri gir!</b></>}
        </p>}
        {inside && (
          <button type="button" className="kn-exit" onClick={exit}>
            <TreeHouseIcon size={30} /><span>Dışarı çık</span>
          </button>
        )}
      </>) : (
      <div className="kn-stage">
        <p className="kn-hint out">{hintText}</p>
        {roomEl}
      </div>
      )}
      <RigPreviewBar on={preview && !!rig} name={luna ? 'Luna' : 'Orka'} onCmd={rigCmd} style={{ bottom: 10 }}
        active={lPose ?? (luna ? 'otur' : 'on')}
        items={luna
          ? [{ k: 'otur', label: 'Otur', state: true }, { k: 'zipla', label: 'Zıpla' }, { k: 'miyav', label: 'Miyav' }, { k: 'uzan', label: 'Uzan', state: true }, { k: 'uyu', label: 'Uyu', state: true }]
          : [{ k: 'on', label: 'Süzül', state: true }, { k: 'sevin', label: 'Sevin' }, { k: 'sicra', label: 'Sıçra' }, { k: 'uyu', label: 'Uyu', state: true }]} />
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
          <button className="kd-gift" onClick={() => { setOpen(true); setBurst(Date.now()); if (r.en) window.setTimeout(() => sayEn(r.en as string, 0.85), 700) }} aria-label="Sürpriz kutusunu aç" style={{ position: 'relative', background: 'none', border: 'none', padding: 0, cursor: 'pointer' }}>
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
          {r.en && (
            <button type="button" onClick={() => sayEn(r.en as string, 0.85)} aria-label={`Dinle: ${r.en}`} className="kd-f"
              style={{ position: 'relative', display: 'inline-flex', alignItems: 'center', gap: 8, padding: '8px 18px', borderRadius: 999, border: 'none', background: 'rgba(255,255,255,.9)', color: theme.accent, fontSize: 22, cursor: 'pointer' }}>🔊 {r.en}</button>
          )}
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
        {m.rig === 'luna'
          ? <span className="kd-popin" style={{ display: 'block', animationDelay: '.25s', marginRight: 8 }}><LunaCheer m={m} size={150} /></span>
          : m.rig === 'orka'
          ? <span className="kd-popin" style={{ display: 'block', animationDelay: '.25s', marginRight: 8 }}><OrkaCheer m={m} size={160} /></span>
          : <img className="kd-popin" src={IMG(m.happy)} alt="" style={{ width: 96, height: 96, animationDelay: '.25s' }} />}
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
// ═══════════════════════════════════════════════════════════════════════════
// DURAK EKRANLARI – yeni orman görünümü (Paket 2, 1 Aralık)
// Mockup'taki onaylı düzen: arka planda NET orman (bant ve koyu katman yok),
// üstte geri + durak adı + Haritaya dön + adım sayacı; geniş ekranda sabit
// yükseklik (iki kart aynı boy, alt düğmeler kartın dibinde, yalnızca kartın
// içi kayar); telefonda kartlar alt alta. Kırmızı yok: yanlış = turuncu.
// ═══════════════════════════════════════════════════════════════════════════
const KS_CSS = `
.ks{position:relative;min-height:100dvh;color:#26304a;font-family:'Nunito',system-ui,sans-serif}
.ks-bg{position:fixed;inset:0;z-index:0;background:center 22%/cover no-repeat}
.ks>*:not(.ks-bg){position:relative;z-index:1}
.ks-in{display:flex;flex-direction:column;min-height:100dvh;padding:20px 24px 24px}
.ks-head{display:grid;grid-template-columns:auto 1fr auto;align-items:center;gap:16px;width:min(100%,1260px);margin:0 auto 18px}
.ks-head>div{min-width:0;color:#fff;text-shadow:0 2px 3px rgba(10,35,22,.75),0 0 14px rgba(10,35,22,.6)}
.ks-head small{display:block;color:#ffe7a6;font-size:11px;font-weight:800;letter-spacing:.12em}
.ks-head h1{margin:0;font:600 clamp(28px,3.6vw,40px)/1.05 'Fredoka',sans-serif}
.ks-head p{margin:4px 0 0;font-size:14px;font-weight:800}
.ks-tag{display:inline-block;margin-top:6px;padding:3px 10px;border-radius:99px;background:rgba(255,253,244,.92);color:#8a5a0b;font-size:12px;font-weight:800;text-shadow:none;border:2px dashed #e8bf69}
.ks-back{display:grid;place-items:center;width:52px;height:52px;padding:0;border-radius:50%;color:#26304a;cursor:pointer;background:rgba(255,253,244,.7);-webkit-backdrop-filter:blur(12px) saturate(140%);backdrop-filter:blur(12px) saturate(140%);border:1px solid rgba(255,255,255,.8);box-shadow:0 10px 26px rgba(15,48,35,.16),inset 0 1px 0 rgba(255,255,255,.95)}
.ks-hr{display:flex;align-items:center;gap:8px}
.ks-step{min-width:132px;padding:9px 13px 10px;border-radius:16px;color:#26304a;white-space:nowrap;background:rgba(255,253,244,.7);-webkit-backdrop-filter:blur(12px) saturate(140%);backdrop-filter:blur(12px) saturate(140%);border:1px solid rgba(255,255,255,.8);box-shadow:0 10px 26px rgba(15,48,35,.16),inset 0 1px 0 rgba(255,255,255,.95)}
.ks-step>span{display:flex;align-items:baseline;justify-content:space-between;gap:10px}
.ks-step strong{font-size:12px;font-weight:800}.ks-step b{font:600 19px 'Fredoka',sans-serif}
.ks-step .kf-useg{display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:4px;margin-top:6px}
.ks-step .kf-useg i{height:7px;border-radius:99px;background:#ece4da}
.ks-step .kf-useg i.on{background:linear-gradient(90deg,#ffd75e,#fec031);box-shadow:0 2px 7px rgba(63,154,99,.35)}
.ks-step .kf-useg i.cur{background:#edb84a;box-shadow:0 0 0 2px rgba(237,184,74,.3)}
.ks-lay{display:grid;grid-template-columns:minmax(0,.82fr) minmax(0,1.18fr);gap:24px;width:min(100%,1260px);margin:0 auto;flex:1;min-height:0}
.ks-scene{position:relative;min-height:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:6px;padding:22px 20px 34px}
.ks-scene::before{content:"";position:absolute;z-index:1;left:50%;bottom:30px;width:170px;height:22px;border-radius:50%;background:rgba(0,0,0,.18);filter:blur(6px);transform:translateX(-50%)}
.ks-pet{position:relative;z-index:3;width:230px;height:230px;filter:drop-shadow(0 12px 10px rgba(20,30,40,.25))}
.ks-pet img{width:100%;height:100%;object-fit:contain}
.ks-scene.kutuk::before{display:none}
.ks-log-c{display:none;position:absolute;z-index:2;left:0;bottom:0;width:170px;height:87px;pointer-events:none}.ks-log{display:block;width:100%;height:100%;overflow:visible}
.ks-cap{position:relative;z-index:5;order:-1;max-width:min(100%,340px);margin:0 0 10px;padding:11px 18px 12px;border:1px solid rgba(237,184,74,.5);border-radius:18px;color:#26304a;background:rgba(255,255,255,.97);text-align:center;box-shadow:0 8px 20px rgba(120,80,20,.14)}
.ks-cap::after{content:"";position:absolute;left:50%;bottom:-7px;width:13px;height:13px;background:#fff;border-right:1px solid rgba(237,184,74,.5);border-bottom:1px solid rgba(237,184,74,.5);transform:translateX(-50%) rotate(45deg)}
.ks-cap small{display:block;color:#b7791f;font-size:10px;font-weight:800;letter-spacing:.11em}
.ks-cap strong{display:block;margin-top:2px;font:600 20px/1.2 'Fredoka',sans-serif}
/* içerik kartı: gerçek buzlu cam (yarı şeffaf beyaz + güçlü bulanıklık + üst kenarda parlak çizgi);
   çocuğun okuduğu/dokunduğu iç parçalar dolu beyaz */
.ks-work{display:flex;flex-direction:column;min-height:0;overflow:hidden;padding:24px 28px 20px;border-radius:30px;background:linear-gradient(160deg,rgba(255,255,255,.72),rgba(255,255,255,.5));-webkit-backdrop-filter:blur(24px) saturate(160%);backdrop-filter:blur(24px) saturate(160%);border:1px solid rgba(255,255,255,.75);box-shadow:inset 0 1px 0 rgba(255,255,255,.95),inset 0 0 0 1px rgba(255,255,255,.2),0 24px 50px -14px rgba(15,25,40,.45)}
.ks-body{flex:1;min-height:0;overflow:auto;scrollbar-width:thin;padding-right:4px}
.ks-foot{display:flex;align-items:center;gap:12px;padding-top:14px;margin-top:10px;border-top:1px solid rgba(236,228,218,.9)}
.ks-fb{flex:1;font-size:14px;font-weight:800;color:#5d6782}
.ks-fb.ok{color:#23784a}.ks-fb.no{color:#b3602a}
.ks-btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:50px;padding:0 20px;border:0;border-radius:16px;background:#2f3b5c;color:#fff;box-shadow:0 4px 0 #161d31,0 10px 18px -6px rgba(22,29,49,.4);font:800 16px 'Nunito',sans-serif;cursor:pointer;margin-left:auto;transition:transform .1s,box-shadow .1s}
.ks-btn:active:not(:disabled){transform:translateY(3px);box-shadow:0 1px 0 #161d31}
.ks-btn:disabled{color:#8b93a7;background:#ece4da;box-shadow:none;cursor:default}
.ks-btn.fin{background:#2f9a5f;box-shadow:0 4px 0 #1f7445,0 10px 18px -6px rgba(31,116,69,.45)}
.ks-sbtn{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-height:50px;padding:0 16px;border:2px solid #ece4da;border-radius:15px;background:#fff;color:var(--kc,#2f3b5c);font:800 15px 'Nunito',sans-serif;cursor:pointer}
.ks-sbtn:disabled{opacity:.4;cursor:default}
.ks-ghost{min-height:50px;padding:0 16px;border:2px solid #e3d6f2;border-radius:15px;background:#fff;color:#6b3fa0;font:800 15px 'Nunito',sans-serif;cursor:pointer}
.ks-intro{display:flex;align-items:center;gap:13px;padding-bottom:16px;border-bottom:1px solid #ece4da}
.ks-num{display:grid;place-items:center;flex:0 0 42px;width:42px;height:42px;border-radius:14px;color:#fff;background:var(--kc,var(--kc,#2f3b5c));font:600 20px 'Fredoka',sans-serif}
.ks-intro small{color:#b7791f;font-size:10px;font-weight:800;letter-spacing:.12em}
.ks-intro h2{margin:0;font:600 clamp(21px,2.2vw,28px)/1.15 'Fredoka',sans-serif}
.ks-dots{margin-left:auto;display:flex;flex-wrap:wrap;gap:6px;justify-content:flex-end;max-width:45%}
.ks-dots i{width:8px;height:8px;border-radius:50%;background:#ece4da}.ks-dots i.on{background:#edb84a}.ks-dots i.past{background:var(--kc,#2f3b5c)}
.ks-stars{margin-left:auto;padding:6px 12px 5px;border-radius:99px;background:#fff6d8;color:#8a6a1e;font-weight:800;font-size:14px;white-space:nowrap}
.ks-dots2{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px}
.ks-dots2 i{width:8px;height:8px;border-radius:50%;background:#ece4da}.ks-dots2 i.on{background:#edb84a}.ks-dots2 i.past{background:var(--kc,#2f3b5c)}
.ks-say{display:inline-grid;place-items:center;flex:none;width:32px;height:32px;padding:0;border:1px solid #ece4da;border-radius:50%;background:#fff;color:var(--kc,#2f3b5c);cursor:pointer;vertical-align:middle}
.ks-say.on{background:var(--kc,#2f3b5c);color:#fff}
.ks-acc{color:#c0622f;font-weight:700}
.ks-small{font-size:13px;color:#5d6782;font-weight:700}
/* Grammar */
.ks-rrow{display:flex;flex-wrap:wrap;align-items:flex-start;gap:8px;margin-top:16px}
.ks-rgrp{display:flex;align-items:flex-start;gap:8px}
.ks-slash{padding:9px 4px 0;color:#8b93a7;font:500 28px 'Fredoka',sans-serif}
.ks-piece{display:flex;flex-direction:column;align-items:center;gap:4px}
.ks-piece b{padding:11px 15px 9px;border-radius:13px;font:600 clamp(17px,1.7vw,22px) 'Fredoka',sans-serif;text-align:center;white-space:nowrap}
.ks-piece span{color:#8b93a7;font-size:11px;font-weight:800}
.p-s b{color:#5d6782;background:#dff0d8}.p-v b{color:#8b5e24;background:#fff0be}.p-o b{color:#476681;background:#dcecf4}.p-q b{color:#7463a8;background:#ece6fa}
.ks-exs{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:16px 22px;margin-top:16px}
.ks-exs.qa{grid-template-columns:1fr}
.ks-exbr{grid-column:1/-1;height:0}
.ks-ex{display:flex;align-items:flex-start;gap:8px}
.ks-ex>div{min-width:0}
.ks-ex .en{font:500 19px/1.3 'Fredoka',sans-serif;color:#26304a}
.ks-ex .tr{font-size:13px;font-weight:600;font-style:italic;color:#8b93a7;margin-top:4px;padding-left:9px;border-left:2px solid #ece4da}
.ks-ex .an{display:flex;flex-wrap:wrap;gap:8px;margin-top:9px;font:500 17px 'Fredoka',sans-serif;color:#23784a}
.ks-ex .an>span{display:inline-flex;align-items:center;padding:3px 12px 3px 4px;border-radius:999px;background:#fff;border:1px solid #ece4da}
.ks-seg{display:inline-flex;align-items:center;gap:6px}
.ks-p{margin:12px 0 0;font-size:17px;font-weight:700;line-height:1.5}
.ks-tip{display:flex;align-items:flex-start;gap:12px;margin-top:14px;padding:12px 14px;border-radius:16px;color:#5d6782;background:#f4f2db;font-size:15px;font-weight:700;line-height:1.45}
.ks-tip>span{flex:none;margin-top:1px;padding:5px 9px 4px;border-radius:99px;color:#fff;background:#9b823e;font-size:10px;font-weight:800;letter-spacing:.05em}
.ks-tip.warn{background:#fdeede;color:#7a4b2a}.ks-tip.warn>span{background:#d07a43}
.ks-tip s{color:#a86a47}
.ks-tip p{margin:0}.ks-tip p+p{margin-top:4px}
.ks-q{margin-top:16px;padding-top:14px;border-top:1px dashed #ece4da}
.ks-q h3{margin:0;color:#5d6782;font-size:12px;font-weight:800;letter-spacing:.06em}
.ks-q p{margin:6px 0 0;font:500 24px 'Fredoka',sans-serif}
.ks-q p b{color:#b58631}
.ks-opts{display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:10px;margin-top:12px}
.ks-opts button{min-height:52px;padding:10px 12px 8px;border:1px solid #ece4da;border-radius:13px;background:#fff;color:#26304a;font:500 18px 'Fredoka',sans-serif;box-shadow:0 4px 10px rgba(49,79,53,.06);cursor:pointer}
.ks-opts button.sel,.ks-big button.sel{border-color:#2f3b5c;background:#eef1f8;box-shadow:0 0 0 2px rgba(47,59,92,.12)}
.ks-opts button.ok,.ks-big button.ok{border-color:#3f9a63;background:#e2f5e8;color:#1f6b42}
.ks-opts button.no,.ks-big button.no{border-color:#f0a46c;background:#fff3e8;color:#9a4f1e;animation:ksshake .35s}
.ks-opts button.bad{border-color:#d9534f;background:#fdecea;color:#b3261e;animation:ksshake .35s}
.ks-fb.bad{color:#c0392b}
@keyframes ksshake{25%{transform:translateX(-4px)}75%{transform:translateX(4px)}}
.ks-hcard{margin-top:24px;padding:26px 24px;border-radius:24px;background:color-mix(in srgb,var(--kc,#2f3b5c) 6%,#fff);border:2px solid color-mix(in srgb,var(--kc,#2f3b5c) 26%,#fff);text-align:center}
.ks-hcard h2{margin:0;font:600 clamp(30px,3.4vw,42px)/1.1 'Fredoka',sans-serif;color:var(--kc,#2f3b5c)}
.ks-hcard p{margin:8px 0 0;color:#5d6782;font-weight:800;font-size:17px}
.ks-ncard{margin-top:24px;padding:24px;border-radius:24px;background:#fff7d6;border:2px solid #f2d27a;color:#6b4a14;text-align:center}
.ks-ncard>b{display:block;font-size:52px;line-height:1}.ks-ncard h2{margin:6px 0 0;font:600 28px 'Fredoka',sans-serif}.ks-ncard p{margin:8px 0 0;font-weight:700;font-size:17px;line-height:1.6}
.ks-img{width:100%;max-height:260px;object-fit:cover;border-radius:18px;margin-top:12px;display:block}
/* Sahne */
.ks-stage{position:relative;display:flex;flex-direction:column;align-items:center;gap:14px;width:min(100%,920px);margin:0 auto;padding:28px 24px 34px;overflow:hidden;border-radius:34px;background:rgba(255,253,244,.7);-webkit-backdrop-filter:blur(12px) saturate(140%);backdrop-filter:blur(12px) saturate(140%);border:1px solid rgba(255,255,255,.8);box-shadow:0 10px 26px rgba(15,48,35,.16),inset 0 1px 0 rgba(255,255,255,.95);background:radial-gradient(circle at 50% 30%,rgba(255,244,182,.6),transparent 30%),rgba(255,253,246,.88);text-align:center}
.ks-stage>*{position:relative;z-index:1}
.ks-spic{position:relative;display:grid;place-items:center;width:250px;height:250px}
.ks-spic .glow{position:absolute;inset:0;border:2px dashed rgba(78,126,78,.38);border-radius:50%;background:radial-gradient(circle,rgba(255,244,182,.75),transparent 62%)}
.ks-spic>img{position:relative;width:180px;height:180px;object-fit:contain;filter:drop-shadow(0 15px 10px rgba(62,89,52,.2))}
.ks-kw{position:absolute;left:50%;bottom:6px;transform:translateX(-50%);display:inline-flex;align-items:center;gap:6px;padding:6px 14px 5px 10px;border:2px solid #fff;border-radius:99px;background:#edb84a;color:#4a3208;font:600 18px 'Fredoka',sans-serif;box-shadow:0 6px 14px rgba(60,40,10,.25);cursor:pointer;white-space:nowrap}
.ks-kw.in{position:static;transform:none}
.ks-kwx{color:#c0622f}
.ks-who{padding:6px 16px 5px;border-radius:99px;color:#fff;background:var(--kc,#2f3b5c);font-size:13px;font-weight:800;letter-spacing:.05em}
.ks-en{margin:0;font:600 clamp(28px,4vw,48px)/1.1 'Fredoka',sans-serif;color:#26304a;text-wrap:balance}
.ks-tr{margin:-4px 0 0;color:#5d6782;font-size:18px;font-weight:700}
.ks-btns{display:flex;flex-wrap:wrap;justify-content:center;gap:12px;margin-top:6px}
.ks-btns .ks-btn{margin-left:0;box-shadow:0 0 0 5px rgba(237,184,74,.35),0 10px 20px rgba(20,60,40,.25)}
.ks-ibtn{display:inline-grid;place-items:center;width:52px;height:52px;padding:0;border:2px solid #ece4da;border-radius:16px;background:#fff;color:var(--kc,#2f3b5c);font-size:24px;cursor:pointer}
.ks-ibtn:disabled{opacity:.4;cursor:default}
.ks-vid{position:relative;width:min(100%,640px);border-radius:22px;overflow:hidden;background:#000;border:4px solid #fff;box-shadow:0 14px 30px rgba(20,50,35,.28)}
.ks-vid video{display:block;width:100%;max-height:52vh;background:#000}
.ks-vph{display:grid;place-items:center;aspect-ratio:16/9;background:radial-gradient(circle at 50% 45%,#26304a,#26304a);color:#ece4da;font-weight:800}
.ks-vplay{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);display:grid;place-items:center;width:74px;height:74px;border:0;border-radius:50%;background:rgba(255,253,244,.94);color:var(--kc,#2f3b5c);box-shadow:0 8px 20px rgba(0,0,0,.3);cursor:pointer}
/* Sahne: sesle akan görseller + konuşma balonları */
.ks-scw{position:relative;width:min(100%,640px);max-height:52vh;border-radius:22px;overflow:hidden;background:#26304a;border:4px solid #fff;box-shadow:0 14px 30px rgba(20,50,35,.28);--head:'Baloo 2',system-ui,sans-serif;--ac:#1d7a57;--sun:#FFD95A}
.ks-simg{display:block;width:100%;height:100%;object-fit:contain}
.ks-smas{display:grid;place-items:center;width:100%;height:100%}
.ks-smas>img{width:58%;max-height:84%;object-fit:contain}
.ks-smas>span{position:relative;width:46%;height:76%}
.ks-sub{margin:2px 0 0;max-width:34ch;font-weight:800;font-size:clamp(17px,4.2vw,26px);line-height:1.3;color:#26304a}
/* Shadowing / Dictation / Drill / Çeviri */
.ks-player{display:flex;align-items:center;gap:14px;margin-top:16px;padding:12px 16px;border:1px solid #ece4da;border-radius:20px;background:#fff}
.ks-pbtn{display:grid;place-items:center;flex:none;width:54px;height:54px;padding:0;border:0;border-radius:50%;background:#2f3b5c;color:#fff;box-shadow:0 4px 0 #161d31,0 10px 18px -6px rgba(22,29,49,.4);cursor:pointer}
.ks-wave{flex:1;display:flex;align-items:center;justify-content:center;gap:4px;height:44px}
.ks-wave i{width:4px;border-radius:4px;background:#8fc1a3}
.ks-player.on .ks-wave i{animation:kswv .9s ease-in-out infinite}
@keyframes kswv{50%{transform:scaleY(.45)}}
.ks-slow{min-height:40px;padding:0 14px;border:2px solid #ece4da;border-radius:99px;background:#fff;color:var(--kc,#2f3b5c);font:800 14px 'Nunito',sans-serif;white-space:nowrap;cursor:pointer}
.ks-slow.on{background:var(--kc,#2f3b5c);border-color:var(--kc,#2f3b5c);color:#fff}
.ks-shw{display:flex;flex-wrap:wrap;justify-content:center;gap:6px 12px;margin:22px 0 4px;font:500 clamp(24px,2.6vw,34px)/1.25 'Fredoka',sans-serif;color:#26304a;text-align:center}
.ks-shw .ok{color:#23884f}.ks-shw .miss{color:#d9cfc3}
.ks-micwrap{display:flex;flex-direction:column;align-items:center;gap:8px;margin-top:12px;text-align:center}
.ks-mic{display:grid;place-items:center;width:86px;height:86px;padding:0;border:0;border-radius:50%;background:#e97855;color:#fff;box-shadow:0 0 0 7px rgba(233,120,85,.2),0 10px 20px rgba(150,60,30,.25);cursor:pointer}
.ks-mic.on{background:#c95b3b;animation:kspulse 1.1s ease-in-out infinite}
.ks-mic.sm{width:58px;height:58px;flex:none;box-shadow:0 0 0 5px rgba(233,120,85,.18)}
@keyframes kspulse{50%{box-shadow:0 0 0 16px rgba(233,120,85,.12),0 10px 20px rgba(150,60,30,.25)}}
.ks-micwrap h3{margin:0;font:600 21px 'Fredoka',sans-serif;color:#26304a}
.ks-micwrap h3.ok{color:#23784a}
.ks-micwrap p{margin:0;color:#5d6782;font-size:14px;font-weight:700}
.ks-heard{color:#5d6782;font-weight:800;font-size:17px}
.ks-orbwrap{display:flex;flex-direction:column;align-items:center;gap:10px;margin-top:18px}
.ks-orb{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;width:128px;height:128px;padding:0;border:0;border-radius:50%;background:var(--kc,#2f3b5c);color:#fff;font:800 12px 'Nunito',sans-serif;box-shadow:0 0 0 8px #f8f2ea,0 0 0 9px #d9cfc3,0 12px 24px rgba(30,70,50,.25);cursor:pointer}
.ks-orb.on{animation:kspulse2 1s ease-in-out infinite}
@keyframes kspulse2{50%{box-shadow:0 0 0 14px #f8f2ea,0 0 0 15px #d9cfc3,0 12px 24px rgba(30,70,50,.25)}}
.ks-lvup{margin-top:12px;padding:8px 12px;border-radius:12px;background:#fff7d6;color:#7a5a14;font-weight:800;font-size:14px;text-align:center}
.ks-gapline{display:flex;flex-wrap:wrap;align-items:baseline;justify-content:center;gap:8px;margin:20px 0 6px;font:500 clamp(24px,2.6vw,32px)/1.4 'Fredoka',sans-serif;color:#26304a}
.ks-gap{display:inline-flex;flex-direction:column;align-items:center}
.ks-gap input{padding:0 4px 2px;border:0;border-bottom:3px solid #9cc4a8;background:transparent;font:500 1em 'Fredoka',sans-serif;color:var(--kc,#2f3b5c);text-align:center;outline:none;border-radius:0}
.ks-gap input::placeholder{color:#d9cfc3}
.ks-gap input:focus{border-color:var(--kc,#2f3b5c)}
.ks-gap.no input{border-color:#f0a46c;color:#9a4f1e}.ks-gap.ok input{border-color:#3f9a63;color:#23784a}
.ks-gap small{font:800 14px 'Nunito',sans-serif;letter-spacing:.25em;color:#b3602a}
.ks-in1{width:100%;min-height:58px;padding:0 16px;border:3px solid #ece4da;border-radius:16px;background:#fff;font:500 22px 'Fredoka',sans-serif;color:#26304a;outline:none}
.ks-in1:focus{border-color:var(--kc,#2f3b5c)}.ks-in1.no{border-color:#f0a46c}.ks-in1.ok{border-color:#3f9a63;background:#f2fbf4}
.ks-inrow{display:flex;gap:10px;align-items:center}
.ks-lbl{display:block;margin-top:16px;margin-bottom:6px;color:#5d6782;font-size:13px;font-weight:800}
.ks-hint{display:flex;flex-wrap:wrap;gap:6px 10px;margin-top:8px;font:500 20px 'Fredoka',sans-serif}
.ks-hint .ok{color:#23884f}.ks-hint .h{color:#b3602a;letter-spacing:.12em}.ks-hint .m{color:#d9cfc3}
.ks-box{margin-top:12px;padding:12px 14px;border-radius:16px;font-weight:800;line-height:1.45}
.ks-box.no{background:#fff3e8;border:2px solid #f6c49c;color:#9a4f1e}
.ks-box.ok{background:#e6f6ec;border:2px solid #a8dcb9;color:#1f6b42}
.ks-box.ans{background:#fff7d6;border:2px solid #f2d27a;color:#6b4a14}
.ks-box.info{background:#f1f6fb;border:2px solid #c9dcec;color:#2f4f6b}
.ks-box.warn{background:#fef3c7;border:2px solid #fcd34d;color:#92400e;font-weight:700}
.ks-box b{font:600 20px 'Fredoka',sans-serif}
.ks-qcard{margin-top:16px;padding:18px 20px;border:1px solid rgba(236,228,218,.95);border-radius:20px;background:#fff}
.ks-qcard small{color:#b7791f;font-size:11px;font-weight:800;letter-spacing:.08em}
.ks-model{margin-top:8px;padding:8px 12px;border-radius:12px;background:#fff;color:#5d6782;font-weight:700}
.ks-model b{color:#26304a}
.ks-cue{margin-top:10px;font:600 clamp(24px,2.6vw,32px)/1.2 'Fredoka',sans-serif;color:#26304a}
.ks-cue b{color:#b58631}
.ks-qpic{display:block;width:120px;height:120px;object-fit:contain;margin:10px auto 0}
.ks-big{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:12px;margin-top:16px}
.ks-big button{min-height:90px;padding:10px;border:2px solid #ece4da;border-radius:20px;background:#fff;font:600 23px 'Fredoka',sans-serif;color:#26304a;box-shadow:0 6px 14px rgba(49,79,53,.06);cursor:pointer}
.ks-tog{display:inline-flex;gap:4px;margin-top:14px;padding:4px;border-radius:14px;background:#fff}
.ks-tog button{min-height:38px;padding:0 12px;border:0;border-radius:10px;background:transparent;color:#5d6782;font:800 14px 'Nunito',sans-serif;cursor:pointer}
.ks-tog button[aria-pressed=true]{background:#fff;color:var(--kc,#2f3b5c);box-shadow:0 2px 6px rgba(30,60,40,.12)}
.ks-line{display:flex;flex-wrap:wrap;gap:8px;min-height:64px;margin-top:16px;padding:12px;border-bottom:2px dashed #d9cfc3;border-radius:14px 14px 0 0;background:#fff}
.ks-line.empty::before{content:"Kelimelere dokunarak cümleyi kur.";color:#8b93a7;font-size:14px;font-weight:700;align-self:center}
.ks-line.no{background:#fff3e8;border-color:#f0a46c}.ks-line.ok{background:#e6f6ec;border-color:#3f9a63}
.ks-bank{display:flex;flex-wrap:wrap;gap:8px;margin-top:14px}
.ks-blk{min-height:46px;padding:0 15px;border:1px solid #ece4da;border-radius:13px;background:#fff;color:#26304a;font:500 19px 'Fredoka',sans-serif;box-shadow:0 4px 10px rgba(49,79,53,.07);cursor:pointer}
.ks-blk.used{color:transparent;background:#fff;border-style:dashed;box-shadow:none;pointer-events:none}
.ks-line .ks-blk{background:#fff;border-color:#a9cfae}
.ks-ttip{display:flex;align-items:center;gap:10px;margin-top:14px;padding:12px 14px;border-radius:16px;background:#fff;color:#5d6782;font-size:14px;font-weight:700}
.ks-ttip svg{flex:none}
.ks-done{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;min-height:300px;height:100%;padding:10px;text-align:center}
.ks-done>b{font-size:64px;line-height:1}.ks-done h2{margin:0;font:600 32px 'Fredoka',sans-serif;color:var(--kc,#2f3b5c)}.ks-done p{margin:0;color:#5d6782;font-weight:800;line-height:1.5}
.ks-done .medal{color:#8a6a1e}
.ks-names{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin-top:12px;font-size:14px;font-weight:800;color:#5d6782}
.ks-names span{padding:3px 10px;border-radius:99px;border:2px dashed #ece4da;background:#fff;color:var(--kc,#2f3b5c)}
@media (min-width:861px){
 .ks-in{height:100dvh;min-height:560px}
 .ks-lay{flex:1;min-height:0}
 /* Luna sahnedeki kütüğün üstünde: yeri sahnenin ölçeğinden (--lx, --ly), boyu da (--s) */
 .ks-scene.kutuk{--ps:clamp(190px,calc(var(--s) * 88px),300px);padding:0}
 .ks-scene.kutuk .ks-pet{position:fixed;left:calc(var(--lx) - var(--ps) / 2);top:calc(var(--ly) - var(--ps) * .93);width:var(--ps);height:var(--ps)}
 .ks-scene.kutuk .ks-cap{position:fixed;left:max(12px,calc(var(--lx) - 160px));top:calc(var(--ly) - var(--ps) * .93 - 4px);width:320px;max-width:none;margin:0;transform:translateY(-100%)}
}
@media (max-height:760px){.ks-spic{width:170px;height:170px}.ks-spic>img{width:120px;height:120px}.ks-stage{padding:18px 20px 24px;gap:10px}}
@media (max-width:860px){
 .ks-in{padding:14px 14px 20px}
 .ks-lay{grid-template-columns:1fr;gap:14px;flex:none}
 .ks-scene{flex:none;flex-direction:row;justify-content:flex-start;gap:12px;min-height:0;padding:6px 6px 8px 4px}
 .ks-scene::before{left:58px;bottom:8px;width:90px;height:14px}
 .ks-scene.kutuk{padding:6px 6px 61px 53px}
 .ks-scene.kutuk .ks-log-c{display:block}
 .ks-pet{flex:none;width:110px;height:110px;margin:0}
 .ks-cap{order:0;flex:1;min-width:0;max-width:none;margin:0 0 18px;padding:9px 13px 10px;text-align:left}.ks-cap strong{font-size:17px}
 .ks-cap::after{left:-7px;top:50%;bottom:auto;transform:translateY(-50%) rotate(135deg)}
 .ks-work{overflow:visible;padding:20px 18px;-webkit-backdrop-filter:blur(14px) saturate(150%);backdrop-filter:blur(14px) saturate(150%)}
 .ks-body{overflow:visible;padding-right:0}
 .ks-stage{padding:18px 14px 26px;border-radius:26px;gap:12px}
 .ks-spic{width:190px;height:190px}.ks-spic>img{width:140px;height:140px}
 .ks-tr{font-size:16px}
}
@media (max-width:520px){
 .ks-head{gap:10px;margin-bottom:12px}
 .ks-back{width:46px;height:46px}
 .ks-step{min-width:92px;padding:7px 10px 8px}.ks-step strong{display:none}.ks-step>span{justify-content:center}.ks-step b{font-size:16px}
 .ks-head p{display:none}
 .ks-exs{grid-template-columns:1fr}
 .ks-piece b{padding:9px 11px 7px}
 .ks-q p{font-size:22px}
 .ks-foot{flex-wrap:wrap}.ks-fb{flex:1 1 100%;order:-1}
 .ks-fb:empty{display:none}
 .ks-btns .ks-btn{flex:1 1 100%}
 .ks-orb{width:110px;height:110px}
}
@media (prefers-reduced-motion: reduce){.ks-mic.on,.ks-orb.on,.ks-player.on .ks-wave i{animation:none}}
`
function KsStyle() { const area = useContext(AreaCtx); return <style>{themedCss(KS_CSS, area) + childLook(CHILD_INK[area]) + BALLOON_CSS}</style> }

const KS_SPK = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Zm12.5-1.5a6 6 0 0 1 0 9M19 5a9.5 9.5 0 0 1 0 14" /></svg>
const ksMic = (s: number) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3" /></svg>
const KS_STOP = <svg width="26" height="26" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="6" width="12" height="12" rx="3" /></svg>
const KS_WAVE = [16, 28, 20, 38, 26, 44, 30, 22, 40, 28, 18, 34, 24, 42, 20]
const KS_BRAIN = <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M9.5 5.2a3.8 3.8 0 0 0-6 3.1v.5a4 4 0 0 0-1.2 6.8A4 4 0 0 0 6 21.4c1.6 0 3-.9 3.7-2.2V5.5m4.6-.3a3.8 3.8 0 0 1 6 3.1v.5a4 4 0 0 1 1.2 6.8 4 4 0 0 1-3.7 5.8c-1.6 0-3-.9-3.7-2.2V5.5" /></svg>

// İşaretlerden arındır (ses için / karşılaştırma için)
const ksPlain = (t: string) => t.replace(/\*\*|~~|\^|\[\[|\]\]/g, '').replace(/\*/g, '').trim()
const ksNorm = (t: string) => t.toLowerCase().replace(/[’‘`]/g, "'").replace(/[^a-z0-9'çğıöşü ]+/g, ' ').replace(/\s+/g, ' ').trim()
const ksWord = (t: string) => t.toLowerCase().replace(/[’‘`]/g, "'").replace(/[^a-z0-9'çğıöşü]+/g, '')
function sayEn(text: string, rate = 0.9) {
  try {
    window.speechSynthesis.cancel()
    const u = new SpeechSynthesisUtterance(ksPlain(text))
    u.lang = 'en-US'; u.rate = rate
    window.speechSynthesis.speak(u)
  } catch { /* konuşma sentezi yoksa sessiz */ }
}
// Sabit karıştırma (her açılışta aynı sıra)
function ksShuffle<T>(a: T[], seed: number): T[] {
  const b = a.slice()
  let r = (seed * 9301 + 7) % 233280
  for (let i = b.length - 1; i > 0; i--) { r = (r * 9301 + 49297) % 233280; const j = Math.floor((r / 233280) * (i + 1)); [b[i], b[j]] = [b[j], b[i]] }
  return b
}
// Satır içi biçim: **kalın**, ~~vurgu~~, ^küçük^ (çocuk ekranı için sade)
function ksInline(text: string, key = 0): ReactNode[] {
  const out: ReactNode[] = []
  const re = /(\*\*.+?\*\*|~~.+?~~|\^.+?\^|\[\[.+?\]\])/g
  let last = 0, m: RegExpExecArray | null, k = key
  while ((m = re.exec(text)) !== null) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const t = m[0]
    if (t.startsWith('**')) out.push(<strong key={k++}>{ksInline(t.slice(2, -2), k * 10)}</strong>)
    else if (t.startsWith('~~')) out.push(<span key={k++} className="ks-acc">{t.slice(2, -2)}</span>)
    else if (t.startsWith('^')) out.push(<span key={k++} className="ks-small">{t.slice(1, -1)}</span>)
    else out.push(<span key={k++}>{ksInline(t.slice(2, -2), k * 10)}</span>)
    last = m.index + t.length
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}
// 🔊 düğmesi
function SayBtn({ text }: { text: string }) {
  const [on, setOn] = useState(false)
  return (
    <button type="button" className={'ks-say' + (on ? ' on' : '')} aria-label={`Dinle: ${ksPlain(text)}`}
      onClick={() => { sayEn(text); setOn(true); window.setTimeout(() => setOn(false), 1200) }}>{KS_SPK}</button>
  )
}
// Doğru cevapta kısa, hafif iki notalı ses (dosya gerekmez)
let ksAudioCtx: AudioContext | null = null
function ksChime() {
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!AC) return
    const ctx = ksAudioCtx ?? (ksAudioCtx = new AC())
    if (ctx.state === 'suspended') void ctx.resume()
    const t0 = ctx.currentTime
    ;[880, 1318.5].forEach((f, i) => {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.type = 'sine'; o.frequency.value = f
      const st = t0 + i * 0.1
      g.gain.setValueAtTime(0.0001, st)
      g.gain.exponentialRampToValueAtTime(0.12, st + 0.02)
      g.gain.exponentialRampToValueAtTime(0.0001, st + 0.28)
      o.connect(g); g.connect(ctx.destination); o.start(st); o.stop(st + 0.3)
    })
  } catch { /* ses çalmasa da olur */ }
}
// [[...]] parçalarının her birine 🔊 koyar; geri kalanı düz yazı
function SayText({ text }: { text: string }) {
  const parts = text.split(/(\[\[.+?\]\])/g).filter(p => p !== '')
  if (!parts.some(p => p.startsWith('[['))) return <>{ksInline(text)}</>
  return (
    <>{parts.map((p, i) => p.startsWith('[[')
      ? <span key={i} className="ks-seg"><SayBtn text={p.slice(2, -2)} /><span>{ksInline(p.slice(2, -2))}</span></span>
      : <span key={i}>{ksInline(p)}</span>)}</>
  )
}

// "soru:doğru/yanlış/yanlış" (ilk yazılan doğru). Başta ((resim)) olabilir.
export interface KChoice { q: string; ans: string; opts: string[]; pic?: string }
function parseChoiceLine(line: string): KChoice | null {
  const x = line.trim()
  const c = x.lastIndexOf(':')
  if (c <= 0) return null
  let q = x.slice(0, c).trim()
  const opts = x.slice(c + 1).split('/').map(o => o.trim()).filter(Boolean)
  if (!q || opts.length < 2) return null
  let pic: string | undefined
  const pm = q.match(/^\(\(([^()]+)\)\)\s*/)
  if (pm) { pic = pm[1].trim(); q = q.slice(pm[0].length).trim() }
  return { q, ans: opts[0], opts, pic }
}
export function parseKidsChoices(cell: string | undefined): KChoice[] {
  return (cell ?? '').split(/\n|\|/).map(l => l.trim()).filter(l => l && l !== '|').map(parseChoiceLine).filter((c): c is KChoice => !!c)
}
const picSrc = (p: string) => (/^(https?:|\/)/.test(p) ? p : IMG(p))

// ── Ortak çerçeve ──
function KsShell({ topic, card, eyebrow, title, note, step, onBack, children }: {
  topic: KidsTopic; card: KCard; eyebrow: string; title: string; note?: string; step: string; onBack: () => void; children: ReactNode
}) {
  const scene = useScene()
  const view = useCardView()
  // Luna'nın koltuğu (kütüğün üstü) ekranda nerede: maskot ve balonu oraya oturur
  const vars = { '--kc': CARD_INK[card], '--lx': view.lx + 'px', '--ly': view.ly + 'px', '--s': view.s } as CSSProperties
  return (
    <div className="kd kf ks" style={vars}>
      <KidsStyle />
      <KsStyle />
      {/* Arka plan (sakin): Ömür'e mantarlı serinin kütüklü açıklık sahnesi, Öztuğ'a okyanusun sakin hâli;
          mevsim tarihe göre, gece/gündüz haritayla aynı. Sahne bilgisi yoksa eski resim. */}
      {!scene ? <SceneBg cls="ks-bg" />
        : scene.ocean ? <OceanScene season={scene.season} time={scene.night ? 'gece' : 'gunduz'} cls="ks-bg" calm />
        : <CardScene season={scene.season} time={scene.night ? 'gece' : 'gunduz'} view={view} />}
      <div className="ks-in">
        <header className="ks-head">
          <button type="button" className="ks-back" onClick={onBack} aria-label="Üniteye dön">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6" /></svg>
          </button>
          <div>
            <small>{eyebrow}</small>
            <h1>{title}</h1>
            {note && <p>{note}</p>}
            {topic.previewTags?.[card] && <span className="ks-tag">{topic.previewTags[card]}</span>}
          </div>
          <span className="ks-hr"><HomeButton /><ExitButton /><KsStep step={step} /></span>
        </header>
        {children}
      </div>
    </div>
  )
}
// Durak sayacı: ünite sayfasındaki "İlerleme" kutusunun küçüğü ("2/6" → 6 parçalı çubuk, 2. parça sıradaki)
function KsStep({ step }: { step: string }) {
  const m = step.match(/^\s*(\d+)\s*\/\s*(\d+)\s*$/)
  if (!m) return <span className="ks-step"><span><b>{step}</b></span></span>
  const a = +m[1], n = +m[2]
  return (
    <span className="ks-step" aria-label={`Durak ${a} / ${n}`}>
      <span><strong>Durak</strong><b>{a} / {n}</b></span>
      <span className="kf-useg" aria-hidden="true">{Array.from({ length: n }, (_, i) => <i key={i} className={i < a - 1 ? 'on' : i === a - 1 ? 'cur' : ''} />)}</span>
    </span>
  )
}
function KsScene({ m, cap, label = 'BUGÜNÜN CÜMLESİ' }: { m: Mascot; cap: ReactNode; label?: string }) {
  // Ormanda maskot sahnedeki devrik kütüğün üstüne oturur (geniş ekranda sahnenin kendi kütüğü,
  // telefonda kütüğün küçük kopyası); okyanusta kütük yok
  const scene = useScene()
  const log = !!scene && !scene.ocean
  return (
    <aside className={'ks-scene' + (log ? ' kutuk' : '')} aria-hidden="true">
      {log && <span className="ks-log-c"><LunaLog season={scene.season} night={scene.night} /></span>}
      <div className="ks-pet"><PetFigure m={m} /></div>
      <div className="ks-cap"><small>{label}</small><strong>{cap}</strong></div>
    </aside>
  )
}
function KsDots({ n, i, done }: { n: number; i: number; done?: boolean }) {
  if (n > 16) return <span className="ks-stars" style={{ background: '#fff6d8', color: '#8a6a1e' }}>{Math.min(i + 1, n)} / {n}</span>
  return <span className="ks-dots" aria-hidden="true">{Array.from({ length: n }, (_, j) => <i key={j} className={j === i && !done ? 'on' : j < i || done ? 'past' : ''} />)}</span>
}
function KsDone({ title, lines, onAgain, onBack }: { title: string; lines: ReactNode[]; onAgain?: () => void; onBack: () => void }) {
  return (
    <div className="ks-done kd-pop">
      <b>⭐</b><h2>{title}</h2>
      {lines.map((l, i) => <p key={i}>{l}</p>)}
      <div className="ks-btns">
        {onAgain && <button type="button" className="ks-sbtn" onClick={onAgain}>↺ Tekrar oyna</button>}
        <button type="button" className="ks-btn" onClick={onBack}>Üniteye dön ›</button>
      </div>
    </div>
  )
}
// Kontrol sonrası geri bildirim kutusu kartın içinde görünür olsun
function useShowFeedback(dep: unknown) {
  useEffect(() => {
    if (!dep) return
    const t = window.setTimeout(() => {
      const el = document.querySelector('.ks-body .ks-box.ok, .ks-body .ks-box.no, .ks-body .ks-opts .ok, .ks-body .ks-opts .no')
      el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    }, 30)
    return () => window.clearTimeout(t)
  }, [dep])
}
const okText = (wrongFirst: boolean) => (wrongFirst ? 'Düzelttin! Doğru cümle bu.' : 'Harika! İlk denemede doğru, bir yıldız!')

// ═══ GRAMMAR ═══════════════════════════════════════════════════════════════
// Tablodaki biçim aynen okunur: HEADER (başlık slaydı), BLOCK (kural slaydı:
// ilk kalın satır başlık; "👉 Kim → Fiil" satırları renkli kural parçaları;
// [[…]] → Türkçe satırları 🔊'lü örnekler; "→ …" satırı bir önceki örneğin
// cevabı; **İpucu:** / **Dikkat!** kutuları), NOTE (Aferin slaydı), SORU
// (bir önceki slaydın mini sorusu: "soru:doğru/yanlış/yanlış").
// 'br': iki örnek grubu arasındaki "---" → sonraki grup yeni satırdan başlar (19 Aralık)
type GLine = { k: 'ex'; en: string; tr: string; ans: string[] } | { k: 'p'; text: string } | { k: 'img'; src: string } | { k: 'br' }
interface GBox { warn: boolean; lines: string[] }
interface GSlide { kind: 'head' | 'rule' | 'note'; title: string; sub: string; rows: [string, string][]; lines: GLine[]; boxes: GBox[]; qs: KChoice[]; today: string }
const stripMk = (t: string) => t.replace(/\*\*|~~/g, '').trim()
function parseGrammarSlides(slots: KGrammarSlot[]): GSlide[] {
  const out: GSlide[] = []
  for (const sl of slots) {
    for (const b of sl.blocks) {
      const type = (b.type || '').trim().toUpperCase()
      if (type === 'SORU') {
        const qs = b.content.split('\n').map(l => l.trim()).filter(Boolean).map(parseChoiceLine).filter((c): c is KChoice => !!c)
        if (out.length) out[out.length - 1].qs.push(...qs)
        continue
      }
      const lines = b.content.split('\n').map(l => l.trim())
      if (type === 'HEADER') {
        const t = stripMk(lines.filter(Boolean).join(' '))
        const [title, ...rest] = t.split(/\s+[—–-]\s+/)
        out.push({ kind: 'head', title: title || t, sub: rest.join(' — '), rows: [], lines: [], boxes: [], qs: [], today: '' })
        continue
      }
      const s: GSlide = { kind: type === 'NOTE' ? 'note' : 'rule', title: '', sub: '', rows: [], lines: [], boxes: [], qs: [], today: '' }
      let first = true
      let warn: GBox | null = null
      let brk = false   // "---" görüldü; sıradaki örnek yeni satırdan başlasın
      for (const l of lines) {
        if (!l) continue
        if (/^-{3,}$/.test(l)) { if (s.lines.some(x => x.k === 'ex')) brk = true; continue }
        const tm = l.match(/^\*\*([^*]+)\*\*$/)
        if (first && tm) { s.title = stripMk(tm[1]); first = false; continue }
        first = false
        if (l.startsWith('👉')) {
          const body = l.replace(/^👉\s*/, '')
          const ar = body.indexOf('→')
          if (ar > 0) { s.rows.push([stripMk(body.slice(0, ar)), stripMk(body.slice(ar + 1))]); continue }
        }
        const tip = l.match(/^\*\*(İpucu|Ipucu|Not)\s*:?\*\*\s*:?\s*(.*)$/i)
        if (tip) { warn = null; s.boxes.push({ warn: false, lines: [tip[2]] }); continue }
        const dk = l.match(/^\*\*Dikkat!?\*\*\s*(.*)$/i)
        if (dk) { warn = { warn: true, lines: dk[1] ? [dk[1]] : [] }; s.boxes.push(warn); continue }
        if (warn && /[✗✓]/.test(l)) { warn.lines.push(l); continue }
        const img = l.match(/^\(\(([^\s()]+)\)\)$/)
        if (img) { s.lines.push({ k: 'img', src: img[1] }); continue }
        if (l.startsWith('→')) {
          const prev = s.lines[s.lines.length - 1]
          if (prev && prev.k === 'ex') { prev.ans.push(l.replace(/^→\s*/, '')); continue }
        }
        if (l.includes('[[')) {
          if (brk) { s.lines.push({ k: 'br' }); brk = false }
          const ar = l.indexOf('→', l.lastIndexOf(']]'))
          s.lines.push(ar > 0 ? { k: 'ex', en: l.slice(0, ar).trim(), tr: l.slice(ar + 1).trim(), ans: [] } : { k: 'ex', en: l, tr: '', ans: [] })
          continue
        }
        if (s.kind === 'note' && !s.title) { s.title = stripMk(l); continue }
        s.lines.push({ k: 'p', text: l })
      }
      const ex = s.lines.find(x => x.k === 'ex') as Extract<GLine, { k: 'ex' }> | undefined
      const inNote = (s.lines.find(x => x.k === 'p') as Extract<GLine, { k: 'p' }> | undefined)?.text.match(/\[\[(.+?)\]\]/)
      s.today = ex ? ksPlain((ex.en.match(/\[\[(.+?)\]\]/) ?? [, ex.en])[1] ?? ex.en) : inNote ? ksPlain(inNote[1]) : ''
      if (!s.title) s.title = s.kind === 'note' ? 'Aferin!' : sl.label
      out.push(s)
    }
  }
  // Başlık slaydının "bugünün cümlesi": ilk örnek
  const firstToday = out.find(x => x.today)?.today ?? ''
  out.forEach(x => { if (!x.today) x.today = firstToday })
  return out
}
// "👉 I · you → have" → renkli parçalar; "Do … have?" → Soru + Fiil
function RulePieces({ rows }: { rows: [string, string][] }) {
  if (!rows.length) return null
  const piece = (w: string, c: string, l: string, k: string) => <span key={k} className={'ks-piece p-' + c}><b>{w}</b><span>{l}</span></span>
  return (
    <div className="ks-rrow">
      {rows.map(([who, verb], i) => {
        const q = verb.split('…').map(x => x.trim()).filter(Boolean)
        const els = q.length >= 2
          ? [piece(q[0], 'q', 'Soru', 'q'), piece(who, 's', 'Kim?', 's'), piece(q.slice(1).join(' '), 'v', 'Fiil', 'v')]
          : [piece(who, 's', 'Kim?', 's'), piece(verb, 'v', 'Fiil', 'v')]
        return <span key={i} className="ks-rgrp">{i > 0 && <span className="ks-slash" aria-hidden="true">/</span>}{els}</span>
      })}
    </div>
  )
}
function KidsGrammar({ topic, m, step, onBack, onDone }: { topic: KidsTopic; m: Mascot; step: string; onBack: () => void; onDone: () => void }) {
  const slides = useMemo(() => parseGrammarSlides(topic.grammar.slots), [topic.grammar.slots])
  const [gi, setGi] = useState(0)
  const [qi, setQi] = useState(0)
  const [sel, setSel] = useState('')
  const [res, setRes] = useState<'' | 'ok' | 'no'>('')
  const [burst, setBurst] = useState(0)
  const bodyRef = useRef<HTMLDivElement>(null)
  useShowFeedback(res)
  const g = slides[Math.min(gi, slides.length - 1)]
  useEffect(() => { bodyRef.current?.scrollTo(0, 0); window.scrollTo(0, 0) }, [gi])
  if (!g) return null
  const ruleNo = slides.slice(0, gi + 1).filter(x => x.kind === 'rule').length
  const q = g.qs[qi]
  const last = gi >= slides.length - 1
  const go = (d: number) => { setGi(i => Math.max(0, Math.min(slides.length - 1, i + d))); setQi(0); setSel(''); setRes('') }
  // Soru isteğe bağlı: dokununca sonuç hemen görünür; doğruda konfeti + ses,
  // yanlışta seçilen kırmızı, doğru seçenek yeşil. "İleri" hiçbir zaman kilitlenmez.
  function pick(o: string) {
    if (!q || res) return
    setSel(o)
    if (o === q.ans) { setRes('ok'); setBurst(Date.now()); ksChime() } else setRes('no')
  }
  let main: ReactNode
  if (g.kind === 'head') {
    main = (
      <>
        <div className="ks-intro"><span className="ks-num">★</span><span><small>BU BÖLÜMDE</small><h2>Yeni kural</h2></span><KsDots n={slides.length} i={gi} /></div>
        <div className="ks-hcard"><h2>{g.title}</h2>{g.sub && <p>{g.sub}</p>}</div>
        {g.today && <div className="ks-exs"><div className="ks-ex"><SayBtn text={g.today} /><div className="en">{g.today}</div></div></div>}
      </>
    )
  } else if (g.kind === 'note') {
    main = (
      <>
        <div className="ks-intro"><span className="ks-num">✓</span><span><small>BÖLÜM SONU</small><h2>Tamamladın</h2></span><KsDots n={slides.length} i={gi} /></div>
        <div className="ks-ncard"><b>⭐</b><h2>{g.title}</h2>{g.lines.map((l, i) => l.k === 'p' ? <p key={i}><SayText text={l.text} /></p> : l.k === 'ex' ? <p key={i}><SayText text={l.en} /></p> : null)}</div>
      </>
    )
  } else {
    main = (
      <>
        <div className="ks-intro"><span className="ks-num">{ruleNo}</span><span><small>KURALA BAK</small><h2>{g.title}</h2></span><KsDots n={slides.length} i={gi} /></div>
        <RulePieces rows={g.rows} />
        {g.lines.some(l => l.k === 'ex') && (
          <div className={'ks-exs' + (g.lines.some(l => l.k === 'ex' && l.ans.length > 0) ? ' qa' : '')}>
            {g.lines.filter(l => l.k === 'ex' || l.k === 'br').map((l, i) => l.k === 'br' ? <div key={i} className="ks-exbr" aria-hidden="true" /> : l.k === 'ex' && (
              <div key={i} className="ks-ex">
                <div>
                  <div className="en"><SayText text={l.en} /></div>
                  {l.tr && <div className="tr">{ksInline(l.tr)}</div>}
                  {l.ans.length > 0 && <div className="an">{l.ans.flatMap(a => a.split(/\s+\/\s+(?![^[]*\]\])/)).map((a, j) => <span key={j}><SayText text={a} /></span>)}</div>}
                </div>
              </div>
            ))}
          </div>
        )}
        {g.lines.filter(l => l.k !== 'ex').map((l, i) => l.k === 'img' ? <img key={i} className="ks-img" src={l.src} alt="" /> : l.k === 'p' ? <p key={i} className="ks-p">{ksInline(l.text)}</p> : null)}
        {g.boxes.map((b, i) => (
          <div key={i} className={'ks-tip' + (b.warn ? ' warn' : '')}>
            <span>{b.warn ? 'DİKKAT' : 'İPUCU'}</span>
            <div>{b.lines.map((l, j) => /✗/.test(l) ? <p key={j}><s>{ksPlain(l.replace(/✗/g, ''))}</s> ✗</p> : <p key={j}><SayText text={l} /></p>)}</div>
          </div>
        ))}
        {q && (
          <div className="ks-q">
            <h3>BOŞLUĞU TAMAMLA{g.qs.length > 1 ? ` · ${qi + 1} / ${g.qs.length}` : ''}</h3>
            <p>{q.q.split('___').map((p, i, a) => <span key={i}>{p}{i < a.length - 1 && <b>{res ? q.ans : '___'}</b>}</span>)}</p>
            <div className="ks-opts">
              {ksShuffle(q.opts, gi * 7 + qi).map(o => (
                <button type="button" key={o} className={res && o === q.ans ? 'ok' : res === 'no' && o === sel ? 'bad' : ''}
                  onClick={() => pick(o)}>{o}</button>
              ))}
            </div>
            {res && qi < g.qs.length - 1 && (
              <button type="button" className="ks-sbtn" style={{ marginTop: 10 }} onClick={() => { setQi(i => i + 1); setSel(''); setRes('') }}>Sıradaki soru ›</button>
            )}
          </div>
        )}
      </>
    )
  }
  const fb = res === 'ok' ? <span className="ks-fb ok">Harika! Doğru.</span> : res === 'no' ? <span className="ks-fb bad">Neredeyse! Doğrusu yeşil olan.</span> : <span className="ks-fb" />
  let primary: ReactNode
  if (last) primary = <button type="button" className="ks-btn fin" onClick={() => { setBurst(Date.now()); onDone(); window.setTimeout(onBack, 900) }}>Bitti!</button>
  else primary = <button type="button" className="ks-btn" onClick={() => go(1)}>İleri ›</button>
  return (
    <KsShell topic={topic} card="grammar" eyebrow="KURALI KEŞFET" title="Grammar" note="Kuralı öğren, istersen küçük soruyu dene." step={step} onBack={onBack}>
      <div className="ks-lay">
        <KsScene m={m} cap={g.today || topic.title} />
        <section className="ks-work">
          <div className="ks-body" ref={bodyRef}>{main}</div>
          <div className="ks-foot">
            <button type="button" className="ks-sbtn" disabled={gi === 0} onClick={() => go(-1)}>‹ Geri</button>
            {fb}{primary}
          </div>
        </section>
      </div>
      <Confetti burst={burst} />
    </KsShell>
  )
}

// ═══ SAHNE ═════════════════════════════════════════════════════════════════
// Varsayılan: CÜMLE GÖRSELLERİ (büyük kart; konuşan, İngilizce büyük, Türkçesi
// küçük). Üniteye video verilmişse VİDEO MODU: cümle cümle oynar ve durur.
// Sahne: anahtar kelime cümlede renkli + küçük 🔊 etiketi (sade – 1 Aralık)
function markKw(en: string, kw: string): ReactNode {
  const k = kw.trim()
  if (!k) return en
  const esc = k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+')
  const re = new RegExp(`(^|[^A-Za-z'])(${esc})(?=$|[^A-Za-z'])`, 'i')
  const mm = en.match(re)
  if (!mm || mm.index === undefined) return en
  const at = mm.index + mm[1].length
  return <>{en.slice(0, at)}<span className="ks-kwx">{en.slice(at, at + mm[2].length)}</span>{en.slice(at + mm[2].length)}</>
}
function KwChip({ w, inline }: { w: string; inline?: boolean }) {
  return (
    <button type="button" className={'ks-kw' + (inline ? ' in' : '')} onClick={() => sayEn(w, 0.8)} aria-label={`Kelimeyi dinle: ${w}`}>
      {KS_SPK}<span>{w}</span>
    </button>
  )
}
type KListenProps = { topic: KidsTopic; m: Mascot; step: string; onBack: () => void; onDone: () => void; balloons?: KBalloonRow[] }
// Sahne kartı: görselli sahne KARE KARE (KidsSlides), video ve maskotlu sahne akarak (KidsListenFlow)
function KidsListen(props: KListenProps) {
  const { url, segments } = props.topic.listen
  return url && sceneMode(url, segments) === 'gorsel' ? <KidsSlides {...props} /> : <KidsListenFlow {...props} />
}

// ── Kareli sahne (11 Aralık): çocuk kareleri "İleri" ile kendisi geçer ──
// Kareler tablodan: Units › sahne_gorseller (bkz. app/scenePlay.ts buildSlides)
function KidsSlides({ topic, m, step, onBack, onDone, balloons = [] }: KListenProps) {
  const { url, segments } = topic.listen
  // Konuşmacı adı ("Ömür: ...") altyazıda gösterilmez
  const segs = useMemo(() => segments.map(s => {
    const mm = s.text.match(/^([^:]{1,24}):\s+(.+)$/)
    return { start: s.start, end: s.end, text: mm ? mm[2].trim() : s.text, tr: s.tr ?? '', kw: (s.kw ?? '').trim(), pic: (s.pic ?? '').trim(), who: mm ? mm[1].trim() : '' }
  }), [segments])
  const slides = useMemo(() => buildSlides(segs), [segs])
  const counted = useRef(false)
  const [burst, setBurst] = useState(0)
  const [aspect, setAspect] = useState(16 / 9)
  const [loaded, setLoaded] = useState('') // en son yüklenen resmin adresi
  const stat = () => { if (!counted.current) { counted.current = true; activityStat('audio', st => bump(st, 'plays')) } }

  const sp = useSlideScene({
    segs, slides,
    onFirstDone: () => activityStat('audio', st => bump(st, 'ilk_izleme')),
    onSecondDone: () => { activityStat('audio', st => bump(st, 'altyazili_izleme')); setBurst(Date.now()); onDone() },
  })

  const sl = sp.slide
  const src = sl && sl.pic ? picSrc(sl.pic) : ''
  const ready = !src || loaded === src
  // Resim ekrana gelince karenin sesi başlar (görsel sesin gerisinde kalmasın)
  useEffect(() => { if (ready) sp.playIfWanted() }, [ready, sp.playIfWanted])
  // Bir sonraki karenin resmini önceden indir
  useEffect(() => {
    const n = slides[sp.idx + 1]
    if (n?.pic) { const im = new Image(); im.src = picSrc(n.pic) }
  }, [slides, sp.idx])

  // Bu kareye ait balonlar (balon yazı demek: yalnızca 2. izlemede)
  const items = sp.showText && sl
    ? balloons.filter(b => b.sentence - 1 >= sl.from && b.sentence - 1 <= sl.to).map(b => ({ sentence: b.sentence, text: b.text, x: b.x, y: b.y, tail: b.tail }))
    : []
  const done = sp.phase === 'done'
  const onLast = sp.idx === sp.last
  return (
    <KsShell topic={topic} card="listen" eyebrow="1. SAHNE · HİKÂYEYİ İZLE VE DİNLE" title={topic.title}
      note={sp.phase === 'first' ? 'Önce sadece izle ve dinle.' : sp.phase === 'offer' ? 'Şimdi yazılarıyla izle.' : ''}
      step={step} onBack={() => { sp.pause(); onBack() }}>
      <section className="ks-stage">
        <audio ref={sp.ref} src={url} preload="auto" onPlay={sp.onPlay} onPause={sp.onPause} />
        <div className="ks-scw" style={{ aspectRatio: String(aspect) }}>
          {src
            ? <img className="ks-simg" src={src} alt=""
                onLoad={e => { const t = e.currentTarget; if (t.naturalWidth && t.naturalHeight) setAspect(t.naturalWidth / t.naturalHeight); setLoaded(src) }}
                onError={() => setLoaded(src)} />
            : <span className="ks-smas">{m.rig ? <span><PetFigure m={m} /></span> : <img src={IMG(m.base)} alt="" />}</span>}
          {items.length > 0 && (
            <SceneBalloons items={items} sentences={segs.map(s => s.text)}
              reached={{ si: sp.si, wi: sp.wi }} active={{ si: sp.si, wi: sp.wi }} wordMode aspect={aspect} />
          )}
        </div>

        {/* 1. izlemede hiç yazı yok; altyazı 2. izlemede çıkar */}
        {sp.showText && sp.seg && !items.some(b => b.sentence - 1 === sp.si) && <p className="ks-sub">{sp.seg.text}</p>}

        {done ? (
          <KsDone title="Hikâyeyi bitirdin!" lines={[]} onAgain={sp.replay} onBack={onBack} />
        ) : !sp.started ? (
          <div className="ks-btns">
            <button type="button" className="ks-btn" onClick={() => { stat(); sp.begin() }}>▶ Başla</button>
          </div>
        ) : (
          <div className="ks-btns">
            <button type="button" className="ks-ibtn" onClick={sp.prev} disabled={sp.idx === 0} aria-label="Önceki kare">‹</button>
            <button type="button" className="ks-sbtn" onClick={sp.playing ? sp.pause : sp.replaySlide}>{sp.playing ? '⏸ Durdur' : '↻ Tekrar dinle'}</button>
            {!onLast && <button type="button" className="ks-btn" onClick={sp.next} disabled={!sp.canNext}>İleri ›</button>}
            {onLast && sp.phase === 'offer' && <button type="button" className="ks-btn" onClick={sp.startSecond}>Altyazılı izle ›</button>}
            {onLast && sp.phase === 'second' && <button type="button" className="ks-btn fin" onClick={sp.finishSecond}>Bitir ✓</button>}
          </div>
        )}
      </section>
      <Confetti burst={burst} />
    </KsShell>
  )
}

// ── Akan sahne: video ya da maskotlu ses (10 Aralık düzeni, değişmedi) ──
function KidsListenFlow({ topic, m, step, onBack, onDone, balloons = [] }: KListenProps) {
  const { url, segments } = topic.listen
  // Konuşmacı adı ("Ömür: ...") altyazıda gösterilmez
  const segs = useMemo(() => segments.map(s => {
    const mm = s.text.match(/^([^:]{1,24}):\s+(.+)$/)
    return { start: s.start, end: s.end, text: mm ? mm[2].trim() : s.text, tr: s.tr ?? '', kw: (s.kw ?? '').trim(), pic: (s.pic ?? '').trim(), who: mm ? mm[1].trim() : '' }
  }), [segments])
  const mode = sceneMode(url, segs)
  const counted = useRef(false)
  const [burst, setBurst] = useState(0)
  const [aspect, setAspect] = useState(16 / 9)
  const stat = () => { if (!counted.current) { counted.current = true; activityStat('audio', st => bump(st, 'plays')) } }

  const sp = useTwoPassScene({
    segs,
    secondRequired: true,   // çocukta 2. izleme zorunlu: durak onunla biter
    onFirstDone: () => activityStat('audio', st => bump(st, 'ilk_izleme')),
    onSecondDone: () => { activityStat('audio', st => bump(st, 'altyazili_izleme')); setBurst(Date.now()); onDone() },
  })
  // Karttan çıkarken sesi kes (stop sabit bir işlev; her çizimde çalışmaz)
  useEffect(() => sp.stop, [sp.stop])

  // Ne ses ne video: kart boş
  if (!url) {
    return (
      <KsShell topic={topic} card="listen" eyebrow="1. SAHNE · HİKÂYEYİ İZLE VE DİNLE" title={topic.title} step={step} onBack={() => { sp.stop(); onBack() }}>
        <section className="ks-stage">
          <div className="ks-scw" style={{ aspectRatio: '16 / 9' }}>
            <span className="ks-smas">{m.rig ? <span><PetFigure m={m} /></span> : <img src={IMG(m.base)} alt="" />}</span>
          </div>
          <p className="ks-sub">Sahne buraya gelecek</p>
        </section>
      </KsShell>
    )
  }

  // Şu an ekranda duran resim: cümlenin kendi resmi yoksa bir önceki resim kalır
  let picFrom = 0, pic = ''
  for (let k = Math.max(0, sp.si); k >= 0; k--) { const p = segs[k]?.pic ?? ''; if (p) { pic = p; picFrom = k; break } }
  let picTo = segs.length - 1
  for (let k = picFrom + 1; k < segs.length; k++) if (segs[k].pic) { picTo = k - 1; break }
  // Bu resme ait balonlar (balon yazı demek: yalnızca 2. izlemede)
  const items = sp.showText && mode === 'gorsel'
    ? balloons.filter(b => b.sentence - 1 >= picFrom && b.sentence - 1 <= picTo).map(b => ({ sentence: b.sentence, text: b.text, x: b.x, y: b.y, tail: b.tail }))
    : []

  const media = mode === 'video'
    ? <video ref={sp.ref as React.RefObject<HTMLVideoElement>} src={url} playsInline preload="metadata"
        onPlay={() => { stat(); sp.onPlay() }} onPause={sp.onPause} onEnded={sp.onEnded} />
    : <audio ref={sp.ref as React.RefObject<HTMLAudioElement>} src={url} preload="metadata"
        onPlay={() => { stat(); sp.onPlay() }} onPause={sp.onPause} onEnded={sp.onEnded} />

  const seg = sp.seg
  const done = sp.phase === 'done'
  return (
    <KsShell topic={topic} card="listen" eyebrow="1. SAHNE · HİKÂYEYİ İZLE VE DİNLE" title={topic.title}
      note={sp.phase === 'first' ? 'Önce sadece izle ve dinle.' : sp.phase === 'offer' ? 'Şimdi yazılarıyla izle.' : ''}
      step={step} onBack={() => { sp.stop(); onBack() }}>
      <section className="ks-stage">
        {mode === 'video'
          ? <div className="ks-vid">{media}</div>
          : (
            <>
              {media}
              <div className="ks-scw" style={{ aspectRatio: String(aspect) }}>
                {mode === 'gorsel' && pic
                  ? <img className="ks-simg" src={picSrc(pic)} alt="" onLoad={e => { const t = e.currentTarget; if (t.naturalWidth && t.naturalHeight) setAspect(t.naturalWidth / t.naturalHeight) }} />
                  : <span className="ks-smas">{m.rig ? <span><PetFigure m={m} /></span> : <img src={IMG(m.base)} alt="" />}</span>}
                {items.length > 0 && (
                  <SceneBalloons items={items} sentences={segs.map(s => s.text)}
                    reached={{ si: sp.si, wi: sp.wi }} active={{ si: sp.si, wi: sp.wi }} wordMode aspect={aspect} />
                )}
              </div>
            </>
          )}

        {/* 1. izlemede hiç yazı yok; altyazı 2. izlemede çıkar */}
        {sp.showText && seg && <p className="ks-sub">{seg.text}</p>}

        {done ? (
          <KsDone title="Hikâyeyi bitirdin!" lines={[]} onAgain={() => sp.replay()} onBack={onBack} />
        ) : sp.phase === 'offer' ? (
          <div className="ks-btns">
            <button type="button" className="ks-btn" onClick={sp.startSecond}>Altyazılı izle ›</button>
          </div>
        ) : (
          <div className="ks-btns">
            <button type="button" className="ks-ibtn" onClick={sp.back10} aria-label="10 saniye geri">‹10</button>
            <button type="button" className="ks-sbtn" onClick={sp.toggle}>{sp.playing ? '⏸ Durdur' : '▶ Oynat'}</button>
          </div>
        )}
      </section>
      <Confetti burst={burst} />
    </KsShell>
  )
}
// ═══ SHADOWING ═════════════════════════════════════════════════════════════
function KidsShadowing({ topic, m, step, onBack, onDone }: { topic: KidsTopic; m: Mascot; step: string; onBack: () => void; onDone: () => void }) {
  const { url, segments, clips } = topic.shadowing
  const audio = useKidsAudio()
  const sentences = clips.length > 0 ? segments.map((s, i) => ({ text: s.text, clip: clips[i] ?? '' })) : segments.map(s => ({ text: s.text, clip: '' }))
  const [i, setI] = useState(0)
  const [slow, setSlow] = useState(false)
  const [burst, setBurst] = useState(0)
  const [tts, setTts] = useState(false)
  const [canSpeak] = useState(() => speechSupported())
  const [finished, setFinished] = useState(false)
  const speechOn = canSpeak && topic.shadowing.speech !== false
  const rate = slow ? 0.75 : 1
  const cur = sentences[i]
  const sp = useShadowSpeech(cur?.text ?? '', (heard, r) => {
    activitySpeech({ question_id: `${topic.id}|shadowing|${i + 1}`, question_text: `Shadowing: ${(cur?.text ?? '').trim()}`, question_type: 'fixed', raw_text: heard, confirmed_text: heard, input_mode: 'voice', result: r.complete ? 'correct' : 'wrong' })
    if (r.complete) setBurst(Date.now())
  })
  function track(idx: number) {
    activityStat('shadowing', s => {
      const seen: number[] = Array.isArray(s.s) ? s.s : (s.s = [])
      if (seen.includes(idx)) bump(s, 'replays'); else if (seen.length < 500) seen.push(idx)
      const spd = s.speeds && typeof s.speeds === 'object' ? s.speeds : (s.speeds = {})
      const k = String(rate)
      spd[k] = (Number(spd[k]) || 0) + 1
    })
  }
  function playAt(idx: number) {
    const sen = sentences[idx]
    if (!sen) return
    if (sp.rec.listening) sp.rec.abort()
    track(idx)
    if (sen.clip) void audio.play(sen.clip, 0, undefined, rate)
    else if (url) { const s = segments[idx]; void audio.play(url, s.start, s.end, rate) }
    else { sayEn(sen.text, slow ? 0.65 : 0.9); setTts(true); window.setTimeout(() => setTts(false), 1800) }
  }
  function go(d: number) {
    const ni = Math.max(0, Math.min(sentences.length - 1, i + d))
    if (ni === i) return
    setI(ni); playAt(ni)
  }
  function listen() {
    if (sp.rec.listening) { sp.rec.stop(); return }
    audio.stop(); sp.start()
  }
  const stopAll = () => { audio.stop(); sp.rec.abort() }
  const listening = sp.rec.listening
  const result = !listening ? sp.result : null
  const playing = audio.playing || tts
  const n = sentences.length
  const lastOne = i >= n - 1
  let body: ReactNode
  if (finished) {
    body = <KsDone title="Bütün cümleleri söyledin!" lines={[]} onBack={onBack} />
  } else {
    body = (
      <>
        <div className="ks-intro"><span className="ks-num">{i + 1}</span><span><small>ÖNCE DİNLE</small><h2>Dinle, sonra sen söyle</h2></span><KsDots n={n} i={i} /></div>
        <div className={'ks-player' + (playing ? ' on' : '')}>
          <button type="button" className="ks-pbtn" onClick={() => (audio.playing ? audio.stop() : playAt(i))} aria-label={audio.playing ? 'Durdur' : 'Cümleyi dinle'}>{audio.playing ? KS_STOP : <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Zm12.5-1.5a6 6 0 0 1 0 9M19 5a9.5 9.5 0 0 1 0 14" /></svg>}</button>
          <span className="ks-wave" aria-hidden="true">{KS_WAVE.map((h, k) => <i key={k} style={{ height: h, animationDelay: `${k * 0.06}s` }} />)}</span>
          <button type="button" className={'ks-slow' + (slow ? ' on' : '')} onClick={() => setSlow(s => !s)} aria-pressed={slow}>🐢 Yavaş</button>
        </div>
        <div className="ks-shw">
          {result
            ? result.words.map((w, k) => <span key={k} className={w.said === true ? 'ok' : w.said === false ? 'miss' : ''}>{w.text}</span>)
            : <span>{cur?.text}</span>}
        </div>
        {speechOn ? (
          <div className="ks-micwrap">
            <button type="button" className={'ks-mic' + (listening ? ' on' : '')} onClick={listen} aria-label={listening ? 'Dinlemeyi durdur' : 'Cümleyi söyle'}>{listening ? KS_STOP : ksMic(34)}</button>
            {listening
              ? <><h3>Dinliyorum… Şimdi söyle!</h3>{sp.rec.interim && <span className="ks-heard">{sp.rec.interim}</span>}</>
              : result
                ? result.complete
                  ? <h3 className="ok">Harika! Hepsini söyledin!</h3>
                  : <><h3>Bir daha dene!</h3><p>{shadowCountText(result)}</p><button type="button" className="ks-sbtn" onClick={() => { audio.stop(); sp.start() }}>🔁 Tekrar dene</button></>
                : <><h3>Şimdi sen söyle</h3><p>Mikrofona dokun ve cümleyi tekrar et.</p></>}
            {sp.rec.errorText && !listening && <div className="ks-box warn">{sp.rec.errorText}</div>}
          </div>
        ) : (
          <div className="ks-micwrap"><h3>Şimdi sen söyle</h3><p>Dinle, sonra cümleyi yüksek sesle tekrar et.</p></div>
        )}
      </>
    )
  }
  return (
    <KsShell topic={topic} card="shadowing" eyebrow="DİNLE VE TEKRAR ET" title="Shadowing" note="Dinle, sonra aynı ritimle sen söyle." step={step} onBack={() => { stopAll(); onBack() }}>
      <div className="ks-lay">
        <KsScene m={m} cap={cur?.text ?? topic.title} />
        <section className="ks-work">
          <div className="ks-body">{body}</div>
          {!finished && (
            <div className="ks-foot">
              <button type="button" className="ks-sbtn" disabled={i === 0} onClick={() => go(-1)}>‹ Önceki</button>
              <span className="ks-fb" />
              {lastOne
                ? <button type="button" className="ks-btn fin" onClick={() => { stopAll(); setFinished(true); setBurst(Date.now()); onDone() }}>Bitirdim!</button>
                : <button type="button" className="ks-btn" onClick={() => go(1)}>Sonraki ›</button>}
            </div>
          )}
        </section>
      </div>
      <Confetti burst={burst} />
    </KsShell>
  )
}

// ═══ DICTATION ═════════════════════════════════════════════════════════════
// İlk cümleler BOŞLUKLU (Units: dictation_bosluk kelimeleri), son N cümle TAM
// CÜMLE (dictation_tam, boşsa 2). Harf ipucu ilk yanlıştan sonra. Mikrofon yok.
function KidsDictation({ topic, m, step, onBack, onDone }: { topic: KidsTopic; m: Mascot; step: string; onBack: () => void; onDone: () => void }) {
  const segs = topic.dictation.segments
  const url = topic.dictation.url
  const audio = useKidsAudio()
  const items = useMemo(() => {
    const gaps = new Set((topic.dictation.gaps ?? []).map(ksWord).filter(Boolean))
    const fullN = topic.dictation.fullN ?? 2
    return segs.map((s, idx) => {
      const ws = s.text.split(/\s+/).filter(Boolean)
      if (!gaps.size || idx >= segs.length - fullN) return { seg: s, ws, gi: -1 }
      const gi = ws.findIndex(w => gaps.has(ksWord(w)))
      return { seg: s, ws, gi }
    })
  }, [segs, topic.dictation.gaps, topic.dictation.fullN])
  const fresh = () => ({ i: 0, typed: '', status: 'idle' as 'idle' | 'ok' | 'wrong', tried: false, wrongFirst: false, revealed: false, stars: 0, firstOk: 0, done: false })
  const [st, setSt] = useState(fresh)
  const [slow, setSlow] = useState(false)
  const [tts, setTts] = useState(false)
  const [burst, setBurst] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  useShowFeedback(st.status === 'idle' ? '' : `${st.status}${st.i}${st.tried}`)
  const it = items[Math.min(st.i, items.length - 1)]
  const seg = it?.seg
  const gap = !!it && it.gi >= 0
  const gapWord = gap ? it.ws[it.gi] : ''
  const ok = st.status === 'ok'
  const nameSet = useMemo(() => buildNameSet(segs.map(s => s.text), { show: topic.dictation.namesShow, ask: topic.dictation.namesAsk }), [segs, topic.dictation.namesShow, topic.dictation.namesAsk])
  const names = seg && !gap ? namesInSentence(seg.text, nameSet) : []
  const res = useMemo(() => (st.status !== 'idle' && seg && !gap ? checkDictation(seg.text, st.typed, nameSet) : null), [st.status, seg, gap, st.typed, nameSet])
  function playCur(idx = st.i) {
    const s = items[idx]?.seg
    if (!s) return
    if (url) void audio.play(url, s.start, s.end, slow ? 0.75 : 1)
    else { sayEn(s.text, slow ? 0.65 : 0.9); setTts(true); window.setTimeout(() => setTts(false), 1800) }
  }
  function check() {
    if (!seg || ok || !st.typed.trim()) return
    const good = gap ? ksWord(st.typed) === ksWord(gapWord) : checkDictation(seg.text, st.typed, nameSet).allOk
    if (!st.tried) {
      activityStat('dictation', s => { bump(s, 'written'); if (good) bump(s, 'first') })
      if (!good) activityMiss('dictation', seg.text, st.typed)
    } else if (good && st.wrongFirst) activityStat('dictation', s => bump(s, 'hinted'))
    if (good && !st.tried) setBurst(Date.now())
    setSt(p => ({ ...p, status: good ? 'ok' : 'wrong', tried: true, wrongFirst: p.wrongFirst || (!p.tried && !good), firstOk: p.firstOk + (good && !p.tried ? 1 : 0), stars: p.stars + (good && !p.tried ? 1 : 0) }))
  }
  function next() {
    audio.stop()
    if (st.i + 1 >= items.length) { setSt(p => ({ ...p, done: true, status: 'idle' })); setBurst(Date.now()); onDone(); return }
    const ni = st.i + 1
    setSt(p => ({ ...p, i: ni, typed: '', status: 'idle', tried: false, wrongFirst: false, revealed: false }))
    playCur(ni)
    window.setTimeout(() => inputRef.current?.focus(), 50)
  }
  const onKey = (e: React.KeyboardEvent) => { if (e.key === 'Enter') { e.preventDefault(); if (ok) next(); else check() } }
  const onType = (v: string) => setSt(p => ({ ...p, typed: v, status: p.status === 'ok' ? 'ok' : 'idle' }))
  const firstFull = !!it && it.gi < 0 && st.i > 0 && (items[st.i - 1]?.gi ?? -1) >= 0
  const wrong = st.status === 'wrong'
  let body: ReactNode
  if (st.done) {
    body = <KsDone title="Süpersin!" lines={[`İlk denemede ${st.firstOk} / ${items.length} doğru`]} onAgain={() => setSt(fresh())} onBack={onBack} />
  } else if (it && seg) {
    body = (
      <>
        <div className="ks-intro"><span className="ks-num">{st.i + 1}</span><span><small>DİKKATLİCE DİNLE</small><h2>{gap ? 'Hangi kelime eksik?' : 'Cümlenin tamamını yaz'}</h2></span><span className="ks-stars">⭐ {st.stars}</span></div>
        <span className="ks-dots2" aria-hidden="true">{items.map((_, j) => <i key={j} className={j === st.i ? 'on' : j < st.i ? 'past' : ''} />)}</span>
        {firstFull && <div className="ks-lvup">⬆ Bir üst seviye: şimdi cümlenin tamamı!</div>}
        <div className="ks-orbwrap">
          <button type="button" className={'ks-orb' + (audio.playing || tts ? ' on' : '')} onClick={() => (audio.playing ? audio.stop() : playCur())} aria-label="Cümleyi dinle">
            <svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Zm12.5-1.5a6 6 0 0 1 0 9M19 5a9.5 9.5 0 0 1 0 14" /></svg>
            <span>Cümleyi dinle</span>
          </button>
          <button type="button" className={'ks-slow' + (slow ? ' on' : '')} onClick={() => setSlow(s => !s)} aria-pressed={slow}>🐢 Yavaş</button>
        </div>
        {gap ? (
          <div className="ks-gapline">
            {it.ws.map((w, j) => j === it.gi
              ? <span key={j} className={'ks-gap' + (ok ? ' ok' : wrong ? ' no' : '')}>
                <input ref={inputRef} value={st.typed} readOnly={ok} onChange={e => onType(e.target.value)} onKeyDown={onKey} placeholder="kelime" aria-label="Eksik kelime"
                  autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} style={{ width: `${Math.max(4, gapWord.length) + 1.5}ch` }} />
                {st.wrongFirst && !ok && <small>{gapWord[0]}{' _'.repeat(Math.max(0, ksWord(gapWord).length - 1))}</small>}
              </span>
              : <span key={j}>{w}</span>)}
          </div>
        ) : (
          <>
            {names.length > 0 && <div className="ks-names">İsimler: {names.map(n => <span key={n}>{n}</span>)} <em style={{ fontStyle: 'normal', fontWeight: 700 }}>(bunları yazmasan da olur)</em></div>}
            <label className="ks-lbl" htmlFor="ks-dict">Cevabın</label>
            <input id="ks-dict" ref={inputRef} className={'ks-in1' + (ok ? ' ok' : wrong ? ' no' : '')} value={st.typed} readOnly={ok} onChange={e => onType(e.target.value)} onKeyDown={onKey}
              placeholder="Buraya yaz…" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} />
            {wrong && res && (
              <div className="ks-hint">
                {res.hintParts.map((p, k) => <span key={k} className={p.kind === 'ok' ? 'ok' : p.kind === 'hint' ? 'h' : 'm'}>{p.kind === 'ok' ? p.word : p.kind === 'hint' ? `${p.word[0]}${'_'.repeat(Math.max(1, p.word.length - 1))}` : '•'.repeat(Math.max(2, Math.min(8, p.word.length)))}</span>)}
              </div>
            )}
            {wrong && res && res.extras.length > 0 && <div className="ks-box no">Fazladan kelime var: {res.extras.join(', ')}</div>}
          </>
        )}
        {ok && <div className="ks-box ok">⭐ {okText(st.wrongFirst)}</div>}
        {ok && res && res.notes.map((nt, k) => <div key={k} className="ks-box info">💡 {dictNoteText(nt)}</div>)}
        {wrong && <div className="ks-box no">Neredeyse! Bir daha dene.</div>}
        {st.revealed && !ok && <div className="ks-box ans">Cevap: {gap ? gapWord : seg.text} <span style={{ fontWeight: 700 }}>— şimdi sen yaz</span></div>}
      </>
    )
  }
  return (
    <KsShell topic={topic} card="dictation" eyebrow="DUYDUĞUNU YAZ" title="Dictation" note="Önce eksik kelimeyi, sonra cümlenin tamamını yaz." step={step} onBack={() => { audio.stop(); onBack() }}>
      <div className="ks-lay">
        <KsScene m={m} label={`ÜNİTE · ${topic.title.toLocaleUpperCase('tr')}`} cap="Dinle ve yaz" />
        <section className="ks-work">
          <div className="ks-body">{body}</div>
          {!st.done && (
            <div className="ks-foot">
              {!ok && st.wrongFirst && !st.revealed && <button type="button" className="ks-ghost" onClick={() => setSt(p => ({ ...p, revealed: true }))}>Cevabı göster</button>}
              <span className="ks-fb" />
              {ok
                ? <button type="button" className={'ks-btn' + (st.i + 1 >= items.length ? ' fin' : '')} onClick={next}>{st.i + 1 >= items.length ? 'Bitir' : 'Sonraki'} ›</button>
                : <button type="button" className="ks-btn" disabled={!st.typed.trim() || wrong} onClick={check}>Kontrol et ›</button>}
            </div>
          )}
        </section>
      </div>
      <Confetti burst={burst} />
    </KsShell>
  )
}

// ═══ DRILL ve ÇEVİRİ ═══════════════════════════════════════════════════════
// Drill: önce HIZLI TUR (secmeli_items; başında ((resim)) varsa RESME BAK),
// sonra CÜMLEYİ KUR (tablodaki maddeler). Yazmalı maddede 🧩 Bloklarla /
// ✍️ Yazarak anahtarı (Drill'de varsayılan yazarak, Çeviri'de bloklarla);
// bloklarda 2 şaşırtmaca kelime. Mikrofon "konusma" sütununa göre.
// Çeviri: son 2 maddeden önce "Meydan okumaya var mısın?" – kabul edilirse son
// 2 madde yazarak; başarınca 🏅 madalya; başaramazsa kayıp yok.
type PItem = { t: 'choice'; c: KChoice } | { t: 'write'; q: KDrillItem }
const firstAlt = (e: string) => e.split('//')[0].trim()
// Doğru cevabın tam cümlesi: seçmeli soruda boşluk doldurulmuş hâli, yazmada ilk doğru biçim
const doneSentence = (c: PItem) => c.t === 'choice' ? c.c.q.replace(/___/g, c.c.ans).trim() : firstAlt(c.q.expected)
// Çeviri sorusunun altındaki ipucu kutusu (target_structure): çocuk ekranında kapalı –
// gereksiz açıklama olmasın (14 Aralık). Kod duruyor; gerekirse true yapılır.
const KIDS_CEVIRI_IPUCU = false
function KidsDrill({ topic, m, deps, step, onBack, onDone, card = 'drill' }: { topic: KidsTopic; m: Mascot; deps: KidsDeps; step: string; onBack: () => void; onDone: () => void; card?: 'drill' | 'translate' }) {
  const isTr = card === 'translate'
  const items: PItem[] = useMemo(() => (isTr
    ? topic.translate.items.map(q => ({ t: 'write' as const, q }))
    : [...(topic.drill.choices ?? []).map(c => ({ t: 'choice' as const, c })), ...topic.drill.items.map(q => ({ t: 'write' as const, q }))]), [isTr, topic.translate.items, topic.drill.choices, topic.drill.items])
  const n = items.length
  const chalFrom = isTr && n >= 4 ? n - 2 : -1
  const pool = useMemo(() => {
    const own = isTr ? (topic.translate.distract ?? []) : []
    if (own.length) return own
    const all = (isTr ? topic.translate.items : topic.drill.items).flatMap(q => firstAlt(q.expected).split(/\s+/))
    return Array.from(new Set(all.map(w => w.replace(/[.,!?]+$/, '')).filter(w => w.length <= 8)))
  }, [isTr, topic.translate.distract, topic.translate.items, topic.drill.items])
  const fresh = () => ({ i: 0, stars: 0, firstOk: 0, medals: 0, done: false, challenge: null as null | boolean })
  const [run, setRun] = useState(fresh)
  const freshItem = () => ({ typed: '', sel: '', picked: [] as number[], status: 'idle' as 'idle' | 'ok' | 'wrong', tried: false, wrongFirst: false, revealed: false, medal: false })
  const [it, setIt] = useState(freshItem)
  const [mode, setMode] = useState<'write' | 'blocks'>(isTr ? 'blocks' : 'write')
  const [burst, setBurst] = useState(0)
  const inputRef = useRef<HTMLInputElement>(null)
  useShowFeedback(it.status === 'idle' ? '' : `${it.status}${run.i}`)
  const cur = items[Math.min(run.i, n - 1)]
  const q = cur?.t === 'write' ? cur.q : null
  const ok = it.status === 'ok'
  const wrong = it.status === 'wrong'
  const inChal = isTr && run.challenge === true && run.i >= chalFrom && chalFrom >= 0
  const offer = isTr && chalFrom >= 0 && run.i === chalFrom && run.challenge === null && !run.done
  const [canSpeak] = useState(() => speechSupported())
  const speechOn = canSpeak && !!q?.speech && mode === 'write'
  const ds = useDrillSpeech(t => setIt(p => (p.status === 'ok' ? p : { ...p, typed: t, status: 'idle' })))
  const listening = ds.rec.listening
  // Bloklar: cevabın kelimeleri + 2 şaşırtmaca (cevapta olmayan)
  const bank = useMemo(() => {
    if (!q) return [] as { w: string; id: number }[]
    const words = firstAlt(q.expected).split(/\s+/).filter(Boolean)
    const have = new Set(words.map(ksWord))
    const dis = ksShuffle(pool.filter(w => !have.has(ksWord(w))), run.i + 3).slice(0, 2)
    return ksShuffle([...words, ...dis].map((w, id) => ({ w, id })), run.i + 11)
  }, [q, pool, run.i])
  const typedAnswer = mode === 'blocks' && q ? it.picked.map(id => bank.find(b => b.id === id)?.w ?? '').join(' ') : it.typed
  const hint = wrong && q && mode === 'write' ? deps.answerHint(q.expected, it.typed) : null
  function reset(nextMode?: 'write' | 'blocks') { ds.reset(); setIt(freshItem()); if (nextMode) setMode(nextMode) }
  function check() {
    if (!cur || ok) return
    let good: boolean
    if (cur.t === 'choice') { if (!it.sel) return; good = it.sel === cur.c.ans }
    else {
      if (!typedAnswer.trim()) return
      good = deps.answerHint(cur.q.expected, typedAnswer).allOk
      if (speechOn && ds.heard) {
        activitySpeech({ question_id: `${topic.id}|${card}|${run.i + 1}`, question_text: `${isTr ? 'Çeviri' : 'Drill'}: ${cur.q.cue}`, question_type: 'fixed', raw_text: ds.heard, confirmed_text: it.typed.trim(), input_mode: 'voice', result: good ? 'correct' : 'wrong' })
      }
    }
    if (!it.tried) {
      activityStat(card, s => {
        bump(s, good ? 'ok' : 'hard')
        if (cur.t === 'write' && cur.q.topicId) {
          const ids: string[] = Array.isArray(s.topics) ? s.topics : (s.topics = [])
          if (!ids.includes(cur.q.topicId) && ids.length < 200) ids.push(cur.q.topicId)
          if (!good) {
            const h = s.hard_topics && typeof s.hard_topics === 'object' ? s.hard_topics : (s.hard_topics = {})
            const e = h[cur.q.topicId] || (h[cur.q.topicId] = { label: cur.q.topicLabel || cur.q.topicId, n: 0 })
            e.n = (Number(e.n) || 0) + 1
          }
        }
      })
    }
    // Drill'de doğru yapı kurulunca cümle kendiliğinden okunur
    if (good && !isTr) sayEn(doneSentence(cur))
    const medal = good && inChal && mode === 'write' && !it.revealed
    if (good && (!it.tried || medal)) setBurst(Date.now())
    setIt(p => ({ ...p, status: good ? 'ok' : 'wrong', tried: true, wrongFirst: p.wrongFirst || (!p.tried && !good), medal }))
    if (good) setRun(r => ({ ...r, stars: r.stars + (it.tried ? 0 : 1), firstOk: r.firstOk + (it.tried ? 0 : 1), medals: r.medals + (medal ? 1 : 0) }))
  }
  function next() {
    if (run.i + 1 >= n) { ds.reset(); setRun(r => ({ ...r, done: true })); setBurst(Date.now()); onDone(); return }
    const ni = run.i + 1
    setRun(r => ({ ...r, i: ni }))
    reset(isTr ? (run.challenge === true && ni >= chalFrom ? 'write' : 'blocks') : 'write')
    window.setTimeout(() => inputRef.current?.focus(), 50)
  }
  const can = cur?.t === 'choice' ? !!it.sel : !!typedAnswer.trim()
  const stars = <span className="ks-stars">⭐ {run.stars}{run.medals ? ` · 🏅 ${run.medals}` : ''}</span>
  const dots2 = <span className="ks-dots2" aria-hidden="true">{items.map((_, j) => <i key={j} className={j === run.i && !run.done ? 'on' : j < run.i || run.done ? 'past' : ''} />)}</span>
  let body: ReactNode
  if (run.done) {
    body = <KsDone title="Süpersin!" lines={[`İlk denemede ${run.firstOk} / ${n} doğru`, ...(run.medals ? [<span key="m" className="medal">🏅 Meydan okumayı başardın! ({run.medals})</span>] : [])]} onAgain={() => { setRun(fresh()); reset(isTr ? 'blocks' : 'write') }} onBack={onBack} />
  } else if (offer) {
    body = (
      <div className="ks-done">
        <b>🏅</b><h2>Meydan okumaya var mısın?</h2>
        <p style={{ fontWeight: 700 }}>Son {n - run.i} cümleyi blok olmadan, kendin yaz ya da söyle.<br />Başarırsan madalya kazanırsın; başaramazsan hiçbir şey kaybetmezsin.</p>
        <div className="ks-btns">
          <button type="button" className="ks-sbtn" onClick={() => { setRun(r => ({ ...r, challenge: false })); reset('blocks') }}>🧩 Bloklarla devam</button>
          <button type="button" className="ks-btn" onClick={() => { setRun(r => ({ ...r, challenge: true })); reset('write') }}>✍️ Evet, yazarak yaparım</button>
        </div>
      </div>
    )
  } else if (cur) {
    const intro = cur.t === 'choice'
      ? <div className="ks-intro"><span className="ks-num">{run.i + 1}</span><span><small>HIZLI TUR</small><h2>Doğru olanı seç</h2></span>{stars}</div>
      : isTr
        ? <div className="ks-intro"><span className="ks-num">{run.i + 1}</span><span><small>{inChal ? '🏅 MEYDAN OKUMA' : 'İNGİLİZCEYE ÇEVİR'}</small><h2>“<SayText text={cur.q.cue} />”</h2></span>{stars}</div>
        : <div className="ks-intro"><span className="ks-num">{run.i + 1}</span><span><small>CÜMLEYİ KUR</small><h2>Cümleyi kendin kur</h2></span>{stars}</div>
    let work: ReactNode = null
    if (cur.t === 'choice') {
      const c = cur.c
      work = (
        <>
          <div className="ks-qcard">
            <small>{c.pic ? 'RESME BAK' : 'DOĞRU OLANI SEÇ'}</small>
            {c.pic && <img className="ks-qpic" src={picSrc(c.pic)} alt="" />}
            <div className="ks-cue">{c.q.split('___').map((p, k, a) => <span key={k}>{ksInline(p)}{k < a.length - 1 && <b>{ok ? c.ans : '___'}</b>}</span>)}</div>
          </div>
          <div className="ks-big">
            {ksShuffle(c.opts, run.i * 5 + 1).map(o => (
              <button type="button" key={o} className={ok && o === c.ans ? 'ok' : wrong && o === it.sel ? 'no' : o === it.sel ? 'sel' : ''}
                onClick={() => { if (!ok) setIt(p => ({ ...p, sel: o, status: 'idle' })) }}>{o}</button>
            ))}
          </div>
        </>
      )
    } else {
      const qq = cur.q
      const toggle = (
        <div className="ks-tog" role="group" aria-label="Cevap biçimi">
          <button type="button" aria-pressed={mode === 'blocks'} onClick={() => { if (!ok) { ds.reset(); setMode('blocks'); setIt(p => ({ ...p, status: 'idle', picked: [] })) } }}>🧩 Bloklarla</button>
          <button type="button" aria-pressed={mode === 'write'} onClick={() => { if (!ok) { setMode('write'); setIt(p => ({ ...p, status: 'idle', typed: '' })) } }}>✍️ Yazarak</button>
        </div>
      )
      const used = new Set(it.picked)
      work = (
        <>
          {!isTr && (
            <div className="ks-qcard">
              <small>{qq.instruction.toLocaleUpperCase('tr')}</small>
              {qq.model && <div className="ks-model"><SayBtn text={ksPlain(qq.model)} /> {qq.stage === 'transformation' ? 'Bu cümleyi değiştir:' : 'Örnek:'} <b>{deps.renderInline(qq.model)}</b></div>}
              <div className="ks-cue"><SayText text={qq.cue} /></div>
            </div>
          )}
          {toggle}
          {mode === 'blocks' ? (
            <>
              <div className={'ks-line' + (it.picked.length ? '' : ' empty') + (ok ? ' ok' : wrong ? ' no' : '')}>
                {it.picked.map(id => <button type="button" key={id} className="ks-blk" onClick={() => { if (!ok) setIt(p => ({ ...p, picked: p.picked.filter(x => x !== id), status: 'idle' })) }}>{bank.find(b => b.id === id)?.w}</button>)}
              </div>
              <div className="ks-bank">
                {bank.map(b => <button type="button" key={b.id} className={'ks-blk' + (used.has(b.id) ? ' used' : '')} disabled={ok} onClick={() => setIt(p => ({ ...p, picked: [...p.picked, b.id], status: 'idle' }))}>{b.w}</button>)}
              </div>
            </>
          ) : (
            <>
              <label className="ks-lbl" htmlFor="ks-drill">{speechOn ? 'Cevabın · yaz ya da mikrofona söyle' : 'Cevabın'}</label>
              <div className="ks-inrow">
                <input id="ks-drill" ref={inputRef} className={'ks-in1' + (ok ? ' ok' : wrong ? ' no' : '')} value={it.typed} readOnly={ok}
                  onChange={e => { const v = e.target.value; setIt(p => ({ ...p, typed: v, status: p.status === 'ok' ? 'ok' : 'idle' })) }}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); if (ok) next(); else check() } }}
                  placeholder={speechOn ? 'Yaz ya da söyle…' : 'Buraya yaz…'} autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} />
                {speechOn && !ok && <button type="button" className={'ks-mic sm' + (listening ? ' on' : '')} onClick={() => ds.rec.toggle()} aria-label={listening ? 'Dinlemeyi durdur' : 'Mikrofonla söyle'}>{listening ? KS_STOP : ksMic(26)}</button>}
              </div>
              {speechOn && !ok && listening && <div className="ks-box info">Dinliyorum… Şimdi söyle!{ds.rec.interim && <div style={{ fontWeight: 700 }}>{ds.rec.interim}</div>}</div>}
              {speechOn && !ok && !listening && ds.rec.errorText && <div className="ks-box warn">{ds.rec.errorText}</div>}
              {speechOn && !ok && !listening && ds.heard && !wrong && (
                <div className="ks-box info">Bunu mu söyledin?<div><HighlightedSentence text={ds.heard} size={22} /></div><span style={{ fontSize: 13, fontWeight: 700 }}>Doğruysa Kontrol et'e bas. Değilse kutuda düzelt.</span></div>
              )}
              {hint && (hint.extra
                ? <div className="ks-box no">Cümlenin sonunda fazladan kelime var.</div>
                : <div className="ks-hint">{hint.parts.map((p, k) => <span key={k} className={p.kind === 'ok' ? 'ok' : p.kind === 'hint' ? 'h' : 'm'}>{p.kind === 'ok' ? p.word : p.kind === 'hint' ? `${p.word[0]}${'_'.repeat(Math.max(1, p.word.length - 1))}` : '•'.repeat(Math.max(2, Math.min(8, p.word.length)))}</span>)}</div>)}
            </>
          )}
          {KIDS_CEVIRI_IPUCU && isTr && qq.tip && <div className="ks-ttip">{KS_BRAIN}<span><SayText text={qq.tip} /></span></div>}
        </>
      )
    }
    const ans = cur.t === 'choice' ? cur.c.ans : deps.showExpected(cur.q.expected)
    body = (
      <>
        {intro}{dots2}{work}
        {ok && <div className="ks-box ok">{it.medal ? '🏅 Meydan okumayı başardın!' : `⭐ ${okText(it.wrongFirst)}`} <SayBtn text={doneSentence(cur)} /></div>}
        {wrong && <div className="ks-box no">Neredeyse! Bir daha dene.</div>}
        {it.revealed && !ok && <div className="ks-box ans"><SayBtn text={doneSentence(cur)} /> Cevap: {ans} <span style={{ fontWeight: 700 }}>— şimdi sen {cur.t === 'choice' ? 'seç' : mode === 'blocks' ? 'kur' : 'yaz'}</span></div>}
      </>
    )
  }
  const meta = isTr
    ? { eb: 'CÜMLEYİ KUR', ti: 'Çeviri', note: 'Türkçe cümleyi İngilizce kur.' }
    : { eb: 'OYNA VE PEKİŞTİR', ti: 'Drill', note: 'Doğru cevabı bul, sonra cümleyi kendin kur.' }
  return (
    <KsShell topic={topic} card={card} eyebrow={meta.eb} title={meta.ti} note={meta.note} step={step} onBack={() => { ds.reset(); onBack() }}>
      <div className="ks-lay">
        <KsScene m={m} label={`ÜNİTE · ${topic.title.toLocaleUpperCase('tr')}`} cap={isTr ? 'Türkçeden İngilizceye' : 'Oyna ve pekiştir'} />
        <section className="ks-work">
          <div className="ks-body">{body}</div>
          {!run.done && !offer && (
            <div className="ks-foot">
              {!ok && it.wrongFirst && !it.revealed && <button type="button" className="ks-ghost" onClick={() => setIt(p => ({ ...p, revealed: true }))}>Cevabı göster</button>}
              <span className="ks-fb" />
              {ok
                ? <button type="button" className={'ks-btn' + (run.i + 1 >= n ? ' fin' : '')} onClick={next}>{run.i + 1 >= n ? 'Bitir' : 'Sonraki'} ›</button>
                : <button type="button" className="ks-btn" disabled={!can || wrong} onClick={check}>Kontrol et ›</button>}
            </div>
          )}
        </section>
      </div>
      <Confetti burst={burst} />
    </KsShell>
  )
}

// ═══════════════════════════════════════════════════════════════════════════
// Panelin tamamı: ana ekran → konu haritası → kart; yuva. Telefonun geri tuşu
// bir üst ekrana döner; geri dönünce ekran kaldığı kaydırma yerinden açılır.
// ═══════════════════════════════════════════════════════════════════════════
type Nav = { topic: string | null; card: KCard | null; nest: boolean }
const depthOf = (n: Nav) => (n.card ? 2 : n.topic || n.nest ? 1 : 0)
const HOME: Nav = { topic: null, card: null, nest: false }

// Tablet dik tutulursa: "Tableti yan çevir" (yalnızca dokunmatik, en az 600px
// genişlikte dik ekranda; telefonlar ve bilgisayar etkilenmez – 1 Aralık)
const ROT_CSS = `
.kd-rot{display:none}
@media (orientation:portrait) and (min-width:600px) and (pointer:coarse){
 .kd-rot{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;padding:24px;background-size:cover;background-position:center 22%}
 .kd-rot>div{display:flex;flex-direction:column;align-items:center;gap:10px;max-width:420px;padding:28px 30px;border-radius:30px;background:rgba(255,253,244,.96);box-shadow:0 18px 40px rgba(0,0,0,.3);text-align:center;font-family:'Nunito',system-ui,sans-serif}
 .kd-rot b{display:block;font-size:64px;line-height:1;animation:kdrot 2.4s ease-in-out infinite}
 .kd-rot h2{margin:0;font:600 30px 'Fredoka',sans-serif}
 .kd-rot p{margin:0;font-size:17px;font-weight:700;opacity:.75}
}
@keyframes kdrot{0%,30%{transform:rotate(0)}60%,100%{transform:rotate(-90deg)}}
@media (prefers-reduced-motion: reduce){.kd-rot b{animation:none}}
`
function RotateHint({ area }: { area: ChildArea }) {
  const ocean = isOcean(area)
  // 19 Aralık: eski orman resmi kalktı → düz zemin (okyanusta eski resim)
  return (
    <div className="kd-rot" role="alert" style={ocean ? { backgroundImage: `url(${OCEAN_IMG})`, color: '#123c50' } : { background: '#eef4ec', color: '#26304a' }}>
      <style>{ROT_CSS}</style>
      <div><b aria-hidden="true"><svg width="64" height="64" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><rect x="6" y="2.5" width="12" height="19" rx="2.5" /><path d="M10.5 18.5h3" /></svg></b><h2>Tableti yan çevir</h2><p>Yatay tutunca harita ve dersler daha güzel görünür.</p></div>
    </div>
  )
}

export function KidsArea(props: Parameters<typeof KidsAreaInner>[0]) {
  // Hava: maskot sayfasında çocuğun satırlarından ilk dolu olan (P47). Mevsim tarihe göre (KidsSky).
  const rows = useMemo(() => rowsFor(props.mascotRows, DEFAULT_MASCOT_ROWS, props.childArea), [props.mascotRows, props.childArea])
  const cell = (k: 'hava') => rows.find(r => (r[k] ?? '').trim())?.[k]
  // Yatay kilit: yalnızca yüklü uygulamada / tam ekranda işler; tarayıcıda dik
  // tutulan tablette "Tableti yan çevir" ekranı çıkar (RotateHint)
  useEffect(() => {
    const o = (window.screen as unknown as { orientation?: { lock?: (x: string) => Promise<void>; unlock?: () => void } }).orientation
    try { void o?.lock?.('landscape')?.catch(() => undefined) } catch { /* desteklenmiyor */ }
    return () => { try { o?.unlock?.() } catch { /* desteklenmiyor */ } }
  }, [])
  return (
    <AreaCtx.Provider value={props.childArea}>
      <SceneProvider ocean={isOcean(props.childArea)} weatherCell={cell('hava')}>
        <KidsAreaInner {...props} />
        <RotateHint area={props.childArea} />
      </SceneProvider>
    </AreaCtx.Provider>
  )
}

function KidsAreaInner({ childName, childArea, account, topics: rawTopics, deps, brainItems, brainStatus, unut, showMemory, persist, scenario = 'start', childView = false, onBrain, onMemory, onExit, homeScroll, mascotRows, giftRows, balloonRows }: {
  childName: string
  childArea: ChildArea
  mascotRows?: KMascotRow[]   // Sheets "maskot" (yoksa hazır liste)
  giftRows?: KGiftRow[]       // Sheets "hediyeler" (yoksa hazır liste)
  balloonRows?: KBalloonRow[] // Sheets "balonlar" (isteğe bağlı; yoksa Sahne balonsuz)
  account: Account
  topics: KidsTopic[]
  deps: KidsDeps
  brainItems: MemoryItem[]
  brainStatus: string
  unut: UnutState
  showMemory: boolean
  persist: boolean      // false: öğretmen önizliyor, hiçbir şey kaydedilmez
  scenario?: KidsScenario   // yalnızca önizlemede: giriş ekranındaki durum seçici
  childView?: boolean       // yalnızca önizlemede: "Çocuğun gözüyle" – ekran çocuğunkiyle aynı (örnek içerik, kilitli üniteler, hâl düğmeleri yok); yine hiçbir şey kaydedilmez
  onBrain: () => void
  onMemory: () => void
  onExit: () => void
  homeScroll: { current: number }
}) {
  const theme = THEMES[childArea]
  // Hediyeler tablodan (sırayla); maskotun hâli aşağıda kupaya göre
  const gifts = useMemo(() => rowsFor(giftRows, DEFAULT_GIFT_ROWS, childArea), [giftRows, childArea])
  const stagesRows = useMemo(() => rowsFor(mascotRows, DEFAULT_MASCOT_ROWS, childArea), [mascotRows, childArea])
  const mBase = useMemo<Mascot>(() => {
    const b = MASCOTS[childArea]
    return gifts.length ? { ...b, rewards: gifts.map(g => ({ img: g.gorsel.trim() || 'gift', name: g.ad || g.en, en: g.en.trim() || undefined })) } : b
  }, [childArea, gifts])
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
  const teacher = !persist && !childView
  const topics = useMemo(() => (persist ? rawTopics : teacher ? scenarioTopics(rawTopics, scenario).map(withPreviewSamples) : scenarioTopics(rawTopics, scenario)), [rawTopics, persist, teacher, scenario])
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
    return t0 ? { topic: t0.id, gift: giftIndex(t0, mBase) } : null
  })

  const vis = useMemo(() => visibleTopics(topics, done), [topics, done])
  const counts = useMemo(() => countRewards(topics, done, mBase), [topics, done, mBase])
  // Maskotun o anki hâli: maskot sayfasında kupa eşiği ulaşılan son satır
  const m = useMemo(() => withStage(mBase, stagesRows, counts.trophies), [mBase, stagesRows, counts.trophies])
  const current = vis.find(v => v.inf.status !== 'complete') ?? vis[vis.length - 1] ?? null
  // Haritadaki üniteler: çocukta yalnızca görünenler; öğretmen önizlemesinde
  // sonraki üniteler de kilitli olarak (çocuk hiç görmez)
  const openTopics = useMemo(() => topics.filter(t => !t.locked), [topics])
  const nodes: MapNode[] = useMemo(() => (!teacher
    ? vis.map(v => ({ ...v, future: false }))
    : openTopics.map((t, i) => ({ t, inf: unitInfo(t, done), future: i >= vis.length }))), [teacher, vis, openTopics, done])

  const topic = nav.topic ? topics.find(t => t.id === nav.topic) ?? null : null
  const tInf = topic ? unitInfo(topic, done) : null
  // Konu tablodan kalktıysa ya da kilitlendiyse ana ekrana dön
  useEffect(() => { if (nav.topic && (!topic || topic.locked)) setNav(HOME) }, [nav.topic, topic])

  // Kutlanmamış, öğretmenin "tamam" dediği konu (kart açık değilken gösterilir)
  const finaleTopic = !nav.card && !surprise && !nav.nest ? vis.find(v => v.inf.status === 'complete' && !v.inf.celebrated)?.t ?? null : null
  const grewTo = (() => {
    if (!finaleTopic) return null
    const now = mascotRowAt(stagesRows, counts.trophies), before = mascotRowAt(stagesRows, counts.trophies - 1)
    return now.row && now.idx > before.idx ? (now.row.ad || null) : null
  })()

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
    const stops = tInf?.stops ?? []
    const step = `${Math.max(1, stops.indexOf(k) + 1)} / ${Math.max(1, stops.length)}`
    const screen = k === 'grammar' ? <KidsGrammar topic={topic} m={m} step={step} onBack={back} onDone={onDone} />
      : k === 'listen' ? <KidsListen topic={topic} m={m} step={step} onBack={back} onDone={onDone}
        balloons={(balloonRows ?? []).filter(b => b.unite.trim().toLocaleLowerCase('tr') === topic.id.trim().toLocaleLowerCase('tr'))} />
      : k === 'dictation' ? <KidsDictation topic={topic} m={m} step={step} onBack={back} onDone={onDone} />
      : k === 'drill' ? <KidsDrill topic={topic} m={m} deps={deps} step={step} onBack={back} onDone={onDone} />
      : k === 'translate' ? <KidsDrill key="translate" topic={topic} m={m} deps={deps} step={step} onBack={back} onDone={onDone} card="translate" />
      : <KidsShadowing topic={topic} m={m} step={step} onBack={back} onDone={onDone} />
    return <HomeCtx.Provider value={goHome}><ExitCtx.Provider value={onExit}>{screen}</ExitCtx.Provider></HomeCtx.Provider>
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
    return pokeRoot(<NestPage m={m} life={life} counts={counts} preview={teacher} onBack={back} />)
  }
  if (topic && tInf) {
    return pokeRoot(
      <>
        <UnitPage topic={topic} num={Math.max(1, openTopics.findIndex(t => t.id === topic.id) + 1)} inf={tInf} m={m} childName={childName}
          onStart={k => { life.poke(); open({ topic: topic.id, card: k, nest: false }) }}
          onBack={back} onExit={onExit} />
        {overlays}
      </>
    )
  }
  return pokeRoot(
    <>
      <KidsHome childName={childName} m={m} life={life} nodes={nodes} current={current} counts={counts} preview={teacher} hold={showSurprise || !!finaleTopic}
        showMemory={showMemory} dueCount={unut.dueCount} homeScroll={homeScroll}
        onBrain={onBrain} onMemory={onMemory} onExit={onExit}
        onTopic={id => open({ topic: id, card: null, nest: false })}
        onNest={() => open({ topic: null, card: null, nest: true })} />
      {overlays}
    </>
  )
}

