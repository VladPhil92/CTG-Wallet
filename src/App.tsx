import React, { useEffect } from 'react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import { useWalletStore } from '@/store/walletStore'
import { useWalletDataSync } from '@/hooks'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import { hasPin, setPin, verifyPin, hasBiometricCredential, authenticateWithBiometric } from '@/services/securityService'
import { useAuth } from '@/services/authService'
import { PrivyProvider } from '@/providers/PrivyProvider'
import { CanonicalAuthProvider } from '@/providers/CanonicalAuthProvider'
import { CanonicalPrivyAuthSync } from '@/providers/CanonicalPrivyAuthSync'
import { CSS_VARS, T } from '@/components/ui/tokens'
import { PinScreen } from '@/components/ui/PinScreen'
import { NavBar, type TabId } from '@/components/ui/AssetIcon'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { InstallBanner } from '@/components/ui/InstallBanner'
import { CanonicalWalletIdentityGate } from '@/components/CanonicalWalletIdentityGate'
import { WelcomeView } from './screens/WelcomeScreen'

const HomeScreen      = React.lazy(() => import('./screens/HomeScreen'))
const PortfolioScreen = React.lazy(() => import('./screens/PortfolioScreen'))
const SwapScreen      = React.lazy(() => import('./screens/SwapScreen'))
const OffRampScreen   = React.lazy(() => import('./screens/OffRampScreen'))
const ProfileScreen   = React.lazy(() => import('./screens/ProfileScreen'))
const SendScreen          = React.lazy(() => import('./screens/SendScreen'))
const ReceiveScreen       = React.lazy(() => import('./screens/ReceiveScreen'))
const WelcomeScreen       = React.lazy(() => import('./screens/WelcomeScreen'))
const NotificationsScreen = React.lazy(() => import('./screens/NotificationsScreen'))
const HistoryScreen       = React.lazy(() => import('./screens/HistoryScreen'))
const EcosystemScreen     = React.lazy(() => import('./screens/EcosystemScreen'))
const OnboardingScreen    = React.lazy(() => import('./screens/OnboardingScreen'))
const BuyScreen           = React.lazy(() => import('./screens/BuyScreen'))
const SecurityScreen      = React.lazy(() => import('./screens/SecurityScreen'))
const PriceAlertsScreen   = React.lazy(() => import('./screens/PriceAlertsScreen'))
const FiatAccountsScreen  = React.lazy(() => import('./screens/FiatAccountsScreen'))

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      refetchOnWindowFocus: false,
      throwOnError: false,
    },
  },
})

const PhoneShell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div style={{ display:'flex', justifyContent:'center', alignItems:'center', minHeight:'100vh', background:'#000' }}>
    <div style={{
      width:390, height:844, background:T.bg, borderRadius:44,
      border:'2.5px solid #1a1a1a', overflow:'hidden', position:'relative',
      display:'flex', flexDirection:'column',
      boxShadow:'0 0 0 1px #0a0a0a, 0 40px 100px rgba(0,0,0,0.9)',
      animation:'pulse-glow 8s ease-in-out infinite',
    }}>
      <div style={{ position:'absolute', top:8, left:'50%', transform:'translateX(-50%)', width:126, height:36, background:'#000', borderRadius:20, zIndex:50 }}/>
      <div style={{ paddingTop:48, flex:1, display:'flex', flexDirection:'column', overflow:'hidden' }}>
        {children}
      </div>
    </div>
  </div>
)

type ScreenId = TabId | 'send' | 'receive' | 'onboarding' | 'notifications' | 'history' | 'ecosystem' | 'buy' | 'security' | 'alerts' | 'fiataccounts'

