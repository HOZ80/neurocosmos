import { useState, useRef, useEffect, useLayoutEffect, useMemo, lazy, Suspense } from 'react'
import PrivateShadowing from './PrivateShadowing'
import PrivateDictation from './PrivateDictation'
import SceneView from './SceneView'
import type { MemoryItem } from './memoryShared'
import { fetchBrain, listBrainPeople, addBrainItems } from './brainStore'
import type { BrainPerson } from './brainStore'
import { useUnutmama, UnutmamaView, UNUTMAMA_STUDENT_NAME } from './UnutmamaView'
import { restoreSession, getCachedAccount, signOut, canUseArea } from './auth'
import type { Account, AreaId } from './auth'
import LoginScreen from './LoginScreen'
import InstallButton from './InstallButton'
import StudentAdmin from './StudentAdmin'
import KitaplikReport from './KitaplikReport'
import { loadContent } from './readerData'
import LiveTeacher, { clearLiveTeacherNav } from './LiveTeacher'
import { useLiveStatus, LiveBanner, LiveOnlyHome, LiveStudentScreen } from './LiveStudent'
import { useActivityTracker, useActivityPlace } from './activityStore'
// App.tsx'ten ayrılan parçalar (bölme, Yükleme 1)
import type { EntryProfile, Level, Unit, View } from './app/types'
import { getUrlParam, levelFromUrl, screenDepth, unitFromUrl, viewFromUrl } from './app/urlState'
import { ENTRY_PROFILE_KEY } from './app/sessionPrefs'
import { BackBtn, DialogueView, LEVELS, LEVEL_META, MODULE_META, ModuleNoticeView } from './app/ui'
// Ekranlar (bölme, Yükleme 2)
import { EntryScreen } from './app/screens/EntryScreen'
import { DashboardView } from './app/screens/DashboardView'
import { UnitDetailView } from './app/screens/UnitDetailView'
import { GrammarView } from './app/screens/GrammarView'
import { AudioView } from './app/screens/AudioView'
import { DictationView } from './app/screens/DictationView'
import { DictationAllView } from './app/screens/DictationAllView'
import { ShadowingView } from './app/screens/ShadowingView'
import { ShadowingAllView } from './app/screens/ShadowingAllView'
// Drill ve çocuk paneli (bölme, Yükleme 3)
import { DrillView } from './app/screens/DrillView'
import { ChildDashboard } from './app/screens/ChildDashboard'
import { LibraryPanel } from './app/screens/LibraryPanel'
// İçerik yükleme ve kurma (bölme, Yükleme 4)
import { useSiteContent } from './app/useSiteContent'
import { buildKidsTopics, buildLevelUnits, moduleNotice, scenesForUnit } from './app/buildContent'

// Hafıza beyni (three.js içerir) — sadece Memory sayfası açılınca yüklenir.
const MemoryBrain = lazy(() => import('./MemoryBrain'))
// MY BRAIN beyinleri veritabanında (brainStore.ts; öğretmen ekranı: Öğrencileri yönet >
// öğrenci > Öğrenme sayfası). "Neurocosmos - Students Profiles" ve hafıza tabloları
// (Group A / Group B) arşivdir; site onları okumaz.
const EMPTY_MEMORY_ITEMS: MemoryItem[] = []
// Owner'ın My Brain listesinde öğretmenin kendi Unutmama beyni için iç kimlik
const UNUT_BRAIN_ID = '__unutmama__'

// ─── URL ile konum hafızası ─────────────────────────────────────────────────
// Refresh'te ve tarayıcının geri/ileri tuşlarında kaldığı yerde kalması için:
// mevcut ekran (seviye, görünüm, ünite, gramer sekmesi, soru) adres satırına
// yazılır; sayfa yeniden yüklendiğinde ya da geri/ileri tuşuna basıldığında
// buradan okunup ekran o hale geri getirilir.
// Öğrenci etkinliğinde ekranların kart adı (StudentActivity.tsx'teki ACTIVITY_CARDS ile aynı adlar)
const ACTIVITY_CARD: Record<View, string> = {
  dashboard: 'home', unit: 'unit', grammar: 'grammar', audio: 'audio', dictation: 'dictation', shadowing: 'shadowing',
  dictationAll: 'dictationAll', shadowingAll: 'shadowingAll', drill: 'drill', scene: 'scene', memory: 'brain', unutmama: 'memory', dialogue: 'dialogue',
}

// ─── Root App ─────────────────────────────────────────────────────────────────

