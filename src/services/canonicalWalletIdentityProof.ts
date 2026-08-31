import { getCtgOneBaseUrl } from '@/config/ctgOne'

export const CANONICAL_WALLET_IDENTITY_PROOF_VERSION = 'ctg-wallet-identity-proof-v1' as const
const CANONICAL_WALLET_IDENTITY_PROOF_PATH = '/api/wallet/identity/proof' as const

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const EVM_ADDRESS_RE = /^0x[0-9a-f]{40}$/
const SHA256_RE = /^[0-9a-f]{64}$/
const PRIVY_USER_ID_RE = /^did:privy:[A-Za-z0-9:_-]{3,255}$/

export type CanonicalWalletIdentityProofLinkMode = 'new' | 'legacy_preserve'

export interface CanonicalWalletIdentityProof {
  version: typeof CANONICAL_WALLET_IDENTITY_PROOF_VERSION
  status: 'verified'
  canonicalUserId: string
  walletAddress: string
  linkMode: CanonicalWalletIdentityProofLinkMode
  legacyPreserved: boolean
  verifiedAt: string
  walletVerifiedAt: string
  principalBindingDigestSha256: string
}

export interface CanonicalWalletIdentityProofVerificationInput {
  canonicalUserId: string
  privyUserId: string
  activeWalletAddress: string
  canonicalLinkMode: CanonicalWalletIdentityProofLinkMode
  canonicalLegacyPreserved: boolean
}