const PinEnrollmentGate: React.FC<{ onComplete: () => void }> = ({ onComplete }) => {
  const [candidate, setCandidate] = React.useState<string | null>(null)

  if (candidate === null) {
    return (
      <PinScreen
        key="pin-enroll-create"
        title="Crea tu PIN de acceso"
        subtitle="Este PIN protege el desbloqueo local de este dispositivo"
        overlay={false}
        onConfirm={async (pin) => {
          setCandidate(pin)
          return true
        }}
      />
    )
  }

  return (
    <PinScreen
      key="pin-enroll-confirm"
      title="Confirma tu PIN"
      subtitle="Ingresa nuevamente el mismo PIN de 4 dígitos"
      overlay={false}
      onConfirm={async (pin) => {
        if (pin !== candidate) {
          setCandidate(null)
          return false
        }
        await setPin(pin)
        onComplete()
        return true
      }}
    />
  )
}

const WalletApp: React.FC = () => {
  const isLocked      = useWalletStore(s => s.isLocked)
  const setUser       = useWalletStore(s => s.setUser)
  const unlock        = useWalletStore(s => s.unlock)
  const unreadCount   = useWalletStore(s => s.unreadCount)

  const { isAuthenticated, isLoading: authLoading, user: canonicalUser } = useAuth()

  const [screen, setScreen] = React.useState<ScreenId>('home')
  const [onboarded, setOnboarded] = React.useState(() => !!localStorage.getItem('ctg_onboarded'))
  const [pinConfigured, setPinConfigured] = React.useState(() => hasPin())

  useEffect(() => {
    if (isAuthenticated && canonicalUser) setUser(canonicalUser)
  }, [canonicalUser, isAuthenticated, setUser])

  // Legacy market/network polling remains separate from the canonical financial
  // read model. The canonical query is memory-only and becomes the authority for
  // COP balance, KYC, wallet identity, activity and capability flags.
  useWalletDataSync()
  useCanonicalWalletOverview()

  const navTabs: TabId[] = ['home','portfolio','swap','offramp','profile']
  const activeTab = navTabs.includes(screen as TabId) ? screen as TabId : 'home'
  const navigate = (s: ScreenId) => setScreen(s)

  if (authLoading) {
    return (
      <div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center', flexDirection:'column', gap:16 }}>
        <span className="spin" style={{ width:32, height:32, border:`2px solid ${T.gold}30`, borderTopColor:T.gold, borderRadius:'50%', display:'inline-block' }}/>
        <p style={{ fontSize:13, color:T.w40 }}>Cargando identidad CTG One...</p>
      </div>
    )
  }

  if (!isAuthenticated) {
    return (
      <React.Suspense fallback={<div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center' }}><span className="spin" style={{ width:28, height:28, border:`2px solid ${T.gold}30`, borderTopColor:T.gold, borderRadius:'50%', display:'inline-block' }}/></div>}>
        <WelcomeScreen onComplete={() => {}} />
      </React.Suspense>
    )
  }

  if (!onboarded) {
    return (
      <React.Suspense fallback={<div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center' }}><span className="spin" style={{ width:28, height:28, border:`2px solid ${T.gold}30`, borderTopColor:T.gold, borderRadius:'50%', display:'inline-block' }}/></div>}>
        <OnboardingScreen onDone={() => setOnboarded(true)} />
      </React.Suspense>
    )
  }

  // A missing device PIN is an enrollment state, never an authorization to unlock.
  // Canonical account authentication remains CTG One/Supabase; this gate only
  // establishes the local device lock credential after canonical authentication.
  if (!pinConfigured) {
    return (
      <PinEnrollmentGate
        onComplete={() => {
          setPinConfigured(true)
          unlock()
        }}
      />
    )
  }

  if (isLocked) {
    const userId = canonicalUser?.id ?? null
    const canBiometric = userId !== null && hasBiometricCredential(userId)
    return (
      <div style={{ flex:1, display:'flex', flexDirection:'column' }}>
        {canBiometric && userId && (
          <div style={{ padding:'24px 28px 0', display:'flex', flexDirection:'column', alignItems:'center', gap:8 }}>
            <button
              onClick={async () => {
                const ok = await authenticateWithBiometric(userId)
                if (ok) unlock()
              }}
              style={{ width:64, height:64, borderRadius:'50%', background:T.goldD, border:`1px solid ${T.brdA}`, display:'flex', alignItems:'center', justifyContent:'center', cursor:'pointer', fontSize:28 }}
              title="Desbloquear con biometría"
            >👁‍🗨️</button>
            <span style={{ fontSize:10, color:T.w40 }}>Toca para usar huella / Face ID</span>
            <div style={{ height:1, background:T.brd, width:'100%', margin:'8px 0' }}/>
          </div>
        )}
        <PinScreen
          title="Bienvenido de vuelta"
          subtitle="Ingresa tu PIN para continuar"
          overlay={false}
          onConfirm={async (pin) => {
            const valid = await verifyPin(pin)
            if (valid) unlock()
            return valid
          }}
        />
      </div>
    )
  }

  const screenProps = { onNavigate: navigate as (s: string) => void }

  return (
    <>
      <InstallBanner />
      <div style={{ flex:1, overflowY:'auto', overflowX:'hidden' }}>
        <ErrorBoundary context={screen}>
          <React.Suspense fallback={<div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center' }}><span className="spin" style={{ width:28, height:28, border:`2px solid ${T.gold}30`, borderTopColor:T.gold, borderRadius:'50%', display:'inline-block' }}/></div>}>
            {screen === 'home'       && <HomeScreen      {...screenProps}/>}
            {screen === 'portfolio'  && <PortfolioScreen {...screenProps}/>}
            {screen === 'swap'       && <SwapScreen      {...screenProps}/>}
            {screen === 'offramp'    && <OffRampScreen   {...screenProps}/>}
            {screen === 'profile'    && <ProfileScreen   {...screenProps}/>}
            {screen === 'send'          && <SendScreen          onBack={() => navigate('home')}/>}
            {screen === 'receive'        && <ReceiveScreen       onBack={() => navigate('home')}/>}
            {screen === 'notifications'  && <NotificationsScreen onBack={() => navigate('home')}/>}
            {screen === 'history'        && <HistoryScreen       onBack={() => navigate('home')}/>}
            {screen === 'ecosystem'      && <EcosystemScreen     onBack={() => navigate('profile')}/>}
            {screen === 'buy'            && <BuyScreen           onBack={() => navigate('home')}/>}
            {screen === 'security'       && <SecurityScreen      onBack={() => navigate('profile')}/>}
            {screen === 'alerts'         && <PriceAlertsScreen   onBack={() => navigate('profile')}/>}
            {screen === 'fiataccounts'   && <FiatAccountsScreen  onBack={() => navigate('profile')} onNavigate={navigate as (s: string) => void}/>}
          </React.Suspense>
        </ErrorBoundary>
      </div>

      {navTabs.includes(screen as TabId) && (
        <NavBar active={activeTab} onNavigate={(id) => navigate(id)} unreadCount={unreadCount} />
      )}
    </>
  )
}

export default function App() {
  if (import.meta.env.VITE_E2E_PUBLIC_SHELL === 'true') {
    return (
      <QueryClientProvider client={queryClient}>
        <style>{CSS_VARS}</style>
        <PhoneShell><WelcomeView onGetStarted={() => {}} /></PhoneShell>
      </QueryClientProvider>
    )
  }

  return (
    <CanonicalAuthProvider>
      <PrivyProvider>
        <CanonicalPrivyAuthSync />
        <QueryClientProvider client={queryClient}>
          <style>{CSS_VARS}</style>
          <Toaster
            position="top-center"
            toastOptions={{
              style: { background:T.bg3, color:T.w, border:`1px solid ${T.brd}`, borderRadius:'12px', fontSize:'13px' },
              success: { iconTheme: { primary:T.green, secondary:T.bg } },
              error:   { iconTheme: { primary:T.red, secondary:T.bg } },
            }}
          />
          <PhoneShell>
            <CanonicalWalletIdentityGate>
              <WalletApp/>
            </CanonicalWalletIdentityGate>
          </PhoneShell>
        </QueryClientProvider>
      </PrivyProvider>
    </CanonicalAuthProvider>
  )
}
