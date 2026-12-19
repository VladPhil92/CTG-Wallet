import { useEffect, useRef, useState } from 'react'
import { useWallets } from '@privy-io/react-auth'
import { formatUnits, parseUnits } from 'ethers'
import toast from 'react-hot-toast'

import { AssetSelectModal } from '@/components/ui/AssetSelectModal'
import { ConfirmTxModal } from '@/components/ui/PinScreen'
import { Button, InfoBox, Row, ScreenHeader } from '@/components/ui/primitives'
import { T, br, fs } from '@/components/ui/tokens'
import { CanaryEvidenceActions } from '@/components/wallet/CanaryEvidenceActions'
import { ASSETS } from '@/constants'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import {
  canonicalAmountWithinBalance,
  canonicalBalanceModalRecord,
  listCanonicalPolygonSymbols,
  resolveCanonicalSpendBalance,
} from '@/services/canonicalAssetBalances'
import {
  authorizeCanonicalCryptoSendIntent,
  createCanonicalCryptoSendIntent,
  reconcileCanonicalCryptoSendIntent,
  registerCanonicalCryptoSendSubmission,
  type CanonicalWalletChainReconciliationResult,
  type CanonicalWalletChainSubmissionResult,
  type CanonicalWalletIntentAuthorizationResult,
} from '@/services/canonicalWalletApi'
import { resolveVerifiedPrimaryPrivyEvmWallet } from '@/services/canonicalIdentity'
import {
  monitorCanonicalWalletCanaryLifecycle,
  type WalletCanaryLifecycleState,
} from '@/services/walletCanaryLifecycle'
import { assertCanonicalWalletCanaryReadyForProviderAccess } from '@/services/walletCanaryPreflight'
import { verifyPin } from '@/services/securityService'
import { revalidateCanonicalWalletExecution } from '@/services/walletExecutionRevalidation'
import { broadcastCanonicalWalletSend } from '@/services/walletSendExecution'
import { assertCanonicalWalletSendExecutionReady } from '@/services/walletSendExecutionReadiness'
import { summarizeWalletSendPreflight } from '@/services/walletSendPresentation'
import {
  simulateCanonicalWalletSend,
  type WalletSendPreflightResult,
} from '@/services/walletSendPreflight'
import {
  clearPendingWalletSubmissionRecovery,
  loadPendingWalletSubmissionRecovery,
  persistPendingWalletSubmissionRecovery,
} from '@/services/walletSubmissionRecovery'
import { useWalletStore } from '@/store/walletStore'
import type { AssetSymbol } from '@/types'
import { fmtCrypto, isValidAddress } from '@/utils'

const SUPPORTED_SEND_ASSETS = new Set<AssetSymbol>(['POL', 'CTG', 'USDC', 'USDT'])
const CANARY_BUILD = import.meta.env.VITE_CANONICAL_WALLET_CANARY_BUILD === 'true'
const BROADCAST_ENABLED = CANARY_BUILD && import.meta.env.VITE_CANONICAL_WALLET_BROADCAST_ENABLED === 'true'

function newIdempotencyKey() {
  if (!globalThis.crypto?.randomUUID) {
    throw new Error('Secure browser UUID generation is unavailable')
  }
  return `wallet-send-${globalThis.crypto.randomUUID()}`
}

function reconciliationLabel(result: CanonicalWalletChainReconciliationResult | null) {
  switch (result?.status) {
    case 'pending_external': return 'pending_external'
    case 'confirmed_external': return 'confirmed_external'
    case 'reconciled': return 'reconciled'
    case 'failed': return 'failed'
    default: return null
  }
}

