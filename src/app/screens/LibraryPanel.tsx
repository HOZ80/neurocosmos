// Kitaplık paneli girişi (okuyucu Reader.tsx'te). (App.tsx'ten taşındı.)
import type { Account } from '../../auth'
import ChildReaderApp from '../../Reader'

// ─── Kitaplık Paneli (LibraryPanel) ───────────────────────────────────────────
// Çocuk panelinden ayrı, kendi giriş kartı olan okuma paneli. Kitap listesi ve
// Okuyucu Reader.tsx'ten gelir. Öğretmen panelinden "Kitaplık" alanı açılan her
// hesap (öğrenci olsun olmasın) buraya girebilir; karşılama hesabın adıyla.
export function LibraryPanel({ account, onExit }: { account: Account; onExit: () => void }) {
  const name = account.displayName.split(' ')[0] || account.displayName
  return <ChildReaderApp account={account} childName={name} group="cocuk" onExit={onExit} />
}
