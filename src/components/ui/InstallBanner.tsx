import React from 'react'
import { useInstallPrompt } from '@/hooks/useInstallPrompt'
import { T } from '@/components/ui/tokens'

/**
 * Floating install banner shown at the bottom of the app when Chrome
 * fires the beforeinstallprompt event (PWA installability criteria met).
 * Positioned absolute relative to the PhoneShell container.
 */
export const InstallBanner: React.FC = () => {
  const { isInstallable, install } = useInstallPrompt()
  const [dismissed, setDismissed] = React.useState(false)

  if (!isInstallable || dismissed) return null

  return (
    <div
      className="slide-up"
      style={{
        position: 'absolute',
        bottom: 72,
        left: 12,
        right: 12,
        background: T.bg3,
        border: `1px solid ${T.brdA}`,
        borderRadius: 16,
        padding: '12px 14px',
        display: 'flex',
        alignItems: 'center',
        gap: 10,
        zIndex: 200,
        boxShadow: '0 8px 32px rgba(0,0,0,0.7)',
      }}
    >
      <img
        src="/logo-ctg.png"
        alt="CTG"
        style={{ width: 36, height: 36, borderRadius: 8, flexShrink: 0 }}
      />
      <div style={{ flex: 1, minWidth: 0 }}>
        <p style={{ fontSize: 12, fontWeight: 700, color: T.w, margin: 0, lineHeight: 1.3 }}>
          Instalar CTG One Wallet
        </p>
        <p style={{ fontSize: 11, color: T.w40, margin: '2px 0 0', lineHeight: 1.3 }}>
          Acceso rápido desde tu pantalla de inicio
        </p>
      </div>
      <button
        onClick={install}
        style={{
          background: T.gold,
          color: '#000',
          border: 'none',
          borderRadius: 8,
          padding: '7px 12px',
          fontSize: 12,
          fontWeight: 700,
          cursor: 'pointer',
          flexShrink: 0,
          whiteSpace: 'nowrap',
        }}
      >
        Instalar
      </button>
      <button
        onClick={() => setDismissed(true)}
        aria-label="Cerrar"
        style={{
          background: 'none',
          border: 'none',
          color: T.w40,
          cursor: 'pointer',
          padding: '4px 6px',
          fontSize: 18,
          lineHeight: 1,
          flexShrink: 0,
        }}
      >
        ×
      </button>
    </div>
  )
}
