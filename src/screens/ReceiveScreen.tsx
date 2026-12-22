import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import { fetchBitcoinReceiveAddress } from '@/services/bitcoinReceive'
import { QRCodeSVG } from 'qrcode.react'
import toast from 'react-hot-toast'
import { useWalletStore } from '@/store/walletStore'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import {
  CanonicalIdentityError,
  resolveVerifiedPrimaryPrivyEvmWallet,
} from '@/services/canonicalIdentity'
import { Button, InfoBox, ScreenHeader } from '@/components/ui/primitives'
import { T, br, fs } from '@/components/ui/tokens'

interface Props { onBack: () => void }

/**
 * Canonical receive surface.
 *
 * Receiving is intentionally limited to the single verified primary Privy EVM
 * account projected by CTG One for Polygon. The shared canonical resolver is
 * used here and by other wallet surfaces so address selection cannot drift.
 */
export default function ReceiveScreen({ onBack }: Props) {
  const activeChain = useWalletStore(s => s.activeChain)
  const overview = useCanonicalWalletOverview()
  const [copied, setCopied] = useState(false)
  const [receiveNetwork, setReceiveNetwork] = useState<'polygon' | 'bitcoin'>(
    activeChain === 'bitcoin' ? 'bitcoin' : 'polygon',
  )
  const { getAccessToken } = useCanonicalAuth()
  const ownerId = overview.data?.user.id
  const bitcoin = useQuery({
    queryKey: ['bitcoin-receive-address', ownerId ?? null],
    enabled: receiveNetwork === 'bitcoin' && Boolean(ownerId) && !overview.isError,
    queryFn: async ({ signal }) => {
      const token = await getAccessToken()
      if (!token || !ownerId) throw new Error('BITCOIN_SESSION_REQUIRED')
      return fetchBitcoinReceiveAddress(token, ownerId, signal)
    },
    staleTime: 0,
    gcTime: 0,
    retry: false,
  })

  let canonicalAddress: string | null = null
  let identityProblem: string | null = null

  if (overview.data?.identity?.status === 'verified') {
    try {
      canonicalAddress = resolveVerifiedPrimaryPrivyEvmWallet(overview.data.externalAccounts).address
    } catch (error) {
      identityProblem = error instanceof CanonicalIdentityError
        ? error.code
        : 'CANONICAL_WALLET_UNAVAILABLE'
    }
  }

  const isCanonicalNetwork = receiveNetwork === 'polygon'
  const canReceive = isCanonicalNetwork && Boolean(canonicalAddress) && !identityProblem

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
      <div style={{ display:'flex', gap:8, padding:'12px 20px 0' }}>
        {(['polygon', 'bitcoin'] as const).map(network => (
          <Button key={network} label={network === 'polygon' ? 'Polygon' : 'Bitcoin · BTC'}
            onClick={() => { setReceiveNetwork(network); setCopied(false) }}
            variant={receiveNetwork === network ? 'gold' : 'ghost'} style={{ flex:1 }}/>
        ))}
      </div>
      {receiveNetwork === 'bitcoin' && (
        <div style={{ padding:'16px 20px', display:'flex', flexDirection:'column', alignItems:'center', gap:12 }}>
          {overview.isLoading || (ownerId && bitcoin.isFetching) ? (
            <InfoBox color={T.gold}>Verificando dirección Bitcoin con CTG One…</InfoBox>
          ) : !overview.isError && bitcoin.data && !bitcoin.isError ? (
            <>
              <span style={{ color:T.w, fontWeight:700 }}>Bitcoin · red principal</span>
              <div style={{ background:'white', padding:12, borderRadius:12 }}>
                <QRCodeSVG value={`bitcoin:${bitcoin.data.address}`} size={168} level="M" title="Código QR de tu dirección de Bitcoin"/>
              </div>
              <p style={{ color:T.w60, fontFamily:'monospace', fontSize:fs.sm, overflowWrap:'anywhere', width:'100%' }}>
                {bitcoin.data.address}
              </p>
              <Button label={copied ? '¡Copiado!' : 'Copiar dirección BTC'} variant="gold" onClick={async () => {
                try {
                  await navigator.clipboard.writeText(bitcoin.data.address)
                  setCopied(true)
                } catch { toast.error('No se pudo copiar la dirección') }
              }} />
              <InfoBox color={T.amber}>Envía únicamente BTC por la red Bitcoin. No envíes WBTC ni tokens de otras redes.</InfoBox>
            </>
          ) : (
            <InfoBox color={T.amber}>La recepción de BTC aún no está habilitada para esta cuenta. Se requiere una dirección de custodia verificada por CTG One.</InfoBox>
          )}
        </div>
      )}
      {receiveNetwork === 'polygon' && <div style={{ flex:1, padding:'12px 20px 24px', display:'flex', flexDirection:'column', alignItems:'center', overflowY:'auto' }}>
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

        {isCanonicalNetwork && !overview.isLoading && identityProblem && (
          <InfoBox color={T.red}>
            La identidad de wallet no es unívoca ({identityProblem}). La recepción permanece cerrada hasta corregir el vínculo canónico.
          </InfoBox>
        )}

        {isCanonicalNetwork && !overview.isLoading && !identityProblem && !canonicalAddress && (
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
              <QRCodeSVG value={canonicalAddress} size={168} bgColor="#ffffff" fgColor="#0D1B2A" level="M" title="Código QR de tu dirección de Polygon" />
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
              Envía únicamente activos compatibles con Polygon a esta dirección. Ninguna dirección local, watch-only o de otra red se presenta como destino de depósito.
            </InfoBox>
          </>
        )}

        {!canReceive && !overview.isLoading && (
          <div style={{ marginTop:16, border:`1px solid ${T.brd}`, borderRadius:16, background:T.bg3, padding:18, width:'100%' }}>
            <p style={{ margin:0, fontSize:fs.sm, color:T.w60, lineHeight:1.65 }}>
              La recepción funciona con una sola autoridad de identidad: CTG One + Privy verificado. El almacenamiento local nunca puede sustituir esa decisión.
            </p>
          </div>
        )}
      </div>}
    </div>
  )
}
