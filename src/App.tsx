import React, { useEffect } from 'react'
import './styles/wallet-visual.css'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { Toaster } from 'react-hot-toast'
import { useWalletStore } from '@/store/walletStore'
import { useWalletDataSync } from '@/hooks'
import { useCanonicalWalletOverview } from '@/hooks/useCanonicalWalletOverview'
import {
  usePersistentWalletNavigation,
  type WalletNavigationScreen as ScreenId,
} from '@/hooks/usePersistentWalletNavigation'
import {
  authenticateWithBiometric,
  clearBiometricCredential,
  clearPin,
  hasBiometricCredential,
  hasPin,
  setPin,
  verifyPin,
} from '@/services/securityService'
import { useAuth } from '@/services/authService'
import { PrivyProvider } from '@/providers/PrivyProvider'
import { CanonicalAuthProvider, useCanonicalAuth } from '@/providers/CanonicalAuthProvider'
import { useWalletSignOut } from '@/hooks/useWalletSignOut'
import { AccountSecurityBoundary } from '@/providers/AccountSecurityBoundary'
import { CanonicalPrivyAuthSync } from '@/providers/CanonicalPrivyAuthSync'
import { CSS_VARS, T } from '@/components/ui/tokens'
import { PinScreen } from '@/components/ui/PinScreen'
import { isPreviewScreen } from './preview/previewScreens'
import { NavBar, type TabId } from '@/components/ui/AssetIcon'
import { ErrorBoundary } from '@/components/ErrorBoundary'
import { InstallBanner } from '@/components/ui/InstallBanner'
import { CanonicalWalletIdentityGate } from '@/components/CanonicalWalletIdentityGate'

const HomeScreen = React.lazy(() => import('./screens/HomeScreen'))
const PortfolioScreen = React.lazy(() => import('./screens/PortfolioScreen'))
const SwapScreen = React.lazy(() => import('./screens/SwapScreen'))
const OffRampScreen = React.lazy(() => import('./screens/OffRampScreen'))
const ProfileScreen = React.lazy(() => import('./screens/ProfileScreen'))
const SendScreen = React.lazy(() => import('./screens/SendScreen'))
const ReceiveScreen = React.lazy(() => import('./screens/ReceiveScreen'))
const WelcomeScreen = React.lazy(() => import('./screens/WelcomeScreen'))
const PublicWelcomeView = React.lazy(() =>
  import('./screens/WelcomeScreen').then(module => ({ default: module.WelcomeView })),
)
const NotificationsScreen = React.lazy(() => import('./screens/NotificationsScreen'))
const HistoryScreen = React.lazy(() => import('./screens/HistoryScreen'))
const EcosystemScreen = React.lazy(() => import('./screens/EcosystemScreen'))
const OnboardingScreen = React.lazy(() => import('./screens/OnboardingScreen'))
const BuyScreen = React.lazy(() => import('./screens/BuyScreen'))
const SecurityScreen = React.lazy(() => import('./screens/SecurityScreen'))
const PriceAlertsScreen = React.lazy(() => import('./screens/PriceAlertsScreen'))
const FiatAccountsScreen = React.lazy(() => import('./screens/FiatAccountsScreen'))

const PreviewScreensLazy = import.meta.env.VITE_E2E_PREVIEW_SHELL === 'true'
  ? React.lazy(() => import('./preview/PreviewScreens'))
  : () => null

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 2,
      refetchOnWindowFocus: false,
      throwOnError: false,
    },
  },
})

const WALLET_SHELL_CSS = `
  .ctg-wallet-stage {
    display: flex;
    justify-content: center;
    min-height: 100vh;
    min-height: 100dvh;
    background: #010f1b;
  }
  .ctg-wallet-shell {
    width: 100%;
    height: 100vh;
    height: 100dvh;
    background: linear-gradient(180deg, #02182b 0%, #06263b 100%);
    overflow: hidden;
    position: relative;
    display: flex;
    flex-direction: column;
  }
  .ctg-wallet-island { display: none; }
  .ctg-wallet-content {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
    overflow: hidden;
  }
  @media (max-width: 639px), (max-height: 520px) and (hover: none) and (pointer: coarse) {
    .ctg-wallet-shell { width: 100vw; height: 100vh; height: 100dvh; border: 0; border-radius: 0; }
    .ctg-wallet-island { display: none; }
    .ctg-wallet-content { padding-top: env(safe-area-inset-top); padding-bottom: env(safe-area-inset-bottom); }
  }
  @media (min-width: 640px) and (hover: hover) and (pointer: fine) {
    .ctg-wallet-stage { padding: 20px; }
    .ctg-wallet-shell {
      width: 100%;
      max-width: 1160px;
      height: calc(100dvh - 40px);
      border: 1px solid #12384f;
      border-radius: 20px;
      box-shadow: 0 18px 60px rgba(0,0,0,.25);
    }
  }
`

