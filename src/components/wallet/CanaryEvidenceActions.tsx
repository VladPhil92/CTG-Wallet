import { useState } from 'react'
import toast from 'react-hot-toast'

import { Button, InfoBox, Row } from '@/components/ui/primitives'
import { T } from '@/components/ui/tokens'
import { useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import {
  fetchCanonicalWalletCanaryEvidence,
  WalletCanaryEvidenceClientError,
  type CanonicalWalletCanaryEvidence,
} from '@/services/walletCanaryEvidence'

const CANARY_BUILD = import.meta.env.VITE_CANONICAL_WALLET_CANARY_BUILD === 'true'

function compact(value: string, head = 10, tail = 8) {
  return value.length <= head + tail + 1
    ? value
    : `${value.slice(0, head)}…${value.slice(-tail)}`
}

function evidenceFileName(evidence: CanonicalWalletCanaryEvidence) {
  return `ctg-wallet-canary-evidence-${evidence.intent.id}-${evidence.bundleDigestSha256.slice(0, 12)}.json`
}

function downloadEvidence(evidence: CanonicalWalletCanaryEvidence) {
  const blob = new Blob([`${JSON.stringify(evidence, null, 2)}\n`], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = evidenceFileName(evidence)
  anchor.rel = 'noopener'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  globalThis.setTimeout(() => URL.revokeObjectURL(url), 0)
}

export const CanaryEvidenceActions: React.FC<{
  intentId: string
  terminal: boolean
}> = ({ intentId, terminal }) => {
  const canonical = useCanonicalAuth()
  const [evidence, setEvidence] = useState<CanonicalWalletCanaryEvidence | null>(null)
  const [loading, setLoading] = useState(false)

  if (!CANARY_BUILD || !terminal) return null

  const capture = async () => {
    setLoading(true)
    try {
      const accessToken = await canonical.getAccessToken()
      if (!accessToken) throw new WalletCanaryEvidenceClientError('CANONICAL_SESSION_REQUIRED', 401)

      const next = await fetchCanonicalWalletCanaryEvidence(accessToken, intentId)
      if (
        !next.reconciliation.terminal
        || (next.intent.status !== 'reconciled' && next.intent.status !== 'failed')
      ) {
        throw new WalletCanaryEvidenceClientError('WALLET_CANARY_EVIDENCE_NOT_TERMINAL', 409)
      }

      setEvidence(next)
      toast.success('Evidencia canary verificada y lista para exportar.')
    } catch (error) {
      const code = error instanceof WalletCanaryEvidenceClientError
        ? error.code
        : error instanceof Error
          ? error.message
          : 'WALLET_CANARY_EVIDENCE_UNAVAILABLE'
      toast.error(`Evidencia no disponible: ${code}`)
    } finally {
      setLoading(false)
    }
  }

  return (
    <div style={{ width: '100%', maxWidth: 420, marginTop: 14 }}>
      {evidence ? (
        <>
          <InfoBox color={evidence.intent.status === 'failed' ? T.red : T.green}>
            Bundle canary validado localmente contra el commit durable del cliente y su digest SHA-256. Este archivo contiene solo la evidencia sanitizada entregada por CTG One.
          </InfoBox>
          <div style={{ marginTop: 12 }}>
            <Row label="Client commit" value={compact(evidence.clientArtifact.commit)} />
            <Row label="Evidence digest" value={compact(evidence.bundleDigestSha256)} />
            <Row label="Observaciones" value={String(evidence.reconciliation.observations.length)} />
            <Row label="Estado terminal" value={evidence.intent.status} />
          </div>
          <Button
            label="Descargar evidencia JSON"
            onClick={() => downloadEvidence(evidence)}
            style={{ marginTop: 12 }}
          />
        </>
      ) : (
        <>
          <InfoBox color={T.amber}>
            El estado on-chain ya es terminal. Capture ahora el bundle canónico para verificar provenance, historial de observaciones y digest antes de cerrar el canary.
          </InfoBox>
          <Button
            label={loading ? 'Verificando evidencia…' : 'Capturar evidencia canary'}
            disabled={loading}
            onClick={() => void capture()}
            style={{ marginTop: 12 }}
          />
        </>
      )}
    </div>
  )
}

export default CanaryEvidenceActions
