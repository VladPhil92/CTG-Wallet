import { ScreenHeader, InfoBox } from '@/components/ui/primitives'
import { T, fs } from '@/components/ui/tokens'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import { resolveWalletCapabilityPolicy } from '@/services/walletCapabilityPolicy'

interface Props { onNavigate: (s: string) => void }

/**
 * Fail-closed bank withdrawal surface.
 *
 * Previous prototype behavior mutated local balances and fabricated a confirmed
 * withdrawal. That is incompatible with CTG One's canonical ledger model and
 * with the current overview contract, which keeps moneyMovement disabled.
 *
 * This screen is intentionally informational until CTG One exposes a reviewed
 * off-ramp capability with durable intent, provider evidence and reconciliation.
 * Bank withdrawal is not a canonical CTG One capability yet. This screen is
 * intentionally informational and must never mutate local balances, fabricate
 * hashes, or create confirmed financial activity.
 */
export default function OffRampScreen({ onNavigate }: Props) {
  const overview = useCanonicalWalletOverview()
  const policy = resolveWalletCapabilityPolicy(overview.data)

  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column' }}>
      <ScreenHeader title="Retirar a Banco" onBack={() => onNavigate('home')}/>
      <div style={{ flex:1, padding:'8px 20px 24px', overflowY:'auto' }}>
        <InfoBox color={T.amber}>
          Retiro a banco no habilitado. CTG One todavía no publica una capability canónica para convertir activos y ordenar un abono bancario.
        </InfoBox>

        <div style={{ marginTop:16, border:`1px solid ${T.brd}`, borderRadius:16, background:T.bg3, padding:18 }}>
          <p style={{ margin:0, fontSize:fs.xs, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', fontWeight:700 }}>
            Estado canónico
          </p>
          <p style={{ margin:'10px 0 0', fontSize:fs.md, color:T.w, fontWeight:700 }}>
            No disponible
          </p>
          <p style={{ margin:'8px 0 0', fontSize:fs.sm, color:T.w40, lineHeight:1.6 }}>
            {policy.offrampCrypto.reason}
          </p>
        </div>

        <div style={{ marginTop:12, border:`1px solid ${T.brd}`, borderRadius:16, background:T.w04, padding:18 }}>
          <p style={{ margin:0, fontSize:fs.sm, color:T.w60, lineHeight:1.65 }}>
            Para habilitar esta función se requerirá, como mínimo: un intent server-side versionado, cuenta bancaria verificada, proveedor de pago certificado, idempotencia, evidencia de ejecución y reconciliación independiente antes de reflejar cualquier cambio financiero.
            Para habilitar esta función se requerirá, como mínimo: intent server-side versionado, cuenta bancaria verificada, proveedor aprobado, idempotencia, evidencia durable de ejecución y reconciliación independiente antes de reflejar cualquier cambio financiero.
          </p>
        </div>

        <p style={{ margin:'18px 2px 0', fontSize:fs.xs, color:T.w25, lineHeight:1.6 }}>
          Esta pantalla nunca descuenta saldos locales ni crea transacciones confirmadas de forma simulada.
        </p>
      </div>
    </div>
  )
}