const PhoneShell: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="ctg-wallet-stage">
    <div className="ctg-wallet-shell">
      <div className="ctg-wallet-content">{children}</div>
    </div>
  </div>
)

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

interface PinRecoveryGateProps {
  onVerified: () => void
  onCancel: () => void
}

const PinRecoveryGate: React.FC<PinRecoveryGateProps> = ({ onVerified, onCancel }) => {
  const { reauthenticateWithPassword } = useCanonicalAuth()
  const [password, setPassword] = React.useState('')
  const [error, setError] = React.useState<string | null>(null)
  const [submitting, setSubmitting] = React.useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!password || submitting) return
    setError(null)
    setSubmitting(true)
    try {
      await reauthenticateWithPassword(password)
      onVerified()
    } catch {
      setError('La contraseña de CTG One no es válida. El PIN no fue restablecido.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <form
      onSubmit={submit}
      style={{ flex:1, display:'flex', flexDirection:'column', justifyContent:'center', padding:28 }}
    >
      <div style={{ width:56, height:56, borderRadius:'50%', background:T.goldD, border:`1px solid ${T.brdA}`, display:'flex', alignItems:'center', justifyContent:'center', margin:'0 auto 18px', fontSize:24 }}>
        🔐
      </div>
      <h1 style={{ color:T.w, fontSize:18, margin:'0 0 8px', textAlign:'center' }}>Restablecer PIN</h1>
      <p style={{ color:T.w40, fontSize:12, lineHeight:1.6, textAlign:'center', margin:'0 0 24px' }}>
        Por seguridad no podemos mostrar ni recuperar el PIN anterior. Confirma tu contraseña de CTG One para eliminar el PIN local y crear uno nuevo.
      </p>
      <label htmlFor="ctg-pin-recovery-password" style={{ color:T.w60, fontSize:12, marginBottom:8 }}>
        Contraseña de CTG One
      </label>
      <input
        id="ctg-pin-recovery-password"
        type="password"
        autoComplete="current-password"
        value={password}
        onChange={(event) => setPassword(event.target.value)}
        disabled={submitting}
        required
        style={{ width:'100%', padding:'14px 16px', borderRadius:12, border:`1px solid ${error ? T.red : T.brd}`, background:T.bg3, color:T.w, outline:'none', fontSize:14, boxSizing:'border-box' }}
      />
      {error && <p role="alert" style={{ color:T.red, fontSize:11, lineHeight:1.5, margin:'10px 0 0' }}>{error}</p>}
      <button
        type="submit"
        disabled={!password || submitting}
        style={{ marginTop:18, minHeight:48, borderRadius:12, border:0, background:T.gold, color:'#050505', fontSize:13, fontWeight:700, cursor:!password || submitting ? 'default' : 'pointer', opacity:!password || submitting ? 0.55 : 1 }}
      >
        {submitting ? 'Verificando identidad...' : 'Verificar y crear nuevo PIN'}
      </button>
      <button
        type="button"
        onClick={onCancel}
        disabled={submitting}
        style={{ marginTop:12, minHeight:42, borderRadius:12, border:`1px solid ${T.brd}`, background:'transparent', color:T.w60, fontSize:12, cursor:submitting ? 'default' : 'pointer' }}
      >
        Volver
      </button>
      <p style={{ color:T.w25, fontSize:10, lineHeight:1.5, textAlign:'center', margin:'18px 0 0' }}>
        Si también olvidaste la contraseña de tu cuenta CTG One, primero debes recuperar esa cuenta mediante el flujo canónico de autenticación.
      </p>
    </form>
  )
}

