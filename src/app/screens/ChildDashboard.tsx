// Çocuk paneli bağlantısı: Ömür ve Öztuğ'un paneline My Brain, Memory, maskot ve
// hediye tablolarını bağlar; asıl çocuk ekranları KidsTopics.tsx'te. (App.tsx'ten taşındı.)
import { useEffect, useRef, useState } from 'react'
import type { Account, AreaId } from '../../auth'
import { ChildBrainView, useChildBrain } from '../../ChildBrain'
import { KIDS_BALLOON_SHEET_CSV_URL, KIDS_GIFTS_SHEET_CSV_URL, KIDS_MASCOT_SHEET_CSV_URL } from '../sheetUrls'
import { KidsArea } from '../../KidsTopics'
import type { KidsDeps, KidsScenario, KidsTopic } from '../../KidsTopics'
import type { MemoryItem } from '../../memoryShared'
import { UnutmamaView, useSampleUnutmama, useUnutmama } from '../../UnutmamaView'
import { answerHint, formatExpectedForDisplay } from '../answerCheck'
import { fetchBrain, listBrainPeople } from '../../brainStore'
import { loadCachedThenFresh } from '../../sheetCache'
import { looksLikeCsv, parseCSV, parseKidsBalloonRows, parseKidsGiftRows, parseKidsMascotRows } from '../sheetParsers'
import { readKidsChildView, readKidsScenario } from '../sessionPrefs'
import { renderInlineMarkup } from '../ui'
import { useActivityPlace } from '../../activityStore'

// ─── Çocuk Paneli (ChildDashboard) ─────────────────────────────────────────────
// Ömür ve Öztuğ için ayrı panel, kendi çocuk temasıyla. Level/dashboard/modül
// makinesinden bağımsız. Ana ekran, konular (Units'te seviyesi "Çocuk" olan
// satırlar), konunun içindeki kartlar ve Hikâye KidsTopics.tsx'te; burada
// yalnızca My Brain ve Memory tam sayfaları var.
// Çocuk panelinin My Brain'i: veritabanındaki beyin. Çocuk kendi beynini okur; öğretmen
// paneli önizlerken bu paneli kullanan öğrencinin (alanı açık olan hesap) beyni gösterilir.
export async function loadChildBrain(accountId: string, childArea: AreaId, asTeacher: boolean): Promise<MemoryItem[]> {
  if (!asTeacher) return fetchBrain(accountId)
  const owner = (await listBrainPeople()).find(p => p.areas.includes(childArea))
  return owner ? fetchBrain(owner.id) : []
}

// Çocuk ekranlarının sitedeki ortak parçaları kullanması için (ipucu, cevap kontrolü, yazı biçimi)
export const KIDS_DEPS: KidsDeps = { renderInline: renderInlineMarkup, answerHint, showExpected: formatExpectedForDisplay }
export function useKidsSheet<T>(url: string, parse: (rows: Record<string, string>[]) => T[]): T[] | undefined {
  const [rows, setRows] = useState<T[] | undefined>(undefined)
  useEffect(() => {
    if (!url) return
    return loadCachedThenFresh(url, text => { const p = parse(parseCSV(text)); if (p.length > 0) setRows(p) }, { accept: looksLikeCsv })
  }, [url, parse])
  return rows
}

export function ChildDashboard({ childName, childArea, unitTitles, onExit, account, memoryEnabled, topics }: { childName: string; childArea: 'child_omur' | 'child_oztug'; unitTitles: Record<string, string>; onExit: () => void; account: Account; memoryEnabled: boolean; topics: KidsTopic[] }) {
  const accountId = account.id
  // My Brain: veritabanından (ChildBrain.tsx). memoryEnabled kapalıysa öğretmen önizliyor.
  const brain = useChildBrain(() => loadChildBrain(accountId, childArea, !memoryEnabled))
  const [showBrain, setShowBrain] = useState(false)
  // Memory (Unutmama): yalnızca çocuğa atanmış kart varsa görünür.
  // Öğretmen paneli önizlerken kapalı (öğretmenin kendi kartları burada görünmesin).
  // Öğretmen önizlerken: kendi kartları yerine üç ÖRNEK kart (hiçbir yere yazılmaz)
  const realUnut = useUnutmama(accountId, memoryEnabled)
  const sampleUnut = useSampleUnutmama()
  const unut = memoryEnabled ? realUnut : sampleUnut
  const [scenario] = useState<KidsScenario>(() => (memoryEnabled ? 'start' : readKidsScenario()))
  const [childView] = useState<boolean>(() => (!memoryEnabled && readKidsChildView()))
  const mascotRows = useKidsSheet(KIDS_MASCOT_SHEET_CSV_URL, parseKidsMascotRows)
  const giftRows = useKidsSheet(KIDS_GIFTS_SHEET_CSV_URL, parseKidsGiftRows)
  const balloonRows = useKidsSheet(KIDS_BALLOON_SHEET_CSV_URL, parseKidsBalloonRows)
  const [showMemory, setShowMemory] = useState(false)
  const panelScroll = useRef(0)
  useActivityPlace(showBrain ? { card: 'brain', level: 'Çocuk', depth: 2 } : showMemory ? { card: 'memory', level: 'Çocuk', depth: 2 } : null)
  const backToPanel = () => requestAnimationFrame(() => { window.scrollTo(0, panelScroll.current); requestAnimationFrame(() => window.scrollTo(0, panelScroll.current)) })
  if (showBrain) {
    return <ChildBrainView childName={childName} data={brain.data} unitTitles={unitTitles} onBack={() => { setShowBrain(false); backToPanel() }} />
  }
  if (showMemory) {
    return (
      <div style={{ minHeight: '100vh', background: '#F8FAFC', padding: '18px 12px 40px', fontFamily: "'Inter', system-ui, sans-serif" }}>
        <div style={{ maxWidth: '620px', margin: '0 auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <button onClick={() => { setShowMemory(false); backToPanel() }} style={{
            alignSelf: 'flex-start', display: 'flex', alignItems: 'center', gap: '6px',
            background: '#FFFFFF', border: '1px solid rgba(15,23,42,0.12)', borderRadius: '10px',
            padding: '8px 14px', fontSize: '14px', fontWeight: 600, color: '#0F172A', cursor: 'pointer',
          }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z" /></svg>
            Panele dön
          </button>
          <UnutmamaView unut={unut} />
        </div>
      </div>
    )
  }
  return (
    <KidsArea
      childName={childName}
      childArea={childArea}
      account={account}
      topics={topics}
      deps={KIDS_DEPS}
      brainItems={brain.data.items}
      brainStatus={brain.data.status}
      unut={unut}
      showMemory={unut.status === 'ok' && unut.cards.length > 0}
      persist={memoryEnabled}
      scenario={scenario}
      childView={childView}
      key={scenario + (childView ? '-c' : '')}
      onBrain={() => { panelScroll.current = window.scrollY; brain.reload(); setShowBrain(true); window.scrollTo(0, 0) }}
      onMemory={() => { panelScroll.current = window.scrollY; setShowMemory(true); window.scrollTo(0, 0) }}
      onExit={onExit}
      homeScroll={panelScroll}
      mascotRows={mascotRows}
      giftRows={giftRows}
      balloonRows={balloonRows}
    />
  )
}
