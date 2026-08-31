import { useRef, useState } from 'react'
import { useWallets } from '@privy-io/react-auth'
import { formatUnits, parseUnits } from 'ethers'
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
  registerCanonicalCryptoSendSubmission,
  type CanonicalWalletIntentAuthorizationResult,
  type CanonicalWalletIntentSubmissionResult,
} from '@/services/canonicalWalletApi'
import { resolveVerifiedPrimaryPrivyEvmWallet } from '@/services/canonicalIdentity'
import { verifyPin } from '@/services/securityService'
import { broadcastCanonicalWalletSend } from '@/services/walletSendExecution'
import { simulateCanonicalWalletSend } from '@/services/walletSendPreflight'
import {
  clearPendingWalletSubmissionRecovery,
  loadPendingWalletSubmissionRecovery,
  persistPendingWalletSubmissionRecovery,
} from '@/services/walletSubmissionRecovery'
import { useWalletStore } from '@/store/walletStore'
import type { AssetSymbol } from '@/types'
import { fmtCrypto, isValidAddress } from '@/utils'

const SUPPORTED_SEND_ASSETS = new Set<AssetSymbol>(['POL', 'CTG', 'USDC', 'USDT'])
const BROADCAST_ENABLED = import.meta.env.VITE_CANONICAL_WALLET_BROADCAST_ENABLED === 'true'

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
  const [initialRecovery] = useState(() => loadPendingWalletSubmissionRecovery())

  const [asset, setAsset] = useState<AssetSymbol>('CTG')
  const [showAsset, setShowAsset] = useState(false)
  const [to, setTo] = useState('')
  const [amount, setAmount] = useState('')
  const [showPin, setShowPin] = useState(false)
  const [showBroadcastPin, setShowBroadcastPin] = useState(false)
  const [authorized, setAuthorized] = useState<CanonicalWalletIntentAuthorizationResult | null>(
    initialRecovery?.authorization ?? null,
  )
  const [submitted, setSubmitted] = useState<CanonicalWalletIntentSubmissionResult | null>(null)
  const [pendingRegistrationHash, setPendingRegistrationHash] = useState<string | null>(
    initialRecovery?.txHash ?? null,
  )
  const [working, setWorking] = useState(false)
  const [broadcasting, setBroadcasting] = useState(false)
  const [registering, setRegistering] = useState(false)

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

  const getCurrentCanonicalSigner = async () => {
    const refreshed = await overview.refetch()
    const canonicalOverview = refreshed.data
    if (!canonicalOverview) throw new Error('WALLET_OVERVIEW_REQUIRED')

    const embeddedWallet = wallets.find(wallet => wallet.walletClientType === 'privy') ?? null
    if (!embeddedWallet) throw new Error('PRIVY_EMBEDDED_WALLET_REQUIRED')
    const canonicalWallet = resolveVerifiedPrimaryPrivyEvmWallet(canonicalOverview.externalAccounts)
    return { embeddedWallet, canonicalWallet }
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
      await simulateCanonicalWalletSend(
        ethereumProvider,
        creation.intent,
        canonicalWallet.address,
        embeddedWallet.address,
      )

      // Browser simulation is a user-facing preflight only. CTG One performs an
      // independent trusted simulation and returns the durable server digest.
      const authorization = await authorizeCanonicalCryptoSendIntent(
        accessToken,
        creation.intent,
        canonicalWallet.address,
      )

      setAuthorized(authorization)
      setShowPin(false)
      toast.success('Intent autorizado por CTG One. Aún no se ha transmitido on-chain.')
      return true
    } catch (error) {
      const code = error instanceof Error ? error.message : 'WALLET_SEND_PREFLIGHT_FAILED'
      toast.error(`Preparación bloqueada: ${code}`)
      return false
    } finally {
      setWorking(false)
    }
  }

  const registerExistingHash = async (txHash: string): Promise<boolean> => {
    if (!authorized) return false
    setRegistering(true)
    try {
      const accessToken = await canonical.getAccessToken()
      if (!accessToken) throw new Error('CANONICAL_SESSION_REQUIRED')
      const { canonicalWallet } = await getCurrentCanonicalSigner()
      const result = await registerCanonicalCryptoSendSubmission(
        accessToken,
        authorized.intent,
        txHash,
        canonicalWallet.address,
      )
      setSubmitted(result)
      setPendingRegistrationHash(null)
      clearPendingWalletSubmissionRecovery()
      await overview.refetch()
      toast.success('Hash registrado en CTG One. Confirmación on-chain pendiente.')
      return true
    } catch (error) {
      const code = error instanceof Error ? error.message : 'WALLET_SUBMISSION_REGISTRATION_FAILED'
      toast.error(`Broadcast realizado; registro pendiente: ${code}`)
      return false
    } finally {
      setRegistering(false)
    }
  }

  const confirmBroadcast = async (pin: string): Promise<boolean> => {
    const validPin = await verifyPin(pin)
    if (!validPin) return false
    if (!BROADCAST_ENABLED) {
      toast.error('Broadcast deshabilitado por rollout gate.')
      return false
    }
    if (!authorized || pendingRegistrationHash || submitted) return false

    setBroadcasting(true)
    try {
      const { embeddedWallet, canonicalWallet } = await getCurrentCanonicalSigner()
      const ethereumProvider = await embeddedWallet.getEthereumProvider()
      const txHash = await broadcastCanonicalWalletSend(
        ethereumProvider,
        authorized,
        canonicalWallet.address,
        embeddedWallet.address,
      )

      // Persist the exact hash before attempting any server registration. From
      // this point recovery is registration-only; the UI must never broadcast a
      // second transaction to compensate for a lost/failed API response.
      persistPendingWalletSubmissionRecovery(authorized, txHash)
      setPendingRegistrationHash(txHash)
      setShowBroadcastPin(false)
      toast.success('Transacción transmitida. Registrando el mismo hash en CTG One…')
      await registerExistingHash(txHash)
      return true
    } catch (error) {
      const code = error instanceof Error ? error.message : 'WALLET_BROADCAST_FAILED'
      toast.error(`Broadcast bloqueado: ${code}`)
      return false
    } finally {
      setBroadcasting(false)
    }
  }

  if (authorized) {
    const intent = submitted?.intent ?? authorized.intent
    const intentAsset = (intent.assetSymbol ?? 'CTG') as AssetSymbol
    const intentAmount = intent.amountBaseUnits
      ? formatUnits(intent.amountBaseUnits, ASSETS[intentAsset].decimals)
      : amount
    const hash = submitted?.txHash ?? pendingRegistrationHash

    return (
      <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:36 }}>
        {showBroadcastPin && <ConfirmTxModal title="Firmar y transmitir" details={[
          { label:'Para', value: intent.destinationAddress ? `${intent.destinationAddress.slice(0,8)}…${intent.destinationAddress.slice(-6)}` : '—' },
          { label:'Cantidad', value:`${intentAmount} ${intentAsset}` },
          { label:'Red', value:'Polygon · mainnet' },
        ]} onConfirm={confirmBroadcast} onCancel={() => setShowBroadcastPin(false)}/>}

        <div style={{ width:64, height:64, borderRadius:'50%', background:T.goldD, display:'flex', alignItems:'center', justifyContent:'center', marginBottom:16, border:`1px solid ${T.brdA}` }}>
          <svg width={30} height={30} viewBox="0 0 24 24" fill="none" stroke={T.gold} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
        </div>
        <p style={{ fontSize:18, fontWeight:600, color:T.w, margin:'0 0 4px' }}>
          {submitted ? 'Enviado · confirmación pendiente' : pendingRegistrationHash ? 'Broadcast pendiente de registro' : 'Autorizado para firma'}
        </p>
        <p style={{ fontSize:12, color:T.w40, margin:'0 0 18px', textAlign:'center', lineHeight:1.6 }}>
          {fmtCrypto(intentAmount, ASSETS[intentAsset].decimals)} {intentAsset} · Polygon<br/>
          {submitted
            ? 'CTG One registró el hash; finality y reconciliación todavía no se han declarado.'
            : pendingRegistrationHash
              ? 'La transacción ya fue transmitida. Solo se permite reintentar el registro del mismo hash.'
              : 'CTG One autorizó el intent con simulación independiente. La firma requiere una segunda confirmación.'}
        </p>
        <div style={{ width:'100%', maxWidth:420, marginBottom:20 }}>
          <Row label="Intent" value={`${intent.id.slice(0,8)}…${intent.id.slice(-6)}`}/>
          <Row label="Wallet autorizada" value={`${authorized.authorizedWalletAddress.slice(0,8)}…${authorized.authorizedWalletAddress.slice(-6)}`}/>
          <Row label="Digest servidor" value={`${authorized.simulationDigestSha256.slice(0,10)}…${authorized.simulationDigestSha256.slice(-8)}`}/>
          <Row label="Estado" value={submitted ? 'submitted' : pendingRegistrationHash ? 'broadcast / registration pending' : 'authorized'}/>
          {hash && <Row label="Tx hash" value={`${hash.slice(0,12)}…${hash.slice(-10)}`}/>} 
        </div>

        {submitted ? (
          <InfoBox color={T.amber}>`submitted` no significa confirmado. CTG One debe observar finality, manejar reemplazos/reorgs y reconciliar antes de marcar la operación como completada.</InfoBox>
        ) : pendingRegistrationHash ? (
          <>
            <InfoBox color={T.amber}>No vuelva a firmar ni transmitir. El único paso permitido es registrar nuevamente este mismo hash en CTG One.</InfoBox>
            <Button label={registering ? 'Registrando…' : 'Reintentar registro'} disabled={registering} onClick={() => void registerExistingHash(pendingRegistrationHash)} style={{ marginTop:14 }}/>
          </>
        ) : BROADCAST_ENABLED ? (
          <>
            <InfoBox color={T.amber}>La siguiente acción sí solicitará una firma real a la wallet Privy y transmitirá la transacción a Polygon. CTG One registrará inmediatamente el hash resultante.</InfoBox>
            <Button label={broadcasting ? 'Transmitiendo…' : 'Firmar y transmitir'} disabled={broadcasting} onClick={() => setShowBroadcastPin(true)} style={{ marginTop:14 }}/>
          </>
        ) : (
          <InfoBox color={T.amber}>La fase de firma/broadcast está desplegada pero cerrada por `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=false` hasta completar el canary integrado con CTG One.</InfoBox>
        )}

        {!pendingRegistrationHash && <Button label="Volver" onClick={onBack} variant="ghost" fullWidth={false} style={{ padding:'12px 36px', marginTop:18 }}/>} 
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

        {canPrepare && <div style={{ marginBottom:14 }}><Row label="Valor aproximado" value={`$${(numAmt*priceP).toFixed(2)} USD`}/><Row label="Siguiente paso" value="Preflight + autorización server-side"/></div>}
        <InfoBox color={T.amber}>El PIN de preparación no mueve fondos. Primero se crea un intent durable, el cliente hace un preflight read-only y CTG One ejecuta su propia simulación trusted antes de autorizar. La firma real es un paso separado.</InfoBox>
        <Button label={working ? 'Preparando…' : 'Simular y autorizar'} disabled={!canPrepare} onClick={() => setShowPin(true)} style={{ marginTop:14 }}/>
      </div>
    </div>
  )
}

export default SendScreen