const WalletApp: React.FC = () => {
  const isLocked = useWalletStore(state => state.isLocked)
  const setUser = useWalletStore(state => state.setUser)
  const unlock = useWalletStore(state => state.unlock)
  const unreadCount = useWalletStore(state => state.unreadCount)

  const { isAuthenticated, isLoading: authLoading, user: canonicalUser } = useAuth()
  const { screen, navigate } = usePersistentWalletNavigation({
    authenticated: isAuthenticated,
    authLoading,
    canonicalUserId: canonicalUser?.id ?? null,
  })

  const [onboarded, setOnboarded] = React.useState(() => !!localStorage.getItem('ctg_onboarded'))
  const [pinConfigured, setPinConfigured] = React.useState(() => hasPin())
  const [recoveringPin, setRecoveringPin] = React.useState(false)

  useEffect(() => {
    if (isAuthenticated && canonicalUser) setUser(canonicalUser)
  }, [canonicalUser, isAuthenticated, setUser])

  useWalletDataSync()
  useCanonicalWalletOverview()
  const signOutOfWallet = useWalletSignOut()

  // Signing out wipes the device PIN. This component stays mounted across the
  // sign-out, so reset its PIN state too or the next sign-in would skip PIN setup.
  const handleSignOut = async () => {
    await signOutOfWallet()
    setPinConfigured(false)
    setRecoveringPin(false)
  }

  const navTabs: TabId[] = ['home','portfolio','swap','offramp','profile']
  const activeTab = navTabs.includes(screen as TabId) ? screen as TabId : 'home'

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

  if (recoveringPin) {
    return (
      <PinRecoveryGate
        onCancel={() => setRecoveringPin(false)}
        onVerified={() => {
          clearPin()
          if (canonicalUser?.id) clearBiometricCredential(canonicalUser.id)
          setPinConfigured(false)
          setRecoveringPin(false)
        }}
      />
    )
  }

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
          onForgotPin={() => setRecoveringPin(true)}
          onConfirm={async (pin) => {
            const valid = await verifyPin(pin)
            if (valid) unlock()
            return valid
          }}
        />
      </div>
    )
  }

  const screenProps = { onNavigate: (nextScreen: string) => navigate(nextScreen as ScreenId) }

  return (
    <div className="ctg-workspace">
      <InstallBanner />
      <div className="ctg-page-content">
        <ErrorBoundary context={screen} resetKey={screen}>
          <React.Suspense fallback={<div style={{ flex:1, display:'flex', alignItems:'center', justifyContent:'center' }}><span className="spin" style={{ width:28, height:28, border:`2px solid ${T.gold}30`, borderTopColor:T.gold, borderRadius:'50%', display:'inline-block' }}/></div>}>
            {screen === 'home' && <HomeScreen {...screenProps}/>}
            {screen === 'portfolio' && <PortfolioScreen {...screenProps}/>}
            {screen === 'swap' && <SwapScreen {...screenProps}/>}
            {screen === 'offramp' && <OffRampScreen {...screenProps}/>}
            {screen === 'profile' && <ProfileScreen {...screenProps} onSignOut={handleSignOut}/>}
            {screen === 'send' && <SendScreen onBack={() => navigate('home')}/>}
            {screen === 'receive' && <ReceiveScreen onBack={() => navigate('home')}/>}
            {screen === 'notifications' && <NotificationsScreen onBack={() => navigate('home')}/>}
            {screen === 'history' && <HistoryScreen onBack={() => navigate('home')}/>}
            {screen === 'ecosystem' && <EcosystemScreen onBack={() => navigate('profile')}/>}
            {screen === 'buy' && <BuyScreen onBack={() => navigate('home')}/>}
            {screen === 'security' && <SecurityScreen onBack={() => navigate('profile')}/>}
            {screen === 'alerts' && <PriceAlertsScreen onBack={() => navigate('profile')}/>}
            {screen === 'fiataccounts' && <FiatAccountsScreen onBack={() => navigate('profile')} onNavigate={(nextScreen: string) => navigate(nextScreen as ScreenId)}/>}
          </React.Suspense>
        </ErrorBoundary>
      </div>

      {navTabs.includes(screen as TabId) && (
        <NavBar active={activeTab} onNavigate={(id) => navigate(id)} unreadCount={unreadCount} />
      )}
    </div>
  )
}

export default function App() {
  const globalStyles = `${CSS_VARS}\n${WALLET_SHELL_CSS}`

  // Design/test builds only. The whole branch (and the preview module with its
  // synthetic fixtures) is removed from production bundles at build time.
  if (import.meta.env.VITE_E2E_PREVIEW_SHELL === 'true') {
    const requested = new URLSearchParams(window.location.search).get('preview')
    if (requested !== null) {
      return (
        <CanonicalAuthProvider>
          <style>{globalStyles}</style>
          <PhoneShell>
            <React.Suspense fallback={null}>
              <PreviewScreensLazy initial={isPreviewScreen(requested) ? requested : 'home'} />
            </React.Suspense>
          </PhoneShell>
        </CanonicalAuthProvider>
      )
    }
  }

  if (import.meta.env.VITE_E2E_PUBLIC_SHELL === 'true') {
    return (
      <QueryClientProvider client={queryClient}>
        <style>{globalStyles}</style>
        <PhoneShell>
          <React.Suspense fallback={null}>
            <PublicWelcomeView onGetStarted={() => {}} />
          </React.Suspense>
        </PhoneShell>
      </QueryClientProvider>
    )
  }

  return (
    <CanonicalAuthProvider>
      <PrivyProvider>
        <QueryClientProvider client={queryClient}>
          <style>{globalStyles}</style>
          <Toaster
            position="top-center"
            toastOptions={{
              style: { background:T.bg3, color:T.w, border:`1px solid ${T.brd}`, borderRadius:'12px', fontSize:'13px' },
              success: { iconTheme: { primary:T.green, secondary:T.bg } },
              error: { iconTheme: { primary:T.red, secondary:T.bg } },
            }}
          />
          <PhoneShell>
            <AccountSecurityBoundary>
              <CanonicalPrivyAuthSync />
              <CanonicalWalletIdentityGate>
                <WalletApp/>
              </CanonicalWalletIdentityGate>
            </AccountSecurityBoundary>
          </PhoneShell>
        </QueryClientProvider>
      </PrivyProvider>
    </CanonicalAuthProvider>
  )
}
