import { useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import toast from 'react-hot-toast'
import { useWalletStore } from '@/store/walletStore'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import { Button, InfoBox, ScreenHeader } from '@/components/ui/primitives'
import { T, br, fs } from '@/components/ui/tokens'

interface Props { onBack: () => void }

/**
 * Canonical receive surface.
 *
 * Receiving is intentionally limited to the verified primary Privy EVM account
 * projected by CTG One for the canonical Polygon runtime. Local/watch-only
 * addresses and placeholder addresses are never valid deposit destinations.
 */
export default function ReceiveScreen({ onBack }: Props) {
  const activeChain = useWalletStore(s => s.activeChain)
  const overview = useCanonicalWalletOverview()
  const [copied, setCopied] = useState(false)

  const primaryAccount = overview.data?.externalAccounts.find(account =>
    account.provider === 'privy'
    && account.chainFamily === 'evm'
    && account.isPrimary
    && account.status === 'verified',
  )

  const canonicalAddress = primaryAccount?.address ?? null
  const isCanonicalNetwork = activeChain === 'polygon'
  const canReceive = isCanonicalNetwork && Boolean(canonicalAddress)

  const copyAddress = async () => {
    if (!canonicalAddress) return
    await navigator.clipboard.writeText(canonicalAddress)
    setCopied(true)
    toast.success('Dirección Polygon copiada')
    window.setTimeout(() => setCopied(false), 2000)
  }

  const shareAddress = async () => {
    if (!canonicalAddress) return
    const text = `Mi dirección CTG Wallet en Polygon: ${canonicalAddress}`
    try {
      if (navigator.share) {
        await navigator.share({ title: 'CTG Wallet — Recibir en Polygon', text })
      } else {
        await navigator.clipboard.writeText(text)
        setCopied(true)
        toast.success('Dirección copiada')
        window.setTimeout(() => setCopied(false), 2000)
      }
    } catch {
      // Native share cancellation is not an application error.
    }
  }

  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column' }}>
      <ScreenHeader title="Recibir" onBack={onBack}/>
      <div style={{ flex:1, padding:'12px 20px 24px', display:'flex', flexDirection:'column', alignItems:'center', overflowY:'auto' }}>
        {!isCanonicalNetwork && (
          <InfoBox color={T.amber}>
            Recibir está habilitado únicamente sobre Polygon, la red certificada actualmente por el contrato canónico CTG One.
          </InfoBox>
        )}

        {isCanonicalNetwork && overview.isLoading && (
          <InfoBox color={T.gold}>
            Verificando la dirección primaria con CTG One…
          </InfoBox>
        )}

        {isCanonicalNetwork && !overview.isLoading && !canonicalAddress && (
          <InfoBox color={T.amber}>
            No existe una dirección Privy EVM primaria verificada para esta identidad. La recepción permanece cerrada.
          </InfoBox>
        )}

        {canReceive && canonicalAddress && (
          <>
            <div style={{ display:'flex', alignItems:'center', gap:7, margin:'8px 0 16px' }}>
              <div style={{ width:8, height:8, borderRadius:'50%', background:'#8247E5', boxShadow:'0 0 6px #8247E580' }}/>
              <span style={{ fontSize:fs.xs, color:'#A78BFA', fontWeight:700 }}>Polygon · dirección verificada</span>
            </div>

            <div style={{ width:190, height:190, background:'white', borderRadius:br.lg, border:'2px solid #8247E540', display:'flex', alignItems:'center', justifyContent:'center', marginBottom:18, padding:10 }}>
              <QRCodeSVG value={canonicalAddress} size={168} bgColor="#ffffff" fgColor="#0D1B2A" level="M" />
            </div>

            <div style={{ background:T.bg3, borderRadius:12, padding:'12px 16px', border:`1px solid ${T.brd}`, width:'100%', marginBottom:12 }}>
              <p style={{ fontSize:9, color:T.w25, margin:'0 0 4px', textTransform:'uppercase', letterSpacing:'0.1em' }}>
                Dirección Polygon canónica
              </p>
              <p style={{ fontSize:10, color:T.w60, margin:0, fontFamily:'monospace', wordBreak:'break-all' }}>{canonicalAddress}</p>
            </div>

            <div style={{ display:'flex', gap:8, width:'100%', marginBottom:14 }}>
              <Button label={copied ? '¡Copiado!' : 'Copiar'} onClick={copyAddress} variant={copied ? 'success' : 'ghost'} style={{ flex:1 }}/>
              <Button label="Compartir" onClick={shareAddress} variant="gold" style={{ flex:1 }}/>
            </div>

            <InfoBox color={T.amber}>
              Envía únicamente activos compatibles con la red Polygon a esta dirección. La Wallet no publica direcciones Bitcoin, Ethereum o BNB como rails de recepción hasta que CTG One las certifique explícitamente.
            </InfoBox>
          </>
        )}

        {!canReceive && !overview.isLoading && (
          <div style={{ marginTop:16, border:`1px solid ${T.brd}`, borderRadius:16, background:T.bg3, padding:18, width:'100%' }}>
            <p style={{ margin:0, fontSize:fs.sm, color:T.w60, lineHeight:1.65 }}>
              Las redes no certificadas permanecen como vistas de portafolio/watch-only. Ninguna dirección almacenada localmente se presenta como destino de depósito.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
