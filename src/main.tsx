import React from 'react'
import ReactDOM from 'react-dom/client'
import { Capacitor } from '@capacitor/core'
import * as Sentry from '@sentry/react'
import './i18n' // i18next init — must run before App renders
import App from './App'
import { installWalletFetchObservability } from './services/walletObservability'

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
  // Only enable in production to avoid noise in dev.
  enabled: import.meta.env.PROD,
  sendDefaultPii: false,
  tracesSampleRate: 0.2,
  // Financial surfaces are intentionally replay-free. Lifecycle diagnostics use
  // sanitized spans/breadcrumbs instead of screenshots or DOM recordings.
  replaysSessionSampleRate: 0,
  replaysOnErrorSampleRate: 0,
  // Wallet telemetry intentionally keeps our sanitized lifecycle breadcrumbs and
  // drops generic network/console breadcrumbs that can carry dynamic URLs or
  // application payload fragments.
  beforeBreadcrumb(breadcrumb) {
    if (breadcrumb.category === 'fetch' || breadcrumb.category === 'xhr' || breadcrumb.category === 'console') {
      return null
    }
    return breadcrumb
  },
  // Do not attach browser request metadata, user objects or arbitrary extras to
  // error events. Canonical wallet lifecycle diagnostics use explicit safe tags.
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

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