export const SendScreen: React.FC<{ onBack: () => void }> = ({ onBack }) => {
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
  const [preflight, setPreflight] = useState<WalletSendPreflightResult | null>(null)
  const [submitted, setSubmitted] = useState<CanonicalWalletChainSubmissionResult | null>(null)
  const [reconciliation, setReconciliation] = useState<CanonicalWalletChainReconciliationResult | null>(null)
  const [pendingRegistrationHash, setPendingRegistrationHash] = useState<string | null>(
    initialRecovery?.txHash ?? null,
  )
  const [working, setWorking] = useState(false)
  const [broadcasting, setBroadcasting] = useState(false)
  const [registering, setRegistering] = useState(false)
  const [reconciling, setReconciling] = useState(false)
  const [monitoringLifecycle, setMonitoringLifecycle] = useState(false)
  const [lifecycleOutcome, setLifecycleOutcome] = useState<WalletCanaryLifecycleState | null>(null)

  const fingerprintRef = useRef('')
  const idempotencyKeyRef = useRef('')
  const lifecycleAbortRef = useRef<AbortController | null>(null)

  useEffect(() => () => lifecycleAbortRef.current?.abort(), [])

  const canonicalBalances = canonicalBalanceModalRecord(overview.data)
  const canonicalSendSymbols = listCanonicalPolygonSymbols(overview.data)
    .filter(symbol => SUPPORTED_SEND_ASSETS.has(symbol))
  const canonicalBalance = resolveCanonicalSpendBalance(overview.data, asset)
  const canonicalBalanceText = canonicalBalance?.formattedBalance ?? '0'
  const numAmt = Number.parseFloat(amount) || 0
  const priceP = prices[asset] ?? ASSETS[asset].priceUSD ?? 0
  const supportedAsset = SUPPORTED_SEND_ASSETS.has(asset)
  const amountWithinCanonicalBalance = canonicalAmountWithinBalance(amount, canonicalBalance)
  const addrErr = to.length > 0 && !isValidAddress(to)
    ? 'Dirección Polygon inválida (debe empezar con 0x y tener 42 caracteres)'
    : undefined
  const canPrepare =
    supportedAsset
    && amountWithinCanonicalBalance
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

  const getPrivyEmbeddedWalletContext = () => {
    const embeddedWallets = wallets.filter(wallet => wallet.walletClientType === 'privy')
    if (embeddedWallets.length === 0) throw new Error('PRIVY_EMBEDDED_WALLET_REQUIRED')
    if (embeddedWallets.length !== 1) throw new Error('PRIVY_EMBEDDED_WALLET_AMBIGUOUS')

    return {
      embeddedWallet: embeddedWallets[0],
      embeddedWalletAddresses: embeddedWallets.map(wallet => wallet.address),
    }
  }

  const getCurrentCanonicalSigner = async () => {
    const refreshed = await overview.refetch()
    const canonicalOverview = refreshed.data
    if (!canonicalOverview) throw new Error('WALLET_OVERVIEW_REQUIRED')

    const { embeddedWallet, embeddedWalletAddresses } = getPrivyEmbeddedWalletContext()
    const canonicalWallet = resolveVerifiedPrimaryPrivyEvmWallet(canonicalOverview.externalAccounts)
    return { embeddedWallet, embeddedWalletAddresses, canonicalWallet }
  }

  const confirmPreparation = async (pin: string): Promise<boolean> => {
    const validPin = await verifyPin(pin)
    if (!validPin) return false

    setPreflight(null)
    setWorking(true)
    try {
      const accessToken = await canonical.getAccessToken()
      if (!accessToken) throw new Error('CANONICAL_SESSION_REQUIRED')
      if (!overview.data) throw new Error('WALLET_OVERVIEW_REQUIRED')
      if (!supportedAsset) throw new Error('WALLET_INTENT_ASSET_UNSUPPORTED')
      if (!isValidAddress(to)) throw new Error('WALLET_INTENT_DESTINATION_INVALID')

      const spendBalance = resolveCanonicalSpendBalance(overview.data, asset)
      if (!canonicalAmountWithinBalance(amount, spendBalance)) {
        throw new Error('WALLET_CANONICAL_BALANCE_INSUFFICIENT')
      }

      const { embeddedWallet } = getPrivyEmbeddedWalletContext()

      const canonicalWallet = resolveVerifiedPrimaryPrivyEvmWallet(overview.data.externalAccounts)
      if (spendBalance.accountAddress !== canonicalWallet.address.toLowerCase()) {
        throw new Error('WALLET_CANONICAL_BALANCE_ACCOUNT_MISMATCH')
      }

      const normalizedDestination = to.trim().toLowerCase()
      const amountBaseUnits = parseUnits(amount, spendBalance.decimals).toString()
      if (amountBaseUnits === '0') throw new Error('WALLET_INTENT_AMOUNT_INVALID')

      const fingerprint = [asset, normalizedDestination, amountBaseUnits].join(':')
      const creation = await createCanonicalCryptoSendIntent(accessToken, {
        idempotencyKey: getStableIdempotencyKey(fingerprint),
        chainId: 137,
        assetSymbol: asset,
        amountBaseUnits,
        destinationAddress: normalizedDestination,
      })

      // A canary build may create/read the durable intent while the kill-switch
      // is still disabled, but it cannot obtain the Privy provider until CTG One
      // independently reports the authenticated user/infrastructure ready.
      if (CANARY_BUILD) {
        await assertCanonicalWalletCanaryReadyForProviderAccess(accessToken)
      }

      const ethereumProvider = await embeddedWallet.getEthereumProvider()
      const simulation = await simulateCanonicalWalletSend(
        ethereumProvider,
        creation.intent,
        canonicalWallet.address,
        embeddedWallet.address,
      )

      // Retain the read-only evidence only for human-readable signing diagnostics.
      // CTG One never receives this browser evidence as authorization truth.
      setPreflight(simulation)

      // Browser simulation is UX-only. CTG One performs an independent trusted
      // simulation and returns the durable server authorization evidence.
      const authorization = await authorizeCanonicalCryptoSendIntent(
        accessToken,
        creation.intent,
        canonicalWallet.address,
      )

      setAuthorized(authorization)
      setShowPin(false)
      toast.success('Intent autorizado. Revisa monto, dirección y gas antes de cualquier firma.')
      return true
    } catch (error) {
      setPreflight(null)
      const code = error instanceof Error ? error.message : 'WALLET_SEND_PREFLIGHT_FAILED'
      toast.error(`Preparación bloqueada: ${code}`)
      return false
    } finally {
      setWorking(false)
    }
  }

  const reconcileHash = async (txHash: string, notify = true): Promise<boolean> => {
    if (!authorized) return false
    setReconciling(true)
    try {
      const accessToken = await canonical.getAccessToken()
      if (!accessToken) throw new Error('CANONICAL_SESSION_REQUIRED')
      const result = await reconcileCanonicalCryptoSendIntent(
        accessToken,
        authorized.intent.id,
        txHash,
      )
      setReconciliation(result)
      await overview.refetch()

      if (notify) {
        if (result.status === 'reconciled') toast.success('Transacción reconciliada por CTG One.')
        else if (result.status === 'failed') toast.error(`Transacción fallida: ${result.chainFailureCode ?? result.observation.failureCode ?? 'WALLET_CHAIN_FAILED'}`)
        else if (result.status === 'confirmed_external') toast.success(`Transacción confirmada en Polygon · ${result.chainConfirmations ?? 0} confirmaciones.`)
        else toast.success('Hash observado; confirmaciones/finality todavía pendientes.')
      }
      return true
    } catch (error) {
      const code = error instanceof Error ? error.message : 'WALLET_CHAIN_RECONCILIATION_FAILED'
      if (notify) toast.error(`No fue posible actualizar el estado on-chain: ${code}`)
      return false
    } finally {
      setReconciling(false)
    }
  }

  const startLifecycleMonitor = async (
    txHash: string,
    currentAuthorization: CanonicalWalletIntentAuthorizationResult,
    accessToken: string,
  ): Promise<void> => {
    lifecycleAbortRef.current?.abort()
    const controller = new AbortController()
    lifecycleAbortRef.current = controller
    setMonitoringLifecycle(true)
    setLifecycleOutcome(null)

    try {
      const outcome = await monitorCanonicalWalletCanaryLifecycle({
        signal: controller.signal,
        reconcile: (signal) => reconcileCanonicalCryptoSendIntent(
          accessToken,
          currentAuthorization.intent.id,
          txHash,
          signal,
        ),
        onUpdate: (result) => {
          setReconciliation(result)
        },
      })

      if (controller.signal.aborted) return
      setLifecycleOutcome(outcome.state)

      if (outcome.state === 'terminal' && outcome.lastResult) {
        await overview.refetch()
        if (outcome.lastResult.status === 'reconciled') {
          toast.success('Canary reconciliado automáticamente por CTG One.')
        } else {
          toast.error(`Canary finalizó con fallo on-chain: ${outcome.lastResult.chainFailureCode ?? outcome.lastResult.observation.failureCode ?? 'WALLET_CHAIN_FAILED'}`)
        }
      } else if (outcome.state === 'exhausted') {
        toast('Seguimiento automático finalizado. El mismo hash puede actualizarse manualmente.', { icon: 'ℹ️' })
      } else if (outcome.state === 'error') {
        const code = outcome.error instanceof Error ? outcome.error.message : 'WALLET_CHAIN_RECONCILIATION_FAILED'
        toast.error(`Seguimiento automático detenido: ${code}`)
      }
    } finally {
      if (lifecycleAbortRef.current === controller) {
        lifecycleAbortRef.current = null
        if (!controller.signal.aborted) setMonitoringLifecycle(false)
      }
    }
  }

  const registerExistingHash = async (
    txHash: string,
    currentAuthorization: CanonicalWalletIntentAuthorizationResult | null = authorized,
  ): Promise<boolean> => {
    if (!currentAuthorization) return false
    setRegistering(true)
    try {
      const accessToken = await canonical.getAccessToken()
      if (!accessToken) throw new Error('CANONICAL_SESSION_REQUIRED')
      const result = await registerCanonicalCryptoSendSubmission(
        accessToken,
        currentAuthorization.intent,
        txHash,
      )
      setSubmitted(result)
      setPendingRegistrationHash(null)
      clearPendingWalletSubmissionRecovery()
      await overview.refetch()
      toast.success('Hash registrado en CTG One. Validando estado on-chain…')

      // Registration and reconciliation are deliberately separate facts. A
      // reconciliation error never turns a successful hash registration into a
      // reason to broadcast again. Canary builds observe the same registered
      // intent/hash through a bounded monitor; normal builds keep one read.
      if (CANARY_BUILD) {
        void startLifecycleMonitor(txHash, currentAuthorization, accessToken)
      } else {
        await reconcileHash(txHash, false)
      }
      return true
    } catch (error) {
      const code = error instanceof Error ? error.message : 'WALLET_CHAIN_SUBMISSION_FAILED'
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
      toast.error('Broadcast deshabilitado: se requiere build canary + rollout gate.')
      return false
    }
    if (!authorized || !preflight || pendingRegistrationHash || submitted) return false

    setBroadcasting(true)
    try {
      const { embeddedWallet, embeddedWalletAddresses, canonicalWallet } = await getCurrentCanonicalSigner()
      const accessToken = await canonical.getAccessToken()
      if (!accessToken) throw new Error('CANONICAL_SESSION_REQUIRED')

      // Complete execution boundary before provider access: CTG One verifies
      // infrastructure/identity/readiness, durably binds this exact reviewed
      // client commit to the intent, then replays authorization against the
      // current kill-switch and allowlist. Any mismatch fails before signing.
      const executionAuthorization = await revalidateCanonicalWalletExecution(
        accessToken,
        authorized,
        canonicalWallet.address,
      )

      // Re-read CTG One's canonical financial/identity projection after server
      // revalidation. This closes the client-side stale-state window between
      // preparation and signing: wallet identity, intent/preflight binding,
      // asset registry and exact funded balance must still agree immediately
      // before the Privy provider can be obtained.
      const finalOverviewResult = await overview.refetch()
      const finalOverview = finalOverviewResult.data
      if (!finalOverview) throw new Error('WALLET_OVERVIEW_REQUIRED')

      assertCanonicalWalletSendExecutionReady(
        finalOverview,
        executionAuthorization,
        preflight,
        embeddedWalletAddresses,
      )
      setAuthorized(executionAuthorization)

      const ethereumProvider = await embeddedWallet.getEthereumProvider()
      const txHash = await broadcastCanonicalWalletSend(
        ethereumProvider,
        executionAuthorization,
        canonicalWallet.address,
        embeddedWallet.address,
      )

      // Persist the exact hash before attempting any server registration. From
      // this point recovery is registration-only; the UI must never broadcast a
      // second transaction to compensate for a lost/failed API response.
      persistPendingWalletSubmissionRecovery(executionAuthorization, txHash)
      setPendingRegistrationHash(txHash)
      setShowBroadcastPin(false)
      toast.success('Transacción canary transmitida. Registrando el mismo hash en CTG One…')
      await registerExistingHash(txHash, executionAuthorization)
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
    const intent = authorized.intent
    const intentAsset = (intent.assetSymbol ?? 'CTG') as AssetSymbol
    const intentAmount = intent.amountBaseUnits
      ? formatUnits(intent.amountBaseUnits, ASSETS[intentAsset].decimals)
      : amount
    const hash = submitted?.txHash ?? pendingRegistrationHash
    const chainStatus = reconciliationLabel(reconciliation)
    const terminal = chainStatus === 'reconciled' || chainStatus === 'failed'
    const preflightSummary = preflight ? summarizeWalletSendPreflight(preflight) : null

    const headline = chainStatus === 'reconciled'
      ? 'Confirmado y reconciliado'
      : chainStatus === 'failed'
        ? 'Transacción fallida'
        : chainStatus === 'confirmed_external'
          ? 'Confirmada · finality en progreso'
          : chainStatus === 'pending_external'
            ? 'En Polygon · confirmaciones pendientes'
            : submitted
              ? 'Hash registrado · observación pendiente'
              : pendingRegistrationHash
                ? 'Broadcast pendiente de registro'
                : 'Autorizado para firma'

    const signingNotice = preflightSummary
      ? preflightSummary.lowNativeReserve
        ? 'Advertencia: después de esta operación quedaría menos POL que una tarifa adicional al precio máximo actualmente cotizado. La estimación es read-only y CTG One revalidará el intent inmediatamente antes de firmar.'
        : `Estimación read-only tomada en el bloque ${preflightSummary.blockNumber}. CTG One revalidará identidad, guardrails y simulación server-side inmediatamente antes de firmar.`
      : 'No existe un resumen local de simulación para esta sesión. La firma permanece bloqueada; vuelva a preparar la operación.'

    return (
      <div style={{ flex:1, display:'flex', flexDirection:'column', alignItems:'center', justifyContent:'center', padding:36 }}>
        {showBroadcastPin && preflightSummary && <ConfirmTxModal title="Firmar y transmitir" details={[
          { label:'Para', value: intent.destinationAddress ?? '—' },
          { label:'Cantidad', value:`${intentAmount} ${intentAsset}` },
          { label:'Red', value:'Polygon · mainnet (137)' },
          { label:'Costo red est.', value:`${preflightSummary.estimatedNetworkFeePol} POL` },
          { label:'Balance / requerido', value:`${preflightSummary.observedNativeBalancePol} / ${preflightSummary.requiredNativeReservePol} POL` },
          { label:'Max fee', value:`${preflightSummary.maxFeePerGasGwei} gwei` },
        ]} notice={signingNotice} onConfirm={confirmBroadcast} onCancel={() => setShowBroadcastPin(false)}/>}

        <div style={{ width:64, height:64, borderRadius:'50%', background:T.goldD, display:'flex', alignItems:'center', justifyContent:'center', marginBottom:16, border:`1px solid ${T.brdA}` }}>
          <svg width={30} height={30} viewBox="0 0 24 24" fill="none" stroke={chainStatus === 'failed' ? T.red : T.gold} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round"><path d="M20 6 9 17l-5-5"/></svg>
        </div>
        <p style={{ fontSize:18, fontWeight:600, color:T.w, margin:'0 0 4px' }}>{headline}</p>
        <p style={{ fontSize:12, color:T.w40, margin:'0 0 18px', textAlign:'center', lineHeight:1.6 }}>
          {fmtCrypto(intentAmount, ASSETS[intentAsset].decimals)} {intentAsset} · Polygon<br/>
          {chainStatus === 'reconciled'
            ? 'CTG One observó suficiente evidencia on-chain y cerró la reconciliación canónica.'
            : chainStatus === 'failed'
              ? 'CTG One observó una condición on-chain fallida; no se realizará un rebroadcast automático.'
              : submitted
                ? monitoringLifecycle
                  ? 'El hash está registrado. CTG One está observando Polygon automáticamente con un presupuesto acotado y sin rebroadcast.'
                  : 'El hash ya está registrado. CTG One deriva confirmaciones y evidencia directamente de Polygon.'
                : pendingRegistrationHash
                  ? 'La transacción ya fue transmitida. Solo se permite reintentar el registro del mismo hash.'
                  : 'CTG One autorizó el intent con simulación independiente. La firma requiere una segunda confirmación informada.'}
        </p>
        <div style={{ width:'100%', maxWidth:420, marginBottom:20 }}>
          <Row label="Intent" value={`${intent.id.slice(0,8)}…${intent.id.slice(-6)}`}/>
          <Row label="Wallet autorizada" value={`${authorized.authorizedWalletAddress.slice(0,8)}…${authorized.authorizedWalletAddress.slice(-6)}`}/>
          <Row label="Digest servidor" value={`${authorized.simulationDigestSha256.slice(0,10)}…${authorized.simulationDigestSha256.slice(-8)}`}/>
          {preflightSummary && <Row label="Gas estimado" value={`${preflightSummary.estimatedGasUnits} · ${preflightSummary.estimatedNetworkFeePol} POL`}/>} 
          {preflightSummary && <Row label="Reserva POL" value={`${preflightSummary.observedNativeBalancePol} / ${preflightSummary.requiredNativeReservePol} POL`}/>} 
          {preflightSummary && <Row label="Bloque simulación" value={String(preflightSummary.blockNumber)}/>} 
          <Row label="Estado" value={chainStatus ?? (submitted ? 'submitted' : pendingRegistrationHash ? 'broadcast / registration pending' : 'authorized')}/>
          {submitted && <Row label="Lifecycle" value={monitoringLifecycle ? 'monitoring' : lifecycleOutcome ?? 'idle'}/>} 
          {hash && <Row label="Tx hash" value={`${hash.slice(0,12)}…${hash.slice(-10)}`}/>} 
          {reconciliation?.chainBlockNumber && <Row label="Bloque" value={String(reconciliation.chainBlockNumber)}/>} 
          {reconciliation?.chainConfirmations !== null && reconciliation?.chainConfirmations !== undefined && <Row label="Confirmaciones" value={String(reconciliation.chainConfirmations)}/>} 
        </div>

        {submitted ? (
          <>
            <InfoBox color={chainStatus === 'failed' ? T.red : chainStatus === 'reconciled' ? T.green : T.amber}>
              {chainStatus === 'reconciled'
                ? 'Reconciliación completada. El historial canónico debe reflejar el estado final del intent.'
                : chainStatus === 'failed'
                  ? `CTG One marcó la observación como fallida: ${reconciliation?.chainFailureCode ?? reconciliation?.observation.failureCode ?? 'WALLET_CHAIN_FAILED'}.`
                  : monitoringLifecycle
                    ? 'Seguimiento canary automático activo. Solo consulta el mismo intent/hash registrado; no tiene acceso a firma ni broadcast.'
                    : lifecycleOutcome === 'exhausted'
                      ? 'El presupuesto automático terminó sin estado terminal. Puede solicitar otra observación del mismo hash manualmente.'
                      : lifecycleOutcome === 'error'
                        ? 'El seguimiento automático se detuvo por un error de transporte o contrato. El mismo hash permanece como única referencia válida.'
                        : 'CTG One ya tiene el hash. Las confirmaciones, el recibo, la vinculación del signer/destino/importe y la finality se derivan server-side; el cliente no puede suministrar esa evidencia.'}
            </InfoBox>
            {!terminal && <Button label={monitoringLifecycle ? 'Monitoreando Polygon…' : reconciling ? 'Consultando Polygon…' : 'Actualizar estado on-chain'} disabled={monitoringLifecycle || reconciling} onClick={() => void reconcileHash(submitted.txHash)} style={{ marginTop:14 }}/>} 
          </>
        ) : pendingRegistrationHash ? (
          <>
            <InfoBox color={T.amber}>No vuelva a firmar ni transmitir. El único paso permitido es registrar nuevamente este mismo hash en CTG One.</InfoBox>
            <Button label={registering ? 'Registrando…' : 'Reintentar registro'} disabled={registering} onClick={() => void registerExistingHash(pendingRegistrationHash)} style={{ marginTop:14 }}/>
          </>
        ) : BROADCAST_ENABLED && preflightSummary ? (
          <>
            <InfoBox color={preflightSummary.lowNativeReserve ? T.amber : T.green}>{signingNotice}</InfoBox>
            <Button label={broadcasting ? 'Transmitiendo canary…' : 'Revisar y firmar canary'} disabled={broadcasting} onClick={() => setShowBroadcastPin(true)} style={{ marginTop:14 }}/>
          </>
        ) : BROADCAST_ENABLED ? (
          <InfoBox color={T.red}>La firma permanece bloqueada porque no hay evidencia read-only de preflight disponible para mostrar al usuario. Vuelva a preparar el intent; no se permite firmar a ciegas.</InfoBox>
        ) : (
          <InfoBox color={T.amber}>La firma real permanece cerrada. Se requieren simultáneamente `VITE_CANONICAL_WALLET_CANARY_BUILD=true`, `VITE_CANONICAL_WALLET_BROADCAST_ENABLED=true` y autorización canary server-side inmediatamente antes de firmar.</InfoBox>
        )}

        <CanaryEvidenceActions intentId={intent.id} terminal={terminal} />

        {!pendingRegistrationHash && <Button label="Volver" onClick={onBack} variant="ghost" fullWidth={false} style={{ padding:'12px 36px', marginTop:18 }}/>} 
      </div>
    )
  }

  return (
    <div style={{ flex:1, display:'flex', flexDirection:'column', position:'relative' }}>
      {showPin && <ConfirmTxModal title="Autorizar preparación" details={[
        { label:'Para', value: to || '—' },
        { label:'Cantidad', value:`${amount} ${asset}` },
        { label:'Saldo canónico', value:`${canonicalBalance ? canonicalBalanceText : 'No disponible'} ${asset}` },
        { label:'Acción', value:'Crear intent + simular + autorizar' },
      ]} notice="Este PIN no mueve fondos. El saldo mostrado proviene del read model canónico de Polygon; CTG One volverá a validar el intent y la simulación antes de cualquier firma." onConfirm={confirmPreparation} onCancel={() => setShowPin(false)}/>}

      {showAsset && (
        <AssetSelectModal
          title="Seleccionar activo"
          selected={asset}
          balances={canonicalBalances}
          prices={prices}
          allowedSymbols={canonicalSendSymbols}
          onSelect={symbol => {
            setAsset(symbol)
            setAmount('')
          }}
          onClose={() => setShowAsset(false)}
        />
      )}

      <ScreenHeader title="Enviar" onBack={onBack}/>
      <div style={{ flex:1, padding:'16px 20px', overflowY:'auto' }}>
        {overview.isLoading && <InfoBox color={T.gold}>Sincronizando el balance canónico de Polygon…</InfoBox>}
        {overview.error && <InfoBox color={T.red}>No fue posible validar el balance con CTG One. Enviar permanece bloqueado; no se usa ningún saldo local como fallback.</InfoBox>}

        <label style={{ fontSize:fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', display:'block', marginBottom:8 }}>Activo</label>
        <button
          onClick={() => setShowAsset(true)}
          disabled={canonicalSendSymbols.length === 0}
          style={{ width:'100%', display:'flex', alignItems:'center', gap:10, padding:'12px 16px', background:T.bg3, border:`1px solid ${T.brd}`, borderRadius:br.md, cursor:canonicalSendSymbols.length > 0 ? 'pointer' : 'not-allowed', marginBottom:14, opacity:canonicalSendSymbols.length > 0 ? 1 : 0.55 }}
        >
          <img src={`/icons/${asset.toLowerCase()}.png`} onError={e => { (e.target as HTMLImageElement).style.display='none' }} style={{ width:24, height:24, borderRadius:'50%' }} alt=""/>
          <span style={{ flex:1, fontSize:fs.sm, fontWeight:700, color:T.w, textAlign:'left' }}>{ASSETS[asset].name} ({canonicalBalance ? fmtCrypto(canonicalBalanceText, ASSETS[asset].decimals) : '—'} {asset})</span>
          <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke={T.w40} strokeWidth={2} strokeLinecap="round"><path d="M6 9l6 6 6-6"/></svg>
        </button>
        {!supportedAsset && <p style={{ fontSize:fs.xs, color:T.amber, margin:'-6px 0 14px' }}>Este activo todavía no está habilitado en el contrato canónico de envío V1.</p>}
        {!overview.isLoading && !overview.error && supportedAsset && !canonicalBalance && <p style={{ fontSize:fs.xs, color:T.red, margin:'-6px 0 14px' }}>CTG One no reporta un balance Polygon canónico para este activo. La preparación permanece bloqueada.</p>}

        <label style={{ fontSize:fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', display:'block', marginBottom:6 }}>Dirección Polygon</label>
        <input value={to} onChange={e => setTo(e.target.value)} placeholder="0x742d35Cc..." style={{ width:'100%', padding:'13px 16px', background:T.bg3, border:`1px solid ${addrErr ? T.red : T.brd}`, borderRadius:br.md, fontSize:13, color:T.w, outline:'none', boxSizing:'border-box' as const, fontFamily:'monospace', marginBottom:4 }}/>
        {addrErr && <p style={{ fontSize:fs.xs, color:T.red, margin:'0 0 10px' }}>{addrErr}</p>}
        {!addrErr && <div style={{ marginBottom:14 }}/>} 

        <label style={{ fontSize:fs.xs, fontWeight:700, color:T.w40, textTransform:'uppercase', letterSpacing:'0.1em', display:'block', marginBottom:6 }}>Cantidad</label>
        <div style={{ position:'relative', marginBottom:8 }}>
          <input value={amount} disabled={!canonicalBalance} onChange={e => setAmount(e.target.value.replace(/[^0-9.]/g,''))} placeholder="0.00" style={{ width:'100%', padding:'13px 60px 13px 16px', background:T.bg3, border:`1px solid ${T.brd}`, borderRadius:br.md, fontSize:22, fontWeight:300, color:T.w, outline:'none', boxSizing:'border-box' as const, fontFamily:'inherit', opacity:canonicalBalance ? 1 : 0.55 }}/>
          <span style={{ position:'absolute', right:16, top:'50%', transform:'translateY(-50%)', fontSize:fs.base, fontWeight:700, color:T.gold }}>{asset}</span>
        </div>
        <button disabled={!canonicalBalance} onClick={() => canonicalBalance && setAmount(canonicalBalanceText)} style={{ background:T.goldD, border:`1px solid ${T.brd}`, borderRadius:8, padding:'4px 10px', cursor:canonicalBalance ? 'pointer' : 'not-allowed', fontSize:10, fontWeight:700, color:T.gold, marginBottom:14, fontFamily:'inherit', opacity:canonicalBalance ? 1 : 0.45 }}>MAX</button>
        {amount && canonicalBalance && !amountWithinCanonicalBalance && <p style={{ fontSize:fs.xs, color:T.red, margin:'-6px 0 14px' }}>La cantidad excede el balance canónico o no tiene un formato válido.</p>}

        {canPrepare && <div style={{ marginBottom:14 }}>
          <Row label="Balance autorizado UI" value={`${fmtCrypto(canonicalBalanceText, ASSETS[asset].decimals)} ${asset} · CTG One/Polygon`}/>
          {priceP > 0 && <Row label="Valor aproximado" value={`$${(numAmt*priceP).toFixed(2)} USD · precio indicativo`}/>} 
          <Row label="Siguiente paso" value="Preflight + autorización server-side"/>
        </div>}
        <InfoBox color={T.amber}>El PIN de preparación no mueve fondos. La UI ya no consulta balances Zustand/localStorage para decidir disponibilidad: el monto debe caber exactamente en `blockchain.positions` de CTG One. Luego el servidor crea el intent, revalida identidad y ejecuta simulación trusted antes de autorizar.</InfoBox>
        <Button label={working ? 'Preparando…' : 'Simular y autorizar'} disabled={!canPrepare} onClick={() => setShowPin(true)} style={{ marginTop:14 }}/>
      </div>
    </div>
  )
}

export default SendScreen