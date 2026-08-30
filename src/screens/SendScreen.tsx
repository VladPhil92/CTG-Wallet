import { useRef, useState } from 'react'
import { useWallets } from '@privy-io/react-auth'
import { parseUnits } from 'ethers'
import toast from 'react-hot-toast'

import { AssetSelectModal } from '@/components/ui/AssetSelectModal'
import { ConfirmTxModal } from '@/components/ui/PinScreen'
import { Button, InfoBox, Row, ScreenHeader } from '@/components/ui/primitives'
import { T, br, fs } from '@/components/ui/tokens'
import { ASSETS } from '@/constants'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import {
  authorizeCanonicalCryptoSendIntent,
  createCanonicalCryptoSendIntent,
  type CanonicalWalletIntentAuthorizationResult,
} from '@/services/canonicalWalletApi'
import { resolveVerifiedPrimaryPrivyEvmWallet } from '@/services/canonicalIdentity'
import { verifyPin } from '@/services/securityService'
import { simulateCanonicalWalletSend } from '@/services/walletSendPreflight'
import { useWalletStore } from '@/store/walletStore'
import type { AssetSymbol } from '@/types'
import { fmtCrypto, isValidAddress } from '@/utils'

const SUPPORTED_SEND_ASSETS = new Set<AssetSymbol>(['POL', 'CTG', 'USDC', 'USDT'])

function newIdempotencyKey() {
  if (!globalThis.crypto?.randomUUID) {
    throw new Error('Secure browser UUID generation is unavailable')
  }
  return `wallet-send-${globalThis.crypto.randomUUID()}`
}

