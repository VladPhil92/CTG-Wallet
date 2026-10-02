import { Capacitor } from '@capacitor/core'

export type MobileLifecycleSecurityOptions = {
  lock: () => void
  onForeground?: () => void
}

function isStandalonePwa(): boolean {
  return typeof window !== 'undefined'
    && typeof window.matchMedia === 'function'
    && window.matchMedia('(display-mode: standalone)').matches
}

/**
 * Native shells and installed PWAs must not remain visually unlocked after the
 * operating system moves them out of the foreground. Browser tabs keep the
 * ordinary inactivity timeout so switching tabs does not create an excessive
 * unlock loop on desktop web.
 */
export function shouldLockOnBackground(): boolean {
  return Capacitor.isNativePlatform() || isStandalonePwa()
}

/**
 * Installs a small, dependency-free lifecycle boundary that works before any
 * financial screen mounts. Native Android/iOS WebViews and standalone PWAs
 * lock immediately when hidden/page-hidden/frozen. Returning to the foreground
 * never unlocks automatically; the existing PIN/biometric boundary remains the
 * only local unlock path.
 */
export function installMobileLifecycleSecurity(
  options: MobileLifecycleSecurityOptions,
): () => void {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return () => undefined
  }

  if (!shouldLockOnBackground()) {
    return () => undefined
  }

  let backgrounded = false

  const lockForBackground = () => {
    if (backgrounded) return
    backgrounded = true
    options.lock()
  }

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      if (backgrounded) options.onForeground?.()
      backgrounded = false
      return
    }
    lockForBackground()
  }

  const handlePageHide = () => lockForBackground()
  const handleFreeze = () => lockForBackground()

  document.addEventListener('visibilitychange', handleVisibility)
  window.addEventListener('pagehide', handlePageHide)
  window.addEventListener('freeze', handleFreeze)

  // If the runtime was mounted while already backgrounded, fail closed now.
  if (document.visibilityState !== 'visible') lockForBackground()

  return () => {
    document.removeEventListener('visibilitychange', handleVisibility)
    window.removeEventListener('pagehide', handlePageHide)
    window.removeEventListener('freeze', handleFreeze)
  }
}
