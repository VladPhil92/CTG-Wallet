/**
 * Welcome Screen
 * First screen users see when opening CTG Wallet.
 *
 * WelcomeView is deliberately authentication-provider agnostic so CI can verify
 * the public shell without inventing a Privy identity or wallet. The runtime
 * WelcomeScreen remains wired to the real auth adapter.
 */

import { T, fs } from '@/components/ui/tokens'
import { Button } from '@/components/ui/primitives'
import { useAuth } from '@/services/authService'

interface Props {
  onComplete: () => void
}

interface WelcomeViewProps {
  onGetStarted: () => void
  isLoading?: boolean
}

export function WelcomeView({ onGetStarted, isLoading = false }: WelcomeViewProps) {
  return (
    <div style={{
      flex: 1,
      display: 'flex',
      flexDirection: 'column',
      padding: '40px 24px',
      background: `linear-gradient(180deg, ${T.bg} 0%, ${T.bg1} 100%)`,
    }}>
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
        <img
          src="/logo-ctg.png"
          alt="CTG One"
          style={{
            width: 120,
            height: 120,
            objectFit: 'contain',
            marginBottom: 24,
            filter: `drop-shadow(0 0 24px ${T.gold}60)`,
          }}
        />

        <h1 style={{
          fontSize: 28,
          fontWeight: 700,
          color: T.w,
          margin: '0 0 8px',
          textAlign: 'center',
        }}>
          CTG Wallet
        </h1>

        <p style={{
          fontSize: fs.base,
          color: T.w40,
          margin: '0 0 32px',
          textAlign: 'center',
          maxWidth: 280,
          lineHeight: 1.5,
        }}>
          Tu billetera cripto para el ecosistema CTG One en Polygon
        </p>

        <div style={{ width: '100%', maxWidth: 300 }}>
          {[
            { icon: '🔐', text: 'Seguridad MPC — sin seed phrase' },
            { icon: '⚡', text: 'Transacciones rápidas en Polygon' },
            { icon: '💱', text: 'Swap y retiro a bancos colombianos' },
            { icon: '🪙', text: 'CTG, USDC, USDT, POL y más' },
          ].map((feature, i) => (
            <div key={i} style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              padding: '12px 0',
              borderBottom: i < 3 ? `1px solid ${T.w04}` : 'none',
            }}>
              <span style={{ fontSize: 20 }}>{feature.icon}</span>
              <span style={{ fontSize: fs.sm, color: T.w60 }}>{feature.text}</span>
            </div>
          ))}
        </div>
      </div>

      <div style={{ paddingTop: 20 }}>
        <Button
          label={isLoading ? 'Cargando...' : 'Comenzar'}
          onClick={onGetStarted}
          disabled={isLoading}
          style={{ marginBottom: 12 }}
        />

        <p style={{
          fontSize: fs.xs,
          color: T.w25,
          textAlign: 'center',
          margin: '16px 0 0',
          lineHeight: 1.5,
        }}>
          Al continuar, aceptas los{' '}
          <a href="https://ctgone.com/terms" style={{ color: T.gold, textDecoration: 'none' }}>
            Términos de Servicio
          </a>{' '}
          y la{' '}
          <a href="https://ctgone.com/privacy" style={{ color: T.gold, textDecoration: 'none' }}>
            Política de Privacidad
          </a>
        </p>
      </div>

      <p style={{
        fontSize: 9,
        color: T.w15,
        textAlign: 'center',
        marginTop: 16,
      }}>
        CTG One Wallet v1.0.0 · Polygon Network
      </p>
    </div>
  )
}

export default function WelcomeScreen({ onComplete: _onComplete }: Props) {
  const { login, isLoading } = useAuth()
  return <WelcomeView onGetStarted={login} isLoading={isLoading} />
}
