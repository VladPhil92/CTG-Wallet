import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  CANONICAL_WALLET_IDENTITY_PROOF_VERSION,
  CanonicalWalletIdentityProofError,
  buildCanonicalWalletPrincipalBindingDigest,
  fetchCanonicalWalletIdentityProof,
  parseCanonicalWalletIdentityProof,
  verifyCanonicalWalletIdentityProof,
  type CanonicalWalletIdentityProof,
} from '../canonicalWalletIdentityProof'

const CANONICAL_TOKEN = 'supabase-access-token'
const CANONICAL_USER_ID = '11111111-1111-4111-8111-111111111111'
const PRIVY_USER_ID = 'did:privy:unit-test-principal'
const WALLET_ADDRESS = '0x1111111111111111111111111111111111111111'
const VERIFIED_AT = '2026-08-31T18:00:00.000Z'
const WALLET_VERIFIED_AT = '2026-08-31T18:00:01.000Z'
const EXPECTED_DIGEST = 'deda643d7554f0b98e30af75002d6a4a7cd855f4e0e78408301f043a3280460a'

function validProof(): CanonicalWalletIdentityProof {
  return {
    version: CANONICAL_WALLET_IDENTITY_PROOF_VERSION,
    status: 'verified',
    canonicalUserId: CANONICAL_USER_ID,
    walletAddress: WALLET_ADDRESS,
    linkMode: 'legacy_preserve',
    legacyPreserved: true,
    verifiedAt: VERIFIED_AT,
    walletVerifiedAt: WALLET_VERIFIED_AT,
    principalBindingDigestSha256: EXPECTED_DIGEST,
  }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('canonical wallet identity proof', () => {
  it('reproduces the server principal-binding digest byte-for-byte', () => {
    expect(buildCanonicalWalletPrincipalBindingDigest({
      canonicalUserId: CANONICAL_USER_ID,
      privyUserId: PRIVY_USER_ID,
      walletAddress: WALLET_ADDRESS,
      linkMode: 'legacy_preserve',
      verifiedAt: VERIFIED_AT,
    })).toBe(EXPECTED_DIGEST)
  })

  it('fetches the proof through the canonical bearer boundary without cookies', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(JSON.stringify({ proof: validProof() }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }))
    vi.stubGlobal('fetch', fetchMock)

    const proof = await fetchCanonicalWalletIdentityProof(CANONICAL_TOKEN)

    expect(proof).toEqual(validProof())
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://ctgone.com/api/wallet/identity/proof')
    expect(init.method).toBe('GET')
    expect(init.credentials).toBe('omit')
    expect(init.cache).toBe('no-store')
    expect(init.headers).toMatchObject({
      Accept: 'application/json',
      Authorization: `Bearer ${CANONICAL_TOKEN}`,
    })
  })

  it('accepts the proof only for the currently authenticated CTG, Privy and EVM identities', () => {
    expect(verifyCanonicalWalletIdentityProof(validProof(), {
      canonicalUserId: CANONICAL_USER_ID,
      privyUserId: PRIVY_USER_ID,
      activeWalletAddress: WALLET_ADDRESS.toUpperCase().replace('0X', '0x'),
      canonicalLinkMode: 'legacy_preserve',
      canonicalLegacyPreserved: true,
    })).toEqual(validProof())
  })

  it('fails closed when a different active Privy principal tries to use the canonical wallet', () => {
    expect(() => verifyCanonicalWalletIdentityProof(validProof(), {
      canonicalUserId: CANONICAL_USER_ID,
      privyUserId: 'did:privy:different-principal',
      activeWalletAddress: WALLET_ADDRESS,
      canonicalLinkMode: 'legacy_preserve',
      canonicalLegacyPreserved: true,
    })).toThrowError(CanonicalWalletIdentityProofError)

    try {
      verifyCanonicalWalletIdentityProof(validProof(), {
        canonicalUserId: CANONICAL_USER_ID,
        privyUserId: 'did:privy:different-principal',
        activeWalletAddress: WALLET_ADDRESS,
        canonicalLinkMode: 'legacy_preserve',
        canonicalLegacyPreserved: true,
      })
      throw new Error('Expected principal mismatch')
    } catch (error) {
      expect(error).toMatchObject({
        code: 'WALLET_IDENTITY_PROOF_PRIVY_PRINCIPAL_MISMATCH',
        status: 409,
      })
    }
  })

  it('rejects canonical-user, wallet, link-mode and legacy provenance disagreement', () => {
    expect(() => verifyCanonicalWalletIdentityProof(validProof(), {
      canonicalUserId: '22222222-2222-4222-8222-222222222222',
      privyUserId: PRIVY_USER_ID,
      activeWalletAddress: WALLET_ADDRESS,
      canonicalLinkMode: 'legacy_preserve',
      canonicalLegacyPreserved: true,
    })).toThrowError(/WALLET_IDENTITY_PROOF_CANONICAL_USER_MISMATCH/)

    expect(() => verifyCanonicalWalletIdentityProof(validProof(), {
      canonicalUserId: CANONICAL_USER_ID,
      privyUserId: PRIVY_USER_ID,
      activeWalletAddress: '0x2222222222222222222222222222222222222222',
      canonicalLinkMode: 'legacy_preserve',
      canonicalLegacyPreserved: true,
    })).toThrowError(/WALLET_IDENTITY_PROOF_WALLET_MISMATCH/)

    expect(() => verifyCanonicalWalletIdentityProof(validProof(), {
      canonicalUserId: CANONICAL_USER_ID,
      privyUserId: PRIVY_USER_ID,
      activeWalletAddress: WALLET_ADDRESS,
      canonicalLinkMode: 'new',
      canonicalLegacyPreserved: true,
    })).toThrowError(/WALLET_IDENTITY_PROOF_LINK_MODE_MISMATCH/)

    expect(() => verifyCanonicalWalletIdentityProof(validProof(), {
      canonicalUserId: CANONICAL_USER_ID,
      privyUserId: PRIVY_USER_ID,
      activeWalletAddress: WALLET_ADDRESS,
      canonicalLinkMode: 'legacy_preserve',
      canonicalLegacyPreserved: false,
    })).toThrowError(/WALLET_IDENTITY_PROOF_LEGACY_MISMATCH/)
  })

  it('rejects proof payloads that expose the raw provider principal', () => {
    expect(() => parseCanonicalWalletIdentityProof({
      proof: {
        ...validProof(),
        provider_user_id: PRIVY_USER_ID,
      },
    })).toThrowError(/WALLET_IDENTITY_PROOF_PRINCIPAL_DISCLOSURE/)
  })
})
