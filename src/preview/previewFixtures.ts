/**
 * SYNTHETIC DESIGN-PREVIEW DATA. Not a financial source and never shipped.
 *
 * Only the E2E/design preview shell (VITE_E2E_PREVIEW_SHELL, test builds) imports
 * this module. Values are invented so authenticated screens can be rendered and
 * audited without a CTG One identity. They are held only in React Query memory,
 * never in Zustand or localStorage, and never reach a production bundle.
 */
import { CANONICAL_WALLET_OVERVIEW_VERSION, type CanonicalWalletOverview } from '@/services/canonicalWalletOverview'
import { CTG_ONE_POLYGON_CHAIN_ID } from '@/config/ctgOne'

export const PREVIEW_USER_ID = '00000000-0000-4000-8000-000000000000'
export const PREVIEW_ADDRESS = `0xfe51${'0'.repeat(32)}f871`

const position = (symbol: string, decimals: number, formattedBalance: string, assetAddress: string | null) => ({
  authority: 'blockchain' as const,
  network: 'polygon' as const,
  chainId: CTG_ONE_POLYGON_CHAIN_ID,
  accountAddress: PREVIEW_ADDRESS,
  assetKind: assetAddress ? ('erc20' as const) : ('native' as const),
  assetAddress,
  symbol,
  decimals,
  rawBalance: '0',
  formattedBalance,
})

export const PREVIEW_OVERVIEW: CanonicalWalletOverview = {
  version: CANONICAL_WALLET_OVERVIEW_VERSION,
  asOf: '2026-12-22T12:00:00.000Z',
  user: { id: PREVIEW_USER_ID, kycStatus: 'verified' },
  balance: {
    accountId: 'preview-account',
    currency: 'COP',
    availableBalanceCents: 0,
    authority: 'ctg_ledger_v2',
    journalPostingEnabled: false,
    updatedAt: '2026-12-22T12:00:00.000Z',
  },
  identity: {
    provider: 'privy',
    status: 'verified',
    linkMode: 'new',
    linkedAt: '2026-12-01T12:00:00.000Z',
    verifiedAt: '2026-12-01T12:00:00.000Z',
  },
  externalAccounts: [{
    id: 'preview-external-account',
    provider: 'privy',
    chainFamily: 'evm',
    accountKind: 'embedded',
    address: PREVIEW_ADDRESS,
    status: 'verified',
    isPrimary: true,
    legacyPreserved: false,
    verifiedAt: '2026-12-01T12:00:00.000Z',
  }],
  blockchain: {
    network: 'polygon',
    chainId: CTG_ONE_POLYGON_CHAIN_ID,
    accountAddress: PREVIEW_ADDRESS,
    status: 'available',
    reason: null,
    asOf: '2026-12-22T12:00:00.000Z',
    positions: [
      position('CTG', 18, '100', '0x1111111111111111111111111111111111111111'),
      position('POL', 18, '0,20', null),
      position('USDC', 6, '0,00', '0x2222222222222222222222222222222222222222'),
      position('USDT', 6, '0,00', '0x3333333333333333333333333333333333333333'),
      position('WETH', 18, '0,00', '0x4444444444444444444444444444444444444444'),
      position('WBTC', 8, '0,00', '0x5555555555555555555555555555555555555555'),
    ],
  },
  activity: [],
  capabilities: {
    copBalanceRead: true,
    walletIdentityRead: true,
    activityRead: true,
    journalPosting: false,
    moneyMovement: false,
    blockchainBalances: true,
    investmentPositions: false,
    copTopUp: false,
  },
}
