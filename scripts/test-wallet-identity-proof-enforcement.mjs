import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const files = {
  gate: path.join(root, 'src/components/CanonicalWalletIdentityGate.tsx'),
  hook: path.join(root, 'src/hooks/useCanonicalWalletIdentityProof.ts'),
  proof: path.join(root, 'src/services/canonicalWalletIdentityProof.ts'),
  app: path.join(root, 'src/App.tsx'),
}

for (const [label, file] of Object.entries(files)) {
  if (!fs.existsSync(file)) {
    throw new Error(`canonical identity proof ${label} file missing: ${path.relative(root, file)}`)
  }
}

const gate = fs.readFileSync(files.gate, 'utf8')
const hook = fs.readFileSync(files.hook, 'utf8')
const proof = fs.readFileSync(files.proof, 'utf8')
const app = fs.readFileSync(files.app, 'utf8')

const requireFragments = (source, label, fragments) => {
  for (const fragment of fragments) {
    if (!source.includes(fragment)) {
      throw new Error(`${label} missing invariant fragment: ${fragment}`)
    }
  }
}

requireFragments(proof, 'identity proof verifier', [
  "CANONICAL_WALLET_IDENTITY_PROOF_VERSION = 'ctg-wallet-identity-proof-v1'",
  "CANONICAL_WALLET_IDENTITY_PROOF_PATH = '/api/wallet/identity/proof'",
  "method: 'GET'",
  "Authorization: `Bearer ${token}`",
  "credentials: 'omit'",
  "cache: 'no-store'",
  "'provider_user_id' in proof",
  "'providerUserId' in proof",
  "'privyUserId' in proof",
  "throw new CanonicalWalletIdentityProofError('WALLET_IDENTITY_PROOF_PRINCIPAL_DISCLOSURE'",
  "].join('\\0')",
  'const subtle = globalThis.crypto?.subtle',
  "throw new CanonicalWalletIdentityProofError('WALLET_IDENTITY_PROOF_CRYPTO_UNAVAILABLE'",
  'new TextEncoder().encode(material)',
  "subtle.digest('SHA-256', bytes)",
  "byte.toString(16).padStart(2, '0')",
  "'WALLET_IDENTITY_PROOF_CANONICAL_USER_MISMATCH'",
  "'WALLET_IDENTITY_PROOF_WALLET_MISMATCH'",
  "'WALLET_IDENTITY_PROOF_LINK_MODE_MISMATCH'",
  "'WALLET_IDENTITY_PROOF_LEGACY_MISMATCH'",
  "'WALLET_IDENTITY_PROOF_PRIVY_PRINCIPAL_MISMATCH'",
])

for (const forbidden of ['localStorage', 'sessionStorage', '.setItem(', '.postMessage(']) {
  if (proof.includes(forbidden)) {
    throw new Error(`identity proof verifier must not persist or export proof state: ${forbidden}`)
  }
}

if (proof.includes("from 'ethers'")) {
  throw new Error('identity proof hashing must remain browser-native and independent from EVM BytesLike coercion')
}

requireFragments(hook, 'identity proof query', [
  'fetchCanonicalWalletIdentityProof(accessToken, signal)',
  'verifyCanonicalWalletIdentityProof(proof, {',
  'canonicalUserId: canonical.user.id',
  'privyUserId: options.activePrivyUserId',
  'activeWalletAddress: normalizedWalletAddress',
  "staleTime: 10_000",
  "refetchOnWindowFocus: 'always'",
  "refetchOnReconnect: 'always'",
])

requireFragments(gate, 'canonical identity gate', [
  "user: privyUser",
  'const identityProof = useCanonicalWalletIdentityProof({',
  'activePrivyUserId: privyUser?.id ?? null',
  'activeWalletAddress: embeddedWallet?.address ?? null',
  'canonicalLegacyPreserved: canonicalWalletForProof?.legacyPreserved ?? null',
  'if (identityProof.isPending)',
  'if (identityProof.error || !identityProof.data)',
])

const verifiedBlock = gate.indexOf("if (overview.data.identity?.status === 'verified')")
const proofPending = gate.indexOf('if (identityProof.isPending)', verifiedBlock)
const proofFailure = gate.indexOf('if (identityProof.error || !identityProof.data)', verifiedBlock)
const verifiedReturn = gate.indexOf('return children', proofFailure)
if (!(verifiedBlock >= 0 && proofPending > verifiedBlock && proofFailure > proofPending && verifiedReturn > proofFailure)) {
  throw new Error('verified wallet access must pass identity proof pending/failure gates before rendering children')
}

requireFragments(app, 'application boundary', [
  '<CanonicalWalletIdentityGate>',
  '<WalletApp/>',
  '</CanonicalWalletIdentityGate>',
])

const gateOpen = app.indexOf('<CanonicalWalletIdentityGate>')
const walletApp = app.indexOf('<WalletApp/>', gateOpen)
const gateClose = app.indexOf('</CanonicalWalletIdentityGate>', walletApp)
if (!(gateOpen >= 0 && walletApp > gateOpen && gateClose > walletApp)) {
  throw new Error('WalletApp must remain inside the canonical identity proof gate')
}

console.log('Canonical wallet identity proof client enforcement invariants: PASS')