export class CanonicalWalletIdentityProofError extends Error {
  constructor(
    public readonly code: string,
    public readonly status: number,
  ) {
    super(code)
    this.name = 'CanonicalWalletIdentityProofError'
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isIsoTimestamp(value: unknown): value is string {
  return typeof value === 'string' && value.length >= 20 && Number.isFinite(Date.parse(value))
}

function contractViolation(): never {
  throw new CanonicalWalletIdentityProofError('WALLET_IDENTITY_PROOF_CONTRACT_VIOLATION', 502)
}

export function parseCanonicalWalletIdentityProof(payload: unknown): CanonicalWalletIdentityProof {
  if (!isRecord(payload) || !isRecord(payload.proof)) contractViolation()
  const proof = payload.proof

  if ('provider_user_id' in proof || 'providerUserId' in proof || 'privyUserId' in proof) {
    throw new CanonicalWalletIdentityProofError('WALLET_IDENTITY_PROOF_PRINCIPAL_DISCLOSURE', 502)
  }

  const canonicalUserId = typeof proof.canonicalUserId === 'string' ? proof.canonicalUserId.trim() : ''
  const walletAddress = typeof proof.walletAddress === 'string' ? proof.walletAddress.trim() : ''
  const digest = typeof proof.principalBindingDigestSha256 === 'string'
    ? proof.principalBindingDigestSha256.trim()
    : ''

  if (
    proof.version !== CANONICAL_WALLET_IDENTITY_PROOF_VERSION ||
    proof.status !== 'verified' ||
    !UUID_RE.test(canonicalUserId) ||
    !EVM_ADDRESS_RE.test(walletAddress) ||
    walletAddress !== walletAddress.toLowerCase() ||
    (proof.linkMode !== 'new' && proof.linkMode !== 'legacy_preserve') ||
    typeof proof.legacyPreserved !== 'boolean' ||
    proof.legacyPreserved !== (proof.linkMode === 'legacy_preserve') ||
    !isIsoTimestamp(proof.verifiedAt) ||
    !isIsoTimestamp(proof.walletVerifiedAt) ||
    !SHA256_RE.test(digest)
  ) {
    contractViolation()
  }

  return {
    version: CANONICAL_WALLET_IDENTITY_PROOF_VERSION,
    status: 'verified',
    canonicalUserId,
    walletAddress,
    linkMode: proof.linkMode,
    legacyPreserved: proof.legacyPreserved,
    verifiedAt: proof.verifiedAt,
    walletVerifiedAt: proof.walletVerifiedAt,
    principalBindingDigestSha256: digest,
  }
}

async function readApiError(response: Response): Promise<CanonicalWalletIdentityProofError> {
  let code = 'WALLET_IDENTITY_PROOF_UNAVAILABLE'
  try {
    const body = await response.json() as { error?: unknown }
    if (typeof body.error === 'string' && body.error) code = body.error
  } catch {
    // Keep the bounded fallback when upstream does not return JSON.
  }
  return new CanonicalWalletIdentityProofError(code, response.status)
}

export async function fetchCanonicalWalletIdentityProof(
  accessToken: string,
  signal?: AbortSignal,
): Promise<CanonicalWalletIdentityProof> {
  const token = accessToken.trim()
  if (!token) {
    throw new CanonicalWalletIdentityProofError('CANONICAL_SESSION_REQUIRED', 401)
  }

  const response = await fetch(`${getCtgOneBaseUrl()}${CANONICAL_WALLET_IDENTITY_PROOF_PATH}`, {
    method: 'GET',
    headers: {
      Accept: 'application/json',
      Authorization: `Bearer ${token}`,
    },
    cache: 'no-store',
    credentials: 'omit',
    signal,
  })

  if (!response.ok) throw await readApiError(response)

  let payload: unknown
  try {
    payload = await response.json()
  } catch {
    contractViolation()
  }

  return parseCanonicalWalletIdentityProof(payload)
}

async function sha256Hex(material: string): Promise<string> {
  const subtle = globalThis.crypto?.subtle
  if (!subtle) {
    throw new CanonicalWalletIdentityProofError('WALLET_IDENTITY_PROOF_CRYPTO_UNAVAILABLE', 503)
  }

  const bytes = new TextEncoder().encode(material)
  const digest = await subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function buildCanonicalWalletPrincipalBindingDigest(input: {
  canonicalUserId: string
  privyUserId: string
  walletAddress: string
  linkMode: CanonicalWalletIdentityProofLinkMode
  verifiedAt: string
}): Promise<string> {
  const canonicalUserId = input.canonicalUserId.trim()
  const privyUserId = input.privyUserId.trim()
  const walletAddress = input.walletAddress.trim().toLowerCase()

  if (!UUID_RE.test(canonicalUserId)) {
    throw new CanonicalWalletIdentityProofError('INVALID_CANONICAL_USER_ID', 409)
  }
  if (!PRIVY_USER_ID_RE.test(privyUserId)) {
    throw new CanonicalWalletIdentityProofError('INVALID_PRIVY_USER_ID', 409)
  }
  if (!EVM_ADDRESS_RE.test(walletAddress)) {
    throw new CanonicalWalletIdentityProofError('INVALID_EVM_ADDRESS', 409)
  }
  if (input.linkMode !== 'new' && input.linkMode !== 'legacy_preserve') {
    throw new CanonicalWalletIdentityProofError('INVALID_WALLET_IDENTITY_LINK_MODE', 409)
  }
  if (!isIsoTimestamp(input.verifiedAt)) {
    throw new CanonicalWalletIdentityProofError('INVALID_WALLET_IDENTITY_VERIFIED_AT', 409)
  }

  const material = [
    CANONICAL_WALLET_IDENTITY_PROOF_VERSION,
    canonicalUserId,
    privyUserId,
    walletAddress,
    input.linkMode,
    input.verifiedAt,
  ].join('\0')

  return sha256Hex(material)
}

function equalDigest(left: string, right: string): boolean {
  if (left.length !== right.length) return false
  let difference = 0
  for (let index = 0; index < left.length; index += 1) {
    difference |= left.charCodeAt(index) ^ right.charCodeAt(index)
  }
  return difference === 0
}

export async function verifyCanonicalWalletIdentityProof(
  proof: CanonicalWalletIdentityProof,
  input: CanonicalWalletIdentityProofVerificationInput,
): Promise<CanonicalWalletIdentityProof> {
  const canonicalUserId = input.canonicalUserId.trim()
  const privyUserId = input.privyUserId.trim()
  const activeWalletAddress = input.activeWalletAddress.trim().toLowerCase()

  if (proof.canonicalUserId !== canonicalUserId) {
    throw new CanonicalWalletIdentityProofError('WALLET_IDENTITY_PROOF_CANONICAL_USER_MISMATCH', 409)
  }
  if (proof.walletAddress !== activeWalletAddress) {
    throw new CanonicalWalletIdentityProofError('WALLET_IDENTITY_PROOF_WALLET_MISMATCH', 409)
  }
  if (proof.linkMode !== input.canonicalLinkMode) {
    throw new CanonicalWalletIdentityProofError('WALLET_IDENTITY_PROOF_LINK_MODE_MISMATCH', 409)
  }
  if (proof.legacyPreserved !== input.canonicalLegacyPreserved) {
    throw new CanonicalWalletIdentityProofError('WALLET_IDENTITY_PROOF_LEGACY_MISMATCH', 409)
  }

  const expectedDigest = await buildCanonicalWalletPrincipalBindingDigest({
    canonicalUserId,
    privyUserId,
    walletAddress: activeWalletAddress,
    linkMode: proof.linkMode,
    verifiedAt: proof.verifiedAt,
  })

  if (!equalDigest(expectedDigest, proof.principalBindingDigestSha256)) {
    throw new CanonicalWalletIdentityProofError('WALLET_IDENTITY_PROOF_PRIVY_PRINCIPAL_MISMATCH', 409)
  }

  return proof
}
