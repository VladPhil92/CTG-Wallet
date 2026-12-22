import { BrandMark } from './BrandMark'
import { WalletGlyph } from './WalletGlyph'
import { useWalletStore } from '@/store/walletStore'
import { userInitials } from '@/utils'

/** Brand + notifications + profile shortcut shared by the five main screens. */
export function AppHeader({ onNavigate }: { onNavigate: (screen: string) => void }) {
  const user = useWalletStore(state => state.user)
  const unreadCount = useWalletStore(state => state.unreadCount)

  return (
    <header className="ctg-appbar">
      <div className="ctg-appbar-brand">
        <BrandMark size={38} />
        <span>CTG Wallet</span>
      </div>
      <div className="ctg-appbar-actions">
        <button type="button" className="ctg-roundbtn" onClick={() => onNavigate('notifications')}
          aria-label={unreadCount > 0 ? `Notificaciones, ${unreadCount} sin leer` : 'Notificaciones'}>
          <WalletGlyph name="bell" size={20} />
          {unreadCount > 0 && <span className="ctg-dot" aria-hidden="true" />}
        </button>
        <button type="button" className="ctg-roundbtn ctg-avatar" onClick={() => onNavigate('profile')}
          aria-label={`${userInitials(user?.displayName)}, mi perfil`}>
          {userInitials(user?.displayName)}
        </button>
      </div>
    </header>
  )
}

/** Page title greeting by first name. Identity display only; no financial state. */
export function UserGreeting() {
  const displayName = useWalletStore(state => state.user?.displayName)
  const firstName = displayName?.trim().split(/\s+/)[0]
  return <h1 className="ctg-title">{firstName ? `Hola, ${firstName}` : 'Mi billetera'}</h1>
}