export default function App() {
  const [level, setLevel] = useState<Level>(() => levelFromUrl(getUrlParam('lvl')))
  const [view, setView] = useState<View>(() => viewFromUrl(getUrlParam('view')))
  // Telefon (dar ekran): üst çubuk sıkışmasın diye daha dar düzen. Bilgisayarda değişmez.
  const [narrowNav, setNarrowNav] = useState(() => typeof window !== 'undefined' && window.innerWidth < 640)
  useEffect(() => {
    const fn = () => setNarrowNav(window.innerWidth < 640)
    window.addEventListener('resize', fn)
    return () => window.removeEventListener('resize', fn)
  }, [])
  const [selectedUnit, setSelectedUnit] = useState<Unit | null>(() => unitFromUrl(getUrlParam('u')))
  const [selectedQuestionIndex, setSelectedQuestionIndex] = useState<number | null>(() => {
    const v = getUrlParam('q')
    const n = v ? parseInt(v, 10) : NaN
    return Number.isFinite(n) ? n : null
  })
  const [selectedGrammarSlot, setSelectedGrammarSlot] = useState<number>(() => {
    const v = getUrlParam('gs')
    const n = v ? parseInt(v, 10) : NaN
    return Number.isFinite(n) && n > 0 ? n : 1
  })

  // Adres ↔ ekran senkronizasyonu. isRestoringFromUrl: geri/ileri tuşuyla
  // gelen bir değişiklikte adresi tekrar yazmamak için (sonsuz döngü olmasın).
  const isRestoringFromUrl = useRef(false)
  const didMountUrlSync = useRef(false)

  useEffect(() => {
    function onPopState() {
      isRestoringFromUrl.current = true
      setLevel(levelFromUrl(getUrlParam('lvl')))
      setView(viewFromUrl(getUrlParam('view')))
      setSelectedUnit(unitFromUrl(getUrlParam('u')))
      const q = getUrlParam('q')
      const qn = q ? parseInt(q, 10) : NaN
      setSelectedQuestionIndex(Number.isFinite(qn) ? qn : null)
      const gs = getUrlParam('gs')
      const gsn = gs ? parseInt(gs, 10) : NaN
      setSelectedGrammarSlot(Number.isFinite(gsn) && gsn > 0 ? gsn : 1)
    }
    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    if (isRestoringFromUrl.current) { isRestoringFromUrl.current = false; return }
    const params = new URLSearchParams()
    params.set('lvl', level)
    params.set('view', view)
    if (selectedUnit) params.set('u', String(selectedUnit.id))
    if (view === 'grammar') params.set('gs', String(selectedGrammarSlot))
    if (selectedQuestionIndex !== null) params.set('q', String(selectedQuestionIndex))
    const newUrl = `${window.location.pathname}?${params.toString()}`
    if (!didMountUrlSync.current) {
      didMountUrlSync.current = true
      window.history.replaceState(null, '', newUrl)
    } else {
      window.history.pushState(null, '', newUrl)
    }
  }, [level, view, selectedUnit, selectedGrammarSlot, selectedQuestionIndex])

  // ── Geri dönüşte kaydırma yerini koru ──
  // Her ekranda ne kadar aşağı kaydırıldığı ekran bazında hatırlanır. Bir üst
  // ekrana geri dönüldüğünde (geri ok, breadcrumb, tarayıcı geri tuşu) o ekran
  // en son bırakıldığı kaydırma yerinde açılır. İleri girişlere dokunulmaz.
  const mainRef = useRef<HTMLElement>(null)
  const scrollPosRef = useRef<Record<string, number>>({})
  const prevScreenRef = useRef<{ key: string; depth: number } | null>(null)
  const screenKey = [level, view, selectedUnit?.id ?? '', view === 'grammar' ? selectedGrammarSlot : '', selectedQuestionIndex ?? ''].join('|')
  useLayoutEffect(() => {
    const depth = screenDepth(view)
    const prev = prevScreenRef.current
    prevScreenRef.current = { key: screenKey, depth }
    if (!prev || prev.key === screenKey) return undefined
    if (depth >= prev.depth) return undefined
    const target = scrollPosRef.current[screenKey]
    const el = mainRef.current
    if (!el || !target) return undefined
    el.scrollTop = target
    if (Math.abs(el.scrollTop - target) < 2) return undefined
    // İçerik (ör. Sheet'ten gelen liste) henüz tam yüklenmemiş olabilir — kısa süre tekrar dene.
    let tries = 0
    const t = window.setInterval(() => {
      tries++
      el.scrollTop = target
      if (Math.abs(el.scrollTop - target) < 2 || tries >= 30) window.clearInterval(t)
    }, 50)
    return () => window.clearInterval(t)
  }, [screenKey])

  // ── PWA yükleme: düğme ve rehber InstallButton.tsx'te ──

  // ── Hesap (Supabase girişi, bkz. auth.ts) ──
  // Telefonda kayıtlı oturum varsa önce onunla açılır, arka planda doğrulanır.
  const [account, setAccount] = useState<Account | null>(() => getCachedAccount())
  const [authChecked, setAuthChecked] = useState(false)
  const [showStudentAdmin, setShowStudentAdmin] = useState(false)
  useEffect(() => {
    let cancelled = false
    restoreSession().then(a => {
      if (cancelled) return
      setAccount(a)
      setAuthChecked(true)
    })
    // Eski Kişisel alan kilidinin tarayıcıda kalan izi temizlenir.
    try { localStorage.removeItem('nc_private_unlocked') } catch {}
    return () => { cancelled = true }
  }, [])
  const isTeacher = !!account && account.active && account.role === 'teacher'

  // ── Canlı Ders ──
  // Hangi canlı ders ekranının açık olduğu sekme boyunca hatırlanır; sayfa
  // yenilenince aynı ekrana dönülür.
  // Değer: 'teacher' ya da 'student:<ders kimliği>' (öğrenci katıldığı derste
  // kalır; ders bitince ekranında "Ders bitti" görür, kendisi çıkar).
  const liveStatus = useLiveStatus(account)
  const [liveView, setLiveView] = useState<string | null>(() => {
    try {
      const v = sessionStorage.getItem('nc_live_view')
      return v === 'teacher' || (v && v.startsWith('student:')) ? v : null
    } catch { return null }
  })
  function openLive(v: string | null) {
    setLiveView(v)
    try { if (v) sessionStorage.setItem('nc_live_view', v); else sessionStorage.removeItem('nc_live_view') } catch {}
  }
  const liveJoinedSession = liveView && liveView.startsWith('student:') ? liveView.slice(8) : null
  useEffect(() => {
    // Öğrenci artık bir sınıfta değilse canlı ders ekranı kapanır.
    if (liveJoinedSession && liveStatus.checked && !liveStatus.klass) openLive(null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveJoinedSession, liveStatus.checked, liveStatus.klass])

  // ── Giriş ekranı profili (bkz. EntryScreen) ──
  // Hangi kartla çalışıldığı. Sekme açık kaldıkça hatırlanır; kartın bu hesaba
  // açık olup olmadığı her zaman hesabın alan listesinden kontrol edilir.
  const [entryProfile, setEntryProfile] = useState<EntryProfile | null>(() => {
    try {
      const v = sessionStorage.getItem(ENTRY_PROFILE_KEY)
      return (v === 'A1' || v === 'A2' || v === 'owner' || v === 'child_omur' || v === 'child_oztug' || v === 'library') ? v : null
    } catch { return null }
  })

  // Hesap değişirse ya da kart artık bu hesaba açık değilse kart ekranına dön.
  useEffect(() => {
    if (!entryProfile) return
    if (!account || !canUseArea(account, entryProfile)) {
      setEntryProfile(null)
      try { sessionStorage.removeItem(ENTRY_PROFILE_KEY) } catch {}
    }
  }, [account, entryProfile])

  function chooseProfile(p: 'A1' | 'A2' | 'child_omur' | 'child_oztug' | 'library') {
    if (!canUseArea(account, p)) return
    setEntryProfile(p)
    try { sessionStorage.setItem(ENTRY_PROFILE_KEY, p) } catch {}
    // Çocuk profilleri Level/dashboard makinesinden geçmiyor — ayrı bir
    // panel render ediliyor (bkz. ChildDashboard, App() içindeki dönüş).
    if (p === 'A1' || p === 'A2') {
      setLevel(p)
      setSelectedUnit(null)
    }
  }

  // Owner kartı: yalnızca öğretmen hesabına açık, ayrı şifre yok.
  function chooseOwner() {
    if (!canUseArea(account, 'owner')) return
    setEntryProfile('owner')
    try { sessionStorage.setItem(ENTRY_PROFILE_KEY, 'owner') } catch {}
    setLevel('P')
    setSelectedUnit(null)
  }

  // Grup içinden EntryScreen'e dönüş — profili ve sessionStorage'ı temizler.
  function handleExitToEntry() {
    setEntryProfile(null)
    try { sessionStorage.removeItem(ENTRY_PROFILE_KEY) } catch {}
    setSelectedUnit(null)
    setView('dashboard')
  }

  // Hesaptan tamamen çıkış — telefon artık hatırlamaz, giriş ekranı gelir.
  function handleLogout() {
    handleExitToEntry()
    openLive(null)
    clearLiveTeacherNav()
    setShowStudentAdmin(false)
    setAccount(null)
    signOut()
  }

  // Tablolardan gelen içerik (100Q, Grammar, Units + altyazılar, Drill, Scene):
  // yükleme app/useSiteContent.ts'te, ünite listelerinin kurulması app/buildContent.ts'te.
  const content = useSiteContent()
  const { grammarSheetData, unitsSheetData, unitsSettled, drillSheetData, allCharacters } = content

  // ── My Brain: beyinler veritabanında (brainStore.ts) ──
  const [memoryStudentName, setMemoryStudentName] = useState<string | null>(null)
  const memoryEnabled = entryProfile === 'A1' || entryProfile === 'A2' || entryProfile === 'owner'
  // Unutmama: Owner kendi kartlarını, yetişkin öğrenciler kendilerine atanmış kartları görür.
  const studentUnut = !isTeacher && (entryProfile === 'A1' || entryProfile === 'A2')
  const unut = useUnutmama(account?.id ?? null, entryProfile === 'owner' || studentUnut, isTeacher)

  // Öğretmen için öğrenci hesapları (beyin listesi ve Kitaplık raporu)
  const [brainPeople, setBrainPeople] = useState<BrainPerson[] | null>(null)
  useEffect(() => {
    if (!memoryEnabled || !isTeacher) return
    listBrainPeople().then(setBrainPeople).catch(() => setBrainPeople([]))
  }, [memoryEnabled, isTeacher])

  // Kitap adları: My Brain'de kitap kodu (örn. K001) yerine kitabın adı yazsın
  const [bookTitles, setBookTitles] = useState<Record<string, string>>({})
  const wantsBookTitles = memoryEnabled || entryProfile === 'child_omur' || entryProfile === 'child_oztug'
  useEffect(() => {
    if (!wantsBookTitles) return
    loadContent()
      .then(c => { const t: Record<string, string> = {}; c.books.forEach(b => { if (b.code) t[b.code] = b.title || b.code }); setBookTitles(t) })
      .catch(() => { /* kod olarak görünür */ })
  }, [wantsBookTitles])

  // Bu girişte görülebilecek beyinler: öğrenci yalnızca kendi beynini görür. Öğretmen
  // Owner'da bir alanı açık her öğrenciyi (ardından kendi Unutmama beynini), A1/A2
  // önizlemesinde o alanın öğrencilerini görür.
  const visibleMemoryStudents: { id: string; name: string; library: boolean }[] = !memoryEnabled ? [] : !isTeacher
    ? (account ? [{ id: account.id, name: account.displayName, library: false }] : [])
    : [
        ...(brainPeople ?? [])
          .filter(p => (entryProfile === 'owner' ? p.areas.length > 0 : p.areas.includes(entryProfile as string)))
          .map(p => ({ id: p.id, name: p.name, library: p.areas.includes('library') })),
        ...(entryProfile === 'owner' && unut.status === 'ok' && unut.cards.length > 0
          ? [{ id: UNUT_BRAIN_ID, name: UNUTMAMA_STUDENT_NAME, library: false }]
          : []),
      ]
  const currentMemoryStudent = visibleMemoryStudents.find(s => s.name === memoryStudentName) ?? visibleMemoryStudents[0] ?? null
  const isUnutStudent = currentMemoryStudent?.id === UNUT_BRAIN_ID
  const currentBrainId = currentMemoryStudent && !isUnutStudent ? currentMemoryStudent.id : null

  const [memoryLoad, setMemoryLoad] = useState<{ id: string; status: 'loading' | 'ok' | 'error'; items: MemoryItem[] } | null>(null)
  const [brainTick, setBrainTick] = useState(0)
  useEffect(() => {
    if (!currentBrainId) return
    let cancelled = false
    setMemoryLoad(m => (m && m.id === currentBrainId ? m : { id: currentBrainId, status: 'loading', items: EMPTY_MEMORY_ITEMS }))
    fetchBrain(currentBrainId)
      .then(items => { if (!cancelled) setMemoryLoad({ id: currentBrainId, status: 'ok', items }) })
      .catch(() => {
        if (!cancelled) setMemoryLoad(m => (m && m.id === currentBrainId && m.status === 'ok' ? m : { id: currentBrainId, status: 'error', items: EMPTY_MEMORY_ITEMS }))
      })
    return () => { cancelled = true }
  }, [currentBrainId, brainTick])

  const memoryReady = !!memoryLoad && memoryLoad.id === currentBrainId
  const memoryStatus: 'loading' | 'ok' | 'error' = isUnutStudent ? unut.status : (memoryReady ? memoryLoad!.status : 'loading')
  const memoryItems: MemoryItem[] = isUnutStudent ? unut.memoryItems : (memoryReady ? memoryLoad!.items : EMPTY_MEMORY_ITEMS)
  // Öğretmen ekranındaki Kitaplık raporu: seçili öğrencinin Kitaplık'ı açıksa
  const reportAccount = entryProfile === 'owner' && currentMemoryStudent && !isUnutStudent && currentMemoryStudent.library ? currentMemoryStudent : null
  // Kitaplık raporundan "Beyne ekle": seçili öğrencinin beyninin en sonuna ekler, sonra beyni yeniden okur
  async function addToCurrentBrain(items: MemoryItem[]) {
    if (!currentBrainId) return
    await addBrainItems(currentBrainId, items)
    setBrainTick(t => t + 1)
  }
  const memoryCounts: Record<string, number> = {}
  memoryItems.forEach(it => { memoryCounts[it.unit] = (memoryCounts[it.unit] ?? 0) + 1 })
  const memoryUnitTitles: Record<string, string> = { ...bookTitles }
  if (unitsSheetData) {
    Object.values(unitsSheetData.unitsByLevel).flat().forEach(u => { if (u.unit_id && u.unit_title) memoryUnitTitles[u.unit_id] = u.unit_title })
  }

  // Öğrencinin Öğrenme sayfasındaki Drill bölümü için konu adları (konu kimliği → konu adı)
  const drillLabels = useMemo(() => {
    const out: Record<string, string> = {}
    if (drillSheetData) Object.values(drillSheetData).flat().forEach(t => { if (t.id && t.label) out[t.id] = t.label })
    return out
  }, [drillSheetData])

  function noticeView(u: Unit, key: keyof typeof MODULE_META): React.ReactElement | null {
    const n = moduleNotice(content, level, u, key)
    if (!n) return null
    return <ModuleNoticeView unit={u} moduleKey={key} loading={n === 'loading'} onBack={() => setView('unit')} />
  }

  const units = buildLevelUnits(content, level)

  const selectedUnitLive = selectedUnit ? units.find(u => u.id === selectedUnit.id) ?? selectedUnit : null
  const selectedQuestion = selectedUnitLive?.questionChain && selectedQuestionIndex !== null
    ? selectedUnitLive.questionChain[selectedQuestionIndex]
    : undefined

  function goUnit(u: Unit) { setSelectedUnit(u); setSelectedQuestionIndex(null); setView('unit') }
  function goModule(m: keyof typeof MODULE_META) { setSelectedQuestionIndex(null); setView(m as View) }
  function goGrammar(slot: number) { setSelectedGrammarSlot(slot); setSelectedQuestionIndex(null); setView('grammar') }
  function goQuestion(i: number) { setSelectedQuestionIndex(i); setView('grammar') }
  function goDialogue(i: number) { setSelectedQuestionIndex(i); setView('dialogue') }
  function goDictationAll() { setSelectedQuestionIndex(null); setView('dictationAll') }
  function goShadowingAll() { setSelectedQuestionIndex(null); setView('shadowingAll') }
  function goDrill() { setSelectedQuestionIndex(null); setView('drill') }
  function goScene() { setSelectedQuestionIndex(null); setView('scene') }
  function goMemory() { setSelectedUnit(null); setSelectedQuestionIndex(null); setView('memory') }
  function goUnutmama() { setSelectedUnit(null); setSelectedQuestionIndex(null); setView('unutmama') }
  function goHome() { setView('dashboard'); setSelectedUnit(null); setSelectedQuestionIndex(null) }

  // Owner → her tab açık.
  // Diğer profiller → sadece kendi level'ları açık, geri kalanı kilitli görünür.
  // Yeni kullanıcı/level eklenince bu map'e satır eklenir — yapı hazır.
  const PROFILE_ALLOWED_LEVELS: Record<string, Level[]> = {
    A1:    ['A1'],
    A2:    ['A2'],
    // İleride: B1: ['B1'], B2: ['B2'] gibi genişletilir
  }
  // Öğretmen → her sekme açık. Öğrenci → hesabının alan listesindeki
  // gruplar (A1/A2) açık; B1, B2 ve Kişisel (P) kilitli görünür.
  function isTabAvailable(l: Level): boolean {
    if (!entryProfile || !account) return false
    if (isTeacher) return true
    if (l === 'P') return canUseArea(account, 'owner')
    if (l === 'A1' || l === 'A2') return canUseArea(account, l)
    return false
  }

  // Adres çubuğundan (elle yazılıp sayfa yenilenerek, ya da geri/ileri
  // tuşuyla) profile kapalı bir seviyeye girilmiş olabilir — tab bar'daki
  // tıklama bunu zaten engelliyor ama URL o kontrolü atlayabiliyor. Böyle bir
  // durum tespit edilirse profili kendi seviyesine ve dashboard'a geri döndür.
  useEffect(() => {
    if (!entryProfile || entryProfile === 'owner' || entryProfile === 'child_omur' || entryProfile === 'child_oztug' || entryProfile === 'library') return
    if (isTabAvailable(level)) return
    const fallback = PROFILE_ALLOWED_LEVELS[entryProfile]?.[0] ?? 'A1'
    setLevel(fallback)
    setView('dashboard')
    setSelectedUnit(null)
    setSelectedQuestionIndex(null)
  }, [entryProfile, level, account])

  const breadcrumbs = [
    { label: LEVEL_META[level].code, onClick: () => { setView('dashboard'); setSelectedUnit(null) } },
    ...(selectedUnitLive ? [{ label: selectedUnitLive.unitLabel ?? `Unit ${selectedUnitLive.id}`, onClick: () => { setView('unit'); setSelectedQuestionIndex(null) } }] : []),
    ...(view !== 'dashboard' && view !== 'unit' ? [{ label: view === 'dictationAll' ? 'Dictation All' : view === 'shadowingAll' ? 'Shadowing All' : view === 'drill' ? 'Drill' : view === 'scene' ? 'Scene' : view === 'memory' ? 'My Brain' : view === 'unutmama' ? 'Memory' : view === 'dialogue' ? (selectedUnitLive?.dialogueChain?.[selectedQuestionIndex ?? -1]?.title ?? 'Dialogue') : (selectedQuestion?.label ?? MODULE_META[view as keyof typeof MODULE_META]?.label) }] : []),
  ]

  // ── Öğrenci etkinliği (activityStore.ts) ──
  // Yalnızca öğrenci hesabında çalışır; öğretmen hesabı ve önizlemeleri kaydedilmez.
  const activityUnit = selectedUnitLive ? (selectedUnitLive.unitId ?? `${level}-U${String(selectedUnitLive.id).padStart(2, '0')}`) : ''
  useActivityTracker(account && account.active && account.role === 'student' ? account.id : null)
  useActivityPlace(!account ? null
    : liveJoinedSession ? { card: 'live' }
    : !entryProfile ? { card: 'entry' }
    : entryProfile === 'child_omur' || entryProfile === 'child_oztug' ? { card: 'kids', level: 'Çocuk' }
    : entryProfile === 'library' ? { card: 'library', level: 'Kitaplık' }
    : {
        card: ACTIVITY_CARD[view] ?? view,
        level,
        unit: view === 'dashboard' || view === 'memory' || view === 'unutmama' ? '' : activityUnit,
      })

  // Giriş yapılmamış: telefonda kayıtlı oturum kontrol edilirken kısa bir
  // bekleme ekranı, ardından giriş ekranı.
  if (!account) {
    if (!authChecked) {
      return <div style={{ minHeight: '100vh', background: '#0F0B1E' }} />
    }
    return (
      <>
        <LoginScreen onSignedIn={a => { setAccount(a); setAuthChecked(true) }} />
      </>
    )
  }

  if (liveView === 'teacher' && isTeacher) {
    return <LiveTeacher onExit={() => { openLive(null); clearLiveTeacherNav() }} />
  }
  if (liveJoinedSession && !isTeacher && liveStatus.klass) {
    return <LiveStudentScreen key={liveJoinedSession} account={account} klass={liveStatus.klass} sessionId={liveJoinedSession} onExit={() => openLive(null)} />
  }
  const joinLive = () => { if (liveStatus.sessionId) openLive('student:' + liveStatus.sessionId) }
  // Ders başlayınca öğrencinin her ekranında beliren şerit.
  const liveBanner = !isTeacher && liveStatus.sessionId && !liveJoinedSession
    ? <LiveBanner onJoin={joinLive} />
    : null

  if (showStudentAdmin && isTeacher) {
    return <StudentAdmin onClose={() => setShowStudentAdmin(false)} unitTitles={memoryUnitTitles} drillLabels={drillLabels} />
  }

  // Yalnızca canlı derse katılan (başka alanı açık olmayan) öğrenci: sade ekran.
  const ENTRY_AREAS: AreaId[] = ['A1', 'A2', 'child_omur', 'child_oztug', 'library', 'owner']
  if (!isTeacher && !entryProfile && !ENTRY_AREAS.some(a => canUseArea(account, a))) {
    return (
      <>
        <LiveOnlyHome account={account} status={liveStatus} onJoin={joinLive} onLogout={handleLogout} />
      </>
    )
  }

  if (!entryProfile) {
    return (
      <>
        <EntryScreen
          onPickProfile={chooseProfile}
          onPickOwner={chooseOwner}
          canUse={area => canUseArea(account, area)}
          greetingName={account.displayName.split(' ')[0]}
          isTeacher={isTeacher}
          onLogout={handleLogout}
          onAdmin={() => setShowStudentAdmin(true)}
          live={isTeacher ? 'teacher' : !liveStatus.klass ? 'none' : liveStatus.sessionId ? 'active' : 'idle'}
          onLive={() => { if (isTeacher) openLive('teacher'); else joinLive() }}
        />
        {liveBanner}
      </>
    )
  }

  if (entryProfile === 'child_omur' || entryProfile === 'child_oztug') {
    return (
      <>
        <ChildDashboard
          childName={entryProfile === 'child_omur' ? 'Ömür' : 'Öztuğ'}
          childArea={entryProfile}
          unitTitles={memoryUnitTitles}
          onExit={handleExitToEntry}
          account={account}
          memoryEnabled={!isTeacher}
          topics={buildKidsTopics(content, entryProfile)}
        />
        {liveBanner}
      </>
    )
  }

  if (entryProfile === 'library') {
    return (
      <>
        <LibraryPanel account={account} onExit={handleExitToEntry} />
        {liveBanner}
      </>
    )
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', overflow: 'hidden' }}>
      {liveBanner}

      {/* ── Nav ── */}
      <header style={{
        flexShrink: 0,
        background: '#fff',
        borderBottom: '1px solid var(--border)',
        boxShadow: '0 1px 4px rgba(15,23,42,0.06)',
        zIndex: 20,
      }}>
        {/* Top bar */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: narrowNav ? '0 14px' : '0 28px', height: '58px', ...(narrowNav ? { gap: '10px' } : {}) }}>
          <button onClick={goHome} aria-label="Ana sayfa" style={{ display: 'flex', alignItems: 'center', gap: '10px', background: 'none', border: 'none', padding: 0, cursor: 'pointer', flexShrink: 0 }}>
            <div style={{ width: '32px', height: '32px', borderRadius: '9px', background: 'linear-gradient(135deg, #4F46E5, #818CF8)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9.5 3.5c-1.8 0-3.2 1.3-3.4 3-1.4.4-2.4 1.7-2.4 3.2 0 .7.2 1.3.6 1.9-.5.6-.8 1.4-.8 2.2 0 1.6 1.1 2.9 2.6 3.3.1 1.7 1.5 3 3.2 3 .7 0 1.3-.2 1.8-.5" />
                <path d="M12 4.3v14.9" />
                <path d="M14.5 3.5c1.8 0 3.2 1.3 3.4 3 1.4.4 2.4 1.7 2.4 3.2 0 .7-.2 1.3-.6 1.9.5.6.8 1.4.8 2.2 0 1.6-1.1 2.9-2.6 3.3-.1 1.7-1.5 3-3.2 3-.7 0-1.3-.2-1.8-.5" />
                <path d="M9 8.7c.6.5 1.5.8 2 .8" />
                <path d="M15 8.7c-.6.5-1.5.8-2 .8" />
                <path d="M8 13.2c.6.4 1.3.6 2 .6" />
                <path d="M16 13.2c-.6.4-1.3.6-2 .6" />
              </svg>
            </div>
            {!narrowNav && (
              <span style={{ fontFamily: 'var(--font-display)', fontSize: '18px', fontWeight: 800, letterSpacing: '-0.02em', color: 'var(--foreground)' }}>
                Neuro<span style={{ color: 'var(--primary)' }}>cosmos</span>
              </span>
            )}
          </button>

          {/* Breadcrumb */}
          {/* Telefonda yol kalan boşluğa sığar: önce ortadaki ünite adı "…" ile kısalır,
              bulunulan bölümün adı mümkün olduğunca tam kalır. */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', ...(narrowNav ? { flex: 1, minWidth: 0, justifyContent: 'center', overflow: 'hidden' } : {}) }}>
            {breadcrumbs.map((b, i) => {
              const isLast = i === breadcrumbs.length - 1
              return (
                <span key={i} style={{ display: 'flex', alignItems: 'center', gap: '6px', ...(narrowNav ? { minWidth: 0, flexShrink: isLast || i === 0 ? 0 : 1, ...(isLast ? { maxWidth: '48%' } : {}) } : {}) }}>
                  {i > 0 && <span style={{ color: 'var(--muted-foreground)', fontSize: '12px', flexShrink: 0 }}>/</span>}
                  <button onClick={b.onClick} disabled={!b.onClick || isLast} title={narrowNav ? String(b.label) : undefined} style={{
                    background: 'none', border: 'none', cursor: b.onClick && !isLast ? 'pointer' : 'default',
                    fontSize: '13px', fontWeight: isLast ? 600 : 400,
                    color: isLast ? 'var(--foreground)' : 'var(--primary)',
                    padding: '0',
                    ...(narrowNav ? { whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0, maxWidth: '100%' } : {}),
                  }}>{b.label}</button>
                </span>
              )
            })}
          </div>

          {/* User */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
            <InstallButton variant="auto" roundBg="#EEF2FF" roundFg="#4F46E5" />
            {isTeacher && (
              <button onClick={() => setShowStudentAdmin(true)} title="Öğrencileri yönet" aria-label="Öğrencileri yönet" style={{
                background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: '7px',
                padding: '7px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
              }}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              </button>
            )}
            <button onClick={handleExitToEntry} title="Profili değiştir" style={{
              background: 'var(--secondary)', border: '1px solid var(--border)', borderRadius: '7px',
              padding: '7px', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
            }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--primary)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
                <path d="M16 17l5-5-5-5" />
                <path d="M21 12H9" />
              </svg>
            </button>
          </div>
        </div>

        {/* Level tabs — only on dashboard */}
        {view === 'dashboard' && (
          <div style={{ display: 'flex', gap: '0', borderTop: '1px solid var(--border)', padding: narrowNav ? '0 6px' : '0 28px', ...(narrowNav ? { overflowX: 'auto', scrollbarWidth: 'none' } : {}) }}>
            {LEVELS.map(l => {
              const meta = LEVEL_META[l]
              // Kilit/erişim artık statik meta.disabled yerine giriş profiline göre:
              // owner → hepsi açık. A1/A2 profili → sadece kendi grubu açık,
              // geri kalanı (diğer grup + B1 + B2 + P) görünür ama kilitli.
              const available = isTabAvailable(l)
              const looksLocked = !available
              return (
                <button
                  key={l}
                  onClick={() => {
                    if (!available) return
                    setLevel(l); setSelectedUnit(null)
                  }}
                  disabled={!available}
                  style={{
                    padding: narrowNav ? '10px 12px' : '10px 24px', background: 'none', border: 'none',
                    ...(narrowNav ? { whiteSpace: 'nowrap', flexShrink: 0 } : {}),
                    borderBottom: `2.5px solid ${level === l && !looksLocked ? 'var(--primary)' : 'transparent'}`,
                    color: looksLocked ? 'var(--muted-foreground)' : (level === l ? 'var(--primary)' : 'var(--muted-foreground)'),
                    opacity: looksLocked ? 0.5 : 1,
                    fontFamily: 'var(--font-display)', fontSize: '14px', fontWeight: level === l && !looksLocked ? 700 : 500,
                    cursor: looksLocked ? 'not-allowed' : 'pointer', transition: 'all 0.15s', display: 'flex', alignItems: 'center', gap: '8px',
                    marginBottom: '-1px',
                  }}
                >
                  <span style={{
                    fontFamily: 'var(--font-mono)', fontSize: '13px', fontWeight: 700,
                  }}>{meta.code}{looksLocked && ' 🔒'}</span>
                  {/* Telefonda yalnızca seçili sekmenin açıklaması yazar. */}
                  {(!narrowNav || (level === l && !looksLocked)) && <span style={{
                    fontSize: '11px', color: level === l && !looksLocked ? meta.color : 'var(--muted-foreground)',
                    background: level === l && !looksLocked ? `${meta.color}18` : 'transparent',
                    padding: '1px 6px', borderRadius: '4px',
                  }}>{meta.label}</span>}
                </button>
              )
            })}
          </div>
        )}
      </header>

      {/* ── Main content ── */}
      <main
        ref={mainRef}
        onScroll={e => { scrollPosRef.current[screenKey] = e.currentTarget.scrollTop }}
        style={{ flex: 1, overflowY: 'auto', padding: '32px 28px 48px' }}
      >
        {view === 'dashboard' && (
          <DashboardView
            level={level}
            units={units}
            loading={!unitsSheetData && !unitsSettled}
            onSelectUnit={goUnit}
            onMemory={currentMemoryStudent ? goMemory : undefined}
            memoryCounts={memoryCounts}
            unutmama={(level === 'P' && entryProfile === 'owner') || (studentUnut && unut.status === 'ok' && unut.cards.length > 0) ? { status: unut.status, due: unut.dueCount, onClick: goUnutmama } : undefined}
          />
        )}
        {view === 'unit' && selectedUnitLive && (
          <UnitDetailView
            unit={selectedUnitLive}
            level={level}
            onBack={() => { setView('dashboard'); setSelectedUnit(null) }}
            onModule={goModule}
            onGrammar={goGrammar}
            onQuestion={goQuestion}
            onDialogue={goDialogue}
            onDictationAll={goDictationAll}
            onShadowingAll={goShadowingAll}
            onDrill={goDrill}
            onScene={goScene}
            memoryItems={selectedUnitLive.unitId ? memoryItems.filter(m => m.unit === selectedUnitLive.unitId) : undefined}
            grammarSlots={(() => {
              if (!grammarSheetData) return null
              const unitId = selectedUnitLive.unitId ?? `${level}-U${String(selectedUnitLive.id).padStart(2, '0')}`
              const unitKey = `${level}-${unitId}`
              return grammarSheetData[unitKey] ?? null
            })()}
          />
        )}
        {view === 'memory' && (
          <div className="anim-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <BackBtn onClick={goHome} label="Dashboard" />
            {currentMemoryStudent ? (
              <Suspense fallback={<p style={{ margin: 0, fontSize: '14px', color: 'var(--muted-foreground)' }}>Loading…</p>}>
                <MemoryBrain
                  students={visibleMemoryStudents.map(s => s.name)}
                  studentName={currentMemoryStudent.name}
                  onSelectStudent={setMemoryStudentName}
                  items={memoryItems}
                  skipped={0}
                  showDiagnostics={entryProfile === 'owner'}
                  status={memoryStatus}
                  unitTitles={memoryUnitTitles}
                />
                {reportAccount && currentMemoryStudent && (
                  <KitaplikReport
                    studentName={currentMemoryStudent.name}
                    studentId={reportAccount.id}
                    brainItems={memoryItems}
                    onAdd={addToCurrentBrain}
                  />
                )}
              </Suspense>
            ) : (
              <p style={{ margin: 0, fontSize: '14px', color: 'var(--muted-foreground)' }}>
                {isTeacher && brainPeople === null ? 'Loading…' : 'No memory to show yet.'}
              </p>
            )}
          </div>
        )}
        {view === 'unutmama' && (entryProfile === 'owner' || studentUnut) && (
          <div className="anim-fade-in" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <BackBtn onClick={goHome} label="Dashboard" />
            <UnutmamaView unut={unut} />
          </div>
        )}
        {view === 'dialogue' && selectedUnitLive && (() => {
          const d = selectedUnitLive.dialogueChain?.[selectedQuestionIndex ?? -1]
          return d ? <DialogueView item={d} onBack={() => { setView('unit'); setSelectedQuestionIndex(null) }} /> : null
        })()}
        {view === 'dictationAll' && selectedUnitLive && (
          <DictationAllView unit={selectedUnitLive} onBack={() => setView('unit')} />
        )}
        {view === 'shadowingAll' && selectedUnitLive && (
          <ShadowingAllView unit={selectedUnitLive} onBack={() => setView('unit')} />
        )}
        {view === 'grammar' && selectedUnitLive && (
          (!selectedQuestion && noticeView(selectedUnitLive, 'grammar')) || <GrammarView
            unit={selectedUnitLive}
            question={selectedQuestion}
            onBack={() => { setView('unit'); setSelectedQuestionIndex(null) }}
            slideMode={true}
            grammarSlotLabel={(() => {
              if (!grammarSheetData) return undefined
              const unitId = selectedUnitLive.unitId ?? `${level}-U${String(selectedUnitLive.id).padStart(2, '0')}`
              const unitKey = `${level}-${unitId}`
              const slots = grammarSheetData[unitKey]
              if (!slots) return undefined
              const slot = slots.find(s => s.slot === selectedGrammarSlot)
              return slot?.label
            })()}
            grammarBlocks={(() => {
              if (!grammarSheetData) return null
              const unitId = selectedUnitLive.unitId ?? `${level}-U${String(selectedUnitLive.id).padStart(2, '0')}`
              const unitKey = `${level}-${unitId}`
              const slots = grammarSheetData[unitKey]
              if (!slots) return null
              const slot = slots.find(s => s.slot === selectedGrammarSlot)
              return slot?.blocks ?? null
            })()}
          />
        )}
        {view === 'audio' && selectedUnitLive && (
          noticeView(selectedUnitLive, 'audio') ?? <AudioView unit={selectedUnitLive} onBack={() => setView('unit')} />
        )}
        {view === 'dictation' && selectedUnitLive && (
          noticeView(selectedUnitLive, 'dictation') ?? (selectedUnitLive.freeSourceSelect
            ? <PrivateDictation unitTitle={selectedUnitLive.title} onBack={() => setView('unit')} />
            : <DictationView unit={selectedUnitLive} onBack={() => setView('unit')} />)
        )}
        {view === 'shadowing' && selectedUnitLive && (
          noticeView(selectedUnitLive, 'shadowing') ?? (selectedUnitLive.freeSourceSelect
            ? <PrivateShadowing unitTitle={selectedUnitLive.title} onBack={() => setView('unit')} />
            : <ShadowingView unit={selectedUnitLive} onBack={() => setView('unit')} />)
        )}
        {view === 'scene' && selectedUnitLive && (
          noticeView(selectedUnitLive, 'scene') ?? <SceneView
            scenes={scenesForUnit(content.allScenes, selectedUnitLive)}
            characters={allCharacters}
            onBack={() => setView('unit')}
          />
        )}
        {view === 'drill' && selectedUnitLive && (
          noticeView(selectedUnitLive, 'drill') ?? <DrillView
            unit={selectedUnitLive}
            drillKey={selectedUnitLive.unitId ?? `${level}-U${String(selectedUnitLive.id).padStart(2, '0')}`}
            onBack={() => setView('unit')}
            entryProfile={entryProfile}
            sheetTopics={
              drillSheetData
                ? (drillSheetData[
                    selectedUnitLive.unitId ??
                    `${level}-U${String(selectedUnitLive.id).padStart(2, '0')}`
                  ] ?? [])
                : undefined
            }
          />
        )}
      </main>
    </div>
  )
}
