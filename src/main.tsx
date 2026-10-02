import React from 'react'
import ReactDOM from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import * as Sentry from '@sentry/react'
import './i18n' // i18next init — must run before App renders
import App from './App'
import { installWalletFetchObservability } from './services/walletObservability'
import { isLegacyIdentityRefreshHoldActive } from './services/legacyIdentityContinuity'
import { installMobileLifecycleSecurity } from './services/mobileLifecycle'
import { startAutoLock } from './services/securityService'
import { useWalletStore } from './store/walletStore'

const configuredEnvironment = import.meta.env.VITE_SENTRY_ENVIRONMENT?.trim()
const sentryEnvironment = configuredEnvironment || import.meta.env.MODE
const appVersion = import.meta.env.VITE_APP_VERSION?.trim() || '1.2.0'
const buildCommit = import.meta.env.VITE_CTG_WALLET_BUILD_COMMIT?.trim() || ''
const reviewedBuildCommit = /^[0-9a-f]{40}$/i.test(buildCommit) ? buildCommit.toLowerCase() : ''
const sentryRelease = reviewedBuildCommit
  ? `ctg-wallet@${appVersion}+${reviewedBuildCommit}`
  : `ctg-wallet@${appVersion}`
const capacitorPlatform = Capacitor.getPlatform()
const deliverySurface = capacitorPlatform === 'web'
  && typeof window !== 'undefined'
  && window.matchMedia('(display-mode: standalone)').matches
  ? 'pwa'
  : capacitorPlatform

Sentry.init({
  dsn: import.meta.env.VITE_SENTRY_DSN,
  environment: sentryEnvironment,
  release: sentryRelease,
  enabled: import.meta.env.PROD,
  sendDefaultPii: false,
  tracesSampleRate: 0.2,
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 0,
  beforeBreadcrumb(breadcrumb) {
    if (breadcrumb.category === 'fetch' || breadcrumb.category === 'xhr' || breadcrumb.category === 'console') return null
    return breadcrumb
  },
  beforeSend(event) {
    delete event.user
    delete event.request
    delete event.extra
    return event
  },
})

Sentry.setTag('ctg.wallet.surface', deliverySurface)
Sentry.setTag('ctg.wallet.canary_build', import.meta.env.VITE_CANONICAL_WALLET_CANARY_BUILD === 'true' ? 'true' : 'false')
Sentry.setTag('ctg.wallet.broadcast_enabled', import.meta.env.VITE_CANONICAL_WALLET_BROADCAST_ENABLED === 'true' ? 'true' : 'false')
installWalletFetchObservability()

// Activate the existing inactivity boundary once for the lifetime of the app.
// Wallet state is presentation-only; locking here cannot move funds or mutate
// canonical CTG One identity/financial records.
startAutoLock(() => useWalletStore.getState().lock())

// Native Android/iOS shells and installed PWAs fail closed as soon as the OS
// backgrounds/freezes the app. Foregrounding never auto-unlocks the wallet.
installMobileLifecycleSecurity({
  lock: () => useWalletStore.getState().lock(),
})

function installSecurityCriticalServiceWorkerRefresh() {
  // Capacitor packages immutable local web assets. PWA service-worker lifecycle
  // work adds no value inside the native shell and can create stale-cache or
  // startup overhead, so it is intentionally web/PWA-only.
  if (Capacitor.isNativePlatform()) return
  if (!('serviceWorker' in navigator)) return

  // The generated worker imports public/security-sw-refresh.js and performs the
  // forced navigation on activation. Identity linking is a transactional browser
  // ceremony, so update checks are deferred while its bounded reload hold is
  // active; the replacement worker independently checks the same hold before it
  // navigates an already-open client.
  const checkForUpdate = () => {
    if (isLegacyIdentityRefreshHoldActive()) return
    void navigator.serviceWorker.ready
      .then((registration) => registration.update())
      .catch(() => undefined)
  }

  if (document.readyState === 'complete') checkForUpdate()
  else window.addEventListener('load', checkForUpdate, { once: true })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdate()
  })
}

installSecurityCriticalServiceWorkerRefresh()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
