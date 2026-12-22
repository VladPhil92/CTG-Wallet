/**
 * Design-preview shell: renders the REAL authenticated screens with synthetic
 * data so layout, contrast and accessibility can be verified without a CTG One
 * identity. Compiled only into test/design builds (VITE_E2E_PREVIEW_SHELL).
 */
import React from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { NavBar, type TabId } from '@/components/ui/AssetIcon'
import { CANONICAL_WALLET_QUERY_KEY } from '@/hooks/useCanonicalWalletOverview'
import { useWalletStore } from '@/store/walletStore'
import HomeScreen from '@/screens/HomeScreen'
import PortfolioScreen from '@/screens/PortfolioScreen'
import SwapScreen from '@/screens/SwapScreen'
import OffRampScreen from '@/screens/OffRampScreen'
import ProfileScreen from '@/screens/ProfileScreen'
import { PREVIEW_OVERVIEW, PREVIEW_USER_ID } from './previewFixtures'
import { isPreviewScreen, type PreviewScreen } from './previewScreens'

function createPreviewClient() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } })
  // useCanonicalWalletOverview keys by the signed-in user id; with no session it is null.
  client.setQueryData([...CANONICAL_WALLET_QUERY_KEY, null], PREVIEW_OVERVIEW)
  return client
}

export default function PreviewScreens({ initial }: { initial: PreviewScreen }) {
  const [client] = React.useState(createPreviewClient)
  const [screen, setScreen] = React.useState<PreviewScreen>(initial)

  React.useEffect(() => {
    useWalletStore.setState({
      user: {
        id: PREVIEW_USER_ID,
        address: '',
        username: '@valderramapino',
        displayName: 'Juan Pablo Valderrama Pino',
        kycStatus: 'none',
        ecosystemRole: 'CTG One Member',
        createdAt: 0,
      },
    })
  }, [])

  const navigate = (next: string) => { if (isPreviewScreen(next)) setScreen(next) }
  const props = { onNavigate: navigate }

  return (
    <QueryClientProvider client={client}>
      <div className="ctg-workspace" data-preview-screen={screen}>
        <div className="ctg-page-content">
          {screen === 'home' && <HomeScreen {...props} />}
          {screen === 'portfolio' && <PortfolioScreen {...props} />}
          {screen === 'swap' && <SwapScreen {...props} />}
          {screen === 'offramp' && <OffRampScreen {...props} />}
          {screen === 'profile' && <ProfileScreen {...props} onSignOut={async () => {}} />}
        </div>
        <NavBar active={screen as TabId} onNavigate={navigate} unreadCount={0} />
      </div>
    </QueryClientProvider>
  )
}
