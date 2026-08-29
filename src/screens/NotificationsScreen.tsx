/**
 * Notifications Screen
 * Shows all wallet notifications: confirmed txs, price alerts, commissions, system msgs.
 */

import { useWalletStore } from '@/store/walletStore'
import { ScreenHeader } from '@/components/ui/primitives'
import { T, fs, br } from '@/components/ui/tokens'
import { formatDistanceToNow } from 'date-fns'
import { es } from 'date-fns/locale'

interface Props { onBack: () => void }

type NotifType = 'tx_confirmed' | 'price_alert' | 'commission' | 'system'

const NOTIF_META: Record<NotifType, { icon: string; color: string; bg: string }> = {
  tx_confirmed: { icon: '✅', color: T.green,  bg: `${T.green}15`  },
  price_alert:  { icon: '📈', color: T.gold,   bg: `${T.gold}12`   },
  commission:   { icon: '💰', color: T.teal,   bg: `${T.teal}15`   },
  system:       { icon: 'ℹ️',  color: T.blue,   bg: `${T.blue}15`   },
}

export default function NotificationsScreen({ onBack }: Props) {
  const notifications = useWalletStore(s => s.notifications)
  const unreadCount   = useWalletStore(s => s.unreadCount)
  const markAllRead   = useWalletStore(s => s.markAllRead)

  return (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column' }}>
      <ScreenHeader
        title="Notificaciones"
        onBack={onBack}
        right={
          unreadCount > 0
            ? (
              <button
                onClick={markAllRead}
                style={{
                  background: 'none', border: 'none', cursor: 'pointer',
                  fontSize: fs.xs, fontWeight: 600, color: T.gold, padding: '4px 0',
                }}
              >
                Marcar leídas
              </button>
            )
            : <div style={{ width: 80 }} />
        }
      />

      <div style={{ flex: 1, overflowY: 'auto', padding: '8px 20px 20px' }}>
        {notifications.length === 0 ? (
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 280, gap: 12 }}>
            <div style={{ fontSize: 44 }}>🔔</div>
            <p style={{ fontSize: fs.base, color: T.w40, margin: 0 }}>Sin notificaciones todavía</p>
            <p style={{ fontSize: fs.xs, color: T.w25, margin: 0, textAlign: 'center' }}>
              Aquí aparecerán confirmaciones de transacciones,<br/>alertas de precio y mensajes del sistema.
            </p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, paddingTop: 4 }}>
            {notifications.map((notif) => {
              const meta = NOTIF_META[notif.type as NotifType] ?? NOTIF_META.system
              const timeAgo = formatDistanceToNow(new Date(notif.timestamp), { addSuffix: true, locale: es })

              return (
                <div
                  key={notif.id}
                  style={{
                    display: 'flex', alignItems: 'flex-start', gap: 12,
                    padding: '14px 16px',
                    borderRadius: br.lg,
                    background: notif.read ? T.bg3 : meta.bg,
                    border: `1px solid ${notif.read ? T.brd : meta.color + '30'}`,
                    position: 'relative',
                  }}
                >
                  {/* Unread dot */}
                  {!notif.read && (
                    <div style={{
                      position: 'absolute', top: 10, right: 10,
                      width: 8, height: 8, borderRadius: '50%',
                      background: meta.color,
                    }}/>
                  )}

                  {/* Icon */}
                  <div style={{
                    width: 38, height: 38, borderRadius: '50%',
                    background: meta.bg, border: `1px solid ${meta.color}30`,
                    display: 'flex', alignItems: 'center', justifyContent: 'center',
                    fontSize: 18, flexShrink: 0,
                  }}>
                    {meta.icon}
                  </div>

                  {/* Content */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{ fontSize: fs.sm, fontWeight: 600, color: T.w, margin: '0 0 2px' }}>
                      {notif.title}
                    </p>
                    <p style={{ fontSize: fs.xs, color: T.w40, margin: '0 0 6px', lineHeight: 1.4 }}>
                      {notif.body}
                    </p>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <span style={{ fontSize: 9, color: T.w25, textTransform: 'uppercase', letterSpacing: '0.08em' }}>
                        {timeAgo}
                      </span>
                      {notif.txHash && (
                        <span style={{ fontSize: 9, color: T.w25, fontFamily: 'monospace' }}>
                          · {notif.txHash.slice(0, 10)}…
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
