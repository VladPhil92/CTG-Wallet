import { Button, InfoBox, ScreenHeader } from '@/components/ui/primitives'
import { T, fs } from '@/components/ui/tokens'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import { buildCopTopUpReadiness } from '@/services/copTopUpReadiness'
import { resolveWalletCapabilityPolicy } from '@/services/walletCapabilityPolicy'

interface Props { onBack: () => void }

/**
 * Canonical funding surface.
 *
 * Third-party crypto purchase is not currently an authoritative CTG One
 * capability. The only funding action exposed here is the CTG One COP top-up
 * handoff returned by the authenticated overview contract after the same
 * controlled readiness checks used by every other funding entry point.
 */
export default function BuyScreen({ onBack }: Props) {
  const overview = useCanonicalWalletOverview()
  const policy = resolveWalletCapabilityPolicy(overview.data)
  const topUpReadiness = buildCopTopUpReadiness(overview.data ?? null)
  const canTopUp = policy.copTopUp.availability === 'enabled' && topUpReadiness.ready
  const firstBlocker = topUpReadiness.checks.find(check => check.status === 'blocked')

  const openTopUp = () => {
    if (!canTopUp || !topUpReadiness.handoffUrl) return
    window.location.assign(topUpReadiness.handoffUrl)
  }

  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column' }}>
      <ScreenHeader title="Comprar / Recargar" onBack={onBack}/>
      <div style={{ flex:1, padding:'8px 20px 24px', overflowY:'auto' }}>
        <InfoBox color={T.amber}>
          La compra directa de crypto mediante un proveedor externo todavía no está habilitada como capability canónica de CTG One.
        </InfoBox>

        <div style={{ marginTop:16, border:`1px solid ${T.brd}`, borderRadius:16, background:T.bg3, padding:18 }}>
          <p style={{ margin:0, fontSize:fs.xs, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', fontWeight:700 }}>
            Opción vigente
          </p>
          <p style={{ margin:'10px 0 0', fontSize:fs.md, color:T.w, fontWeight:700 }}>
            Recargar Saldo CTG
          </p>
          <p style={{ margin:'8px 0 0', fontSize:fs.sm, color:T.w40, lineHeight:1.6 }}>
            {canTopUp ? policy.copTopUp.reason : firstBlocker?.detail ?? policy.copTopUp.reason}
          </p>

          {topUpReadiness.rails.length > 0 && (
            <div style={{ marginTop:14, borderTop:`1px solid ${T.brd}`, paddingTop:14 }}>
              <p style={{ margin:0, fontSize:fs.xs, color:T.w40 }}>
                Rieles publicados: {topUpReadiness.rails.map(rail => rail === 'bre_b_qr' ? 'Bre-B / QR' : 'Transferencia bancaria').join(' · ')}
              </p>
            </div>
          )}

          <Button
            label={canTopUp ? 'Recargar en CTG One' : 'Recarga no disponible'}
            disabled={!canTopUp}
            onClick={openTopUp}
            style={{ marginTop:16 }}
          />
        </div>

        <div style={{ marginTop:12, border:`1px solid ${T.brd}`, borderRadius:16, background:T.w04, padding:18 }}>
          <p style={{ margin:0, fontSize:fs.sm, color:T.w60, lineHeight:1.65 }}>
            Una futura compra de crypto deberá publicarse como capability versionada con proveedor aprobado, activos/red soportados, KYC, cotización verificable, intent durable y evidencia reconciliable. Una API key del cliente nunca será suficiente para declarar la función productiva.
          </p>
        </div>
      </div>
    </div>
  )
}