export const SendScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
  const balances = useWalletStore(s => s.balances)
  const prices = useWalletStore(s => s.prices)
  const canonical = useCanonicalAuth()
  const overview = useCanonicalWalletOverview()
  const { wallets } = useWallets()

  const [asset, setAsset] = useState<AssetSymbol>('CTG')
  const [showAsset, setShowAsset] = useState(false)
  const [to, setTo] = useState('')
  const [amount, setAmount] = useState('')
  const [showPin, setShowPin] = useState(false)
  const [authorized, setAuthorized] = useState<CanonicalWalletIntentAuthorizationResult | null>(null)
  const [working, setWorking] = useState(false)

  const fingerprintRef = useRef('')
  const idempotencyKeyRef = useRef('')

  const numAmt = Number.parseFloat(amount) || 0
  const maxBal = Number.parseFloat(balances[asset]?.balance ?? '0')
  const priceP = prices[asset] ?? ASSETS[asset].priceUSD
  const supportedAsset = SUPPORTED_SEND_ASSETS.has(asset)
  const addrErr = to.length > 0 && !isValidAddress(to)
    ? 'Dirección Polygon inválida (debe empezar con 0x y tener 42 caracteres)'
    : undefined
  const canPrepare =
    supportedAsset
    && numAmt > 0
    && numAmt <= maxBal
    && isValidAddress(to)
    && canonical.isAuthenticated
    && Boolean(overview.data)
    && !working

  const getStableIdempotencyKey = (fingerprint: string) => {
    if (fingerprintRef.current !== fingerprint || !idempotencyKeyRef.current) {
      fingerprintRef.current = fingerprint
      idempotencyKeyRef.current = newIdempotencyKey()
    }
    return idempotencyKeyRef.current
  }

  const confirmPreparation = async (pin: string): Promise<boolean> => {
    const validPin = await verifyPin(pin)
    if (!validPin) return false

    setWorking(true)
    try {
      const accessToken = await canonical.getAccessToken()
      if (!accessToken) throw new Error('CANONICAL_SESSION_REQUIRED')
      if (!overview.data) throw new Error('WALLET_OVERVIEW_REQUIRED')
      if (!supportedAsset) throw new Error('WALLET_INTENT_ASSET_UNSUPPORTED')
      if (!isValidAddress(to)) throw new Error('WALLET_INTENT_DESTINATION_INVALID')

      const embeddedWallet = wallets.find(wallet => wallet.walletClientType === 'privy') ?? null
      if (!embeddedWallet) throw new Error('PRIVY_EMBEDDED_WALLET_REQUIRED')

      const canonicalWallet = resolveVerifiedPrimaryPrivyEvmWallet(overview.data.externalAccounts)
      const normalizedDestination = to.trim().toLowerCase()
      const amountBaseUnits = parseUnits(amount, ASSETS[asset].decimals).toString()
      if (amountBaseUnits === '0') throw new Error('WALLET_INTENT_AMOUNT_INVALID')

      const fingerprint = [asset, normalizedDestination, amountBaseUnits].join(':')
      const creation = await createCanonicalCryptoSendIntent(accessToken, {
        idempotencyKey: getStableIdempotencyKey(fingerprint),
        chainId: 137,
        assetSymbol: asset,
        amountBaseUnits,
        destinationAddress: normalizedDestination,
      })

      const ethereumProvider = await embeddedWallet.getEthereumProvider()
      const preflight = await simulateCanonicalWalletSend(
        ethereumProvider,
        creation.intent,
        canonicalWallet.address,
        embeddedWallet.address,
      )

      const authorization = await authorizeCanonicalCryptoSendIntent(
        accessToken,
        creation.intent,
        preflight.simulationDigestSha256,
        canonicalWallet.address,
      )

      setAuthorized(authorization)
      setShowPin(false)
      toast.success('Intent autorizado. Aún no se ha transmitido on-chain.')
      return true
    } catch (error) {
      const code = error instanceof Error ? error.message : 'WALLET_SEND_PREFLIGHT_FAILED'
      toast.error(`Preparación bloqueada: ${code}`)
      return false
    } finally {
      setWorking(false)
    }
  }

  if (authorized) {
    const intent = authorized.intent
    return (
      <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:36 }}>
        <div style={{ width:64, height:64, borderRadius:'50%', background:T.goldD, display:'flex', alignItems:'center', justifyContent:'center', marginBottom:16, border:`1px solid ${T.brdA}` }}>
          <svg width={30} height={30} viewBox="0 0 24 24" fill="none" stroke={T.gold} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
        </div>
        <p style={{ fontSize:18, fontWeight:600, color:T.w, margin:'0 0 4px' }}>Autorizado para firma</p>
        <p style={{ fontSize:12, color:T.w40, margin:'0 0 18px', textAlign:'center', lineHeight:1.6 }}>
          {fmtCrypto(amount, ASSETS[asset].decimals)} {asset} · Polygon<br/>
          La simulación fue aceptada por CTG One. No se ha firmado ni transmitido ninguna transacción.
        </p>
        <div style={{ width:'100%', maxWidth:420, marginBottom:20 }}>
          <Row label="Intent" value={`${intent.id.slice(0,8)}…${intent.id.slice(-6)}`}/>
          <Row label="Wallet autorizada" value={`${authorized.authorizedWalletAddress.slice(0,8)}…${authorized.authorizedWalletAddress.slice(-6)}`}/>
          <Row label="Digest simulación" value={`${authorized.simulationDigestSha256.slice(0,10)}…${authorized.simulationDigestSha256.slice(-8)}`}/>
          <Row label="Estado" value="authorized"/>
        </div>
        <InfoBox color={T.amber}>El broadcast permanece desactivado en esta fase. No existe tx hash porque todavía no se ha enviado nada a Polygon.</InfoBox>
        <Button label="Volver" onClick={onBack} variant="ghost" fullWidth={false} style={{ padding:'12px 36px', marginTop:18 }}/>
      </div>
    )
  }

  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', position:'relative' }}>
      {showPin && <ConfirmTxModal title="Autorizar preparación" details={[
        { label:'Para', value: to ? `${to.slice(0,8)}…${to.slice(-6)}` : '—' },
        { label:'Cantidad', value:`${amount} ${asset}` },
        { label:'Acción', value:'Crear intent + simular + autorizar' },
      ]} onConfirm={confirmPreparation} onCancel={() => setShowPin(false)}/>}

      {showAsset && (
        <AssetSelectModal
          title="Seleccionar activo"
          selected={asset}
          balances={balances}
          prices={prices}
          onSelect={setAsset}
          onClose={() => setShowAsset(false)}
        />
      )}

      <ScreenHeader title="Enviar" onBack={onBack}/>
      <div style={{ flex:1, padding:'16px 20px', overflowY:'auto' }}>
        <label style={{ fontSize:fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', display:'block', marginBottom:8 }}>Activo</label>
        <button
          onClick={() => setShowAsset(true)}
          style={{ width:'100%', display:'flex', alignItems:'center', gap:10, padding:'12px 16px', background:T.bg3, border:`1px solid ${T.brd}`, borderRadius:br.md, cursor:'pointer', marginBottom:14 }}
        >
          <img src={`/icons/${asset.toLowerCase()}.png`} onError={e => { (e.target as HTMLImageElement).style.display='none' }} style={{ width:24, height:24, borderRadius:'50%' }} alt=""/>
          <span style={{ flex:1, fontSize:fs.sm, fontWeight:700, color:T.w, textAlign:'left' }}>{ASSETS[asset].name} ({fmtCrypto(balances[asset]?.balance ?? '0', ASSETS[asset].decimals)} {asset})</span>
          <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={T.w40} strokeWidth={2} strokeLinecap="round"><path d="M6 9l6 6 6-6"/></svg>
        </button>
        {!supportedAsset && <p style={{ fontSize:fs.xs, color:T.amber, margin:'-6px 0 14px' }}>Este activo todavía no está habilitado en el contrato canónico de envío V1.</p>}

        <label style={{ fontSize:fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', display:'block', marginBottom:6 }}>Dirección Polygon</label>
        <input value={to} onChange={e => setTo(e.target.value)} placeholder="0x742d35Cc..." style={{ width:'100%', padding:'13px 16px', background:T.bg3, border:`1px solid ${addrErr ? T.red : T.brd}`, borderRadius:br.md, fontSize:13, color:T.w, outline:'none', boxSizing:'border-box' as const, fontFamily:'monospace', marginBottom:4 }}/>
        {addrErr && <p style={{ fontSize:fs.xs, color:T.red, margin:'0 0 10px' }}>{addrErr}</p>}
        {!addrErr && <div style={{ marginBottom:14 }}/>} 

        <label style={{ fontSize:fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', display:'block', marginBottom:6 }}>Cantidad</label>
        <div style={{ position:'relative', marginBottom:8 }}>
          <input value={amount} onChange={e => setAmount(e.target.value.replace(/[^0-9.]/g,''))} placeholder="0.00" style={{ width:'100%', padding:'13px 60px 13px 16px', background:T.bg3, border:`1px solid ${T.brd}`, borderRadius:br.md, fontSize:22, fontWeight:300, color:T.w, outline:'none', boxSizing:'border-box' as const, fontFamily:'inherit' }}/>
          <span style={{ position:'absolute', right:16, top:'50%', transform:'translateY(-50%)', fontSize:fs.base, fontWeight:700, color:T.gold }}>{asset}</span>
        </div>
        <button onClick={() => setAmount(String(maxBal))} style={{ background:T.goldD, border:`1px solid ${T.brd}`, borderRadius:8, padding:'4px 10px', cursor:'pointer', fontSize:10, fontWeight:700, color:T.gold, marginBottom:14, fontFamily:'inherit' }}>MAX</button>

        {canPrepare && <div style={{ marginBottom:14 }}><Row label="Valor aproximado" value={`$${(numAmt*priceP).toFixed(2)} USD`}/><Row label="Siguiente paso" value="Simulación read-only"/></div>}
        <InfoBox color={T.amber}>El PIN no envía fondos. Primero se crea un intent durable, se simula exactamente en Polygon y CTG One autoriza la wallet verificada. La firma y el broadcast siguen desactivados.</InfoBox>
        <Button label={working ? 'Preparando…' : 'Simular y autorizar'} disabled={!canPrepare} onClick={() => setShowPin(true)} style={{ marginTop:14 }}/>
      </div>
    </div>
  )
}

export default SendScreen
