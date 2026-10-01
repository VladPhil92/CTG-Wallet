import React from 'react'

export type WalletNavigationScreen =
  | 'home'
  | 'portfolio'
  | 'swap'
  | 'offramp'
  | 'profile'
  | 'send'
  | 'receive'
  | 'notifications'
  | 'history'
  | 'ecosystem'
  | 'buy'
  | 'security'
  | 'alerts'
  | 'fiataccounts'

interface NavigationRecordV1 {
  version: 'ctg-wallet-navigation-v1'
  ownerId: string
  screen: WalletNavigationScreen
  updatedAt: number
}

interface UsePersistentWalletNavigationInput {
  authenticated: boolean
  authLoading: boolean
  canonicalUserId: string | null
}

const STORAGE_KEY = 'ctg.wallet.navigation.v1'
const HISTORY_STATE_KEY = 'ctgWalletScreen'
const HISTORY_OWNER_KEY = 'ctgWalletOwner'
const RECORD_VERSION: NavigationRecordV1['version'] = 'ctg-wallet-navigation-v1'
const RECORD_MAX_AGE_MS = 8 * 60 * 60 * 1000

const VALID_SCREENS = new Set<WalletNavigationScreen>([
  'home',
  'portfolio',
  'swap',
  'offramp',
  'profile',
  'send',
  'receive',
  'notifications',
  'history',
  'ecosystem',
  'buy',
  'security',
  'alerts',
  'fiataccounts',
])

function isWalletNavigationScreen(value: unknown): value is WalletNavigationScreen {
  return typeof value === 'string' && VALID_SCREENS.has(value as WalletNavigationScreen)
}

function readHistoryState(): Record<string, unknown> {
  if (typeof window === 'undefined') return {}
  const value = window.history.state
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

function readSessionRecord(now = Date.now()): NavigationRecordV1 | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<NavigationRecordV1>
    if (
      parsed.version !== RECORD_VERSION
      || typeof parsed.ownerId !== 'string'
      || !parsed.ownerId
      || !isWalletNavigationScreen(parsed.screen)
      || typeof parsed.updatedAt !== 'number'
      || !Number.isFinite(parsed.updatedAt)
      || parsed.updatedAt > now
      || now - parsed.updatedAt > RECORD_MAX_AGE_MS
    ) {
      window.sessionStorage.removeItem(STORAGE_KEY)
      return null
    }
    return parsed as NavigationRecordV1
  } catch {
    return null
  }
}

function readInitialScreen(): WalletNavigationScreen {
  const history = readHistoryState()
  if (isWalletNavigationScreen(history[HISTORY_STATE_KEY])) {
    return history[HISTORY_STATE_KEY] as WalletNavigationScreen
  }
  return readSessionRecord()?.screen ?? 'home'
}

function writeSessionRecord(ownerId: string, screen: WalletNavigationScreen) {
  if (typeof window === 'undefined') return
  try {
    const record: NavigationRecordV1 = {
      version: RECORD_VERSION,
      ownerId,
      screen,
      updatedAt: Date.now(),
    }
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(record))
  } catch {
    // Navigation persistence is a UX enhancement; storage failure must not block Wallet.
  }
}

function writeHistoryState(
  ownerId: string,
  screen: WalletNavigationScreen,
  mode: 'push' | 'replace',
) {
  if (typeof window === 'undefined') return
  const current = readHistoryState()
  const nextState = {
    ...current,
    [HISTORY_STATE_KEY]: screen,
    [HISTORY_OWNER_KEY]: ownerId,
  }
  try {
    if (mode === 'push') window.history.pushState(nextState, '', window.location.href)
    else window.history.replaceState(nextState, '', window.location.href)
  } catch {
    // Browser history state is optional; sessionStorage still preserves the route.
  }
}

function clearPersistedNavigation() {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Ignore storage cleanup failures.
  }

  const current = readHistoryState()
  const nextState = { ...current }
  delete nextState[HISTORY_STATE_KEY]
  delete nextState[HISTORY_OWNER_KEY]
  try {
    window.history.replaceState(nextState, '', window.location.href)
  } catch {
    // Ignore history cleanup failures.
  }
}

function restoreForOwner(ownerId: string): WalletNavigationScreen {
  const history = readHistoryState()
  const historyScreen = history[HISTORY_STATE_KEY]
  const historyOwner = history[HISTORY_OWNER_KEY]
  if (historyOwner === ownerId && isWalletNavigationScreen(historyScreen)) {
    writeSessionRecord(ownerId, historyScreen)
    return historyScreen
  }

  const record = readSessionRecord()
  if (record?.ownerId === ownerId) {
    writeHistoryState(ownerId, record.screen, 'replace')
    return record.screen
  }

  clearPersistedNavigation()
  writeHistoryState(ownerId, 'home', 'replace')
  writeSessionRecord(ownerId, 'home')
  return 'home'
}

export function usePersistentWalletNavigation({
  authenticated,
  authLoading,
  canonicalUserId,
}: UsePersistentWalletNavigationInput) {
  const [screen, setScreen] = React.useState<WalletNavigationScreen>(readInitialScreen)
  const ownerRef = React.useRef<string | null>(null)

  React.useEffect(() => {
    if (authLoading) return

    if (!authenticated || !canonicalUserId) {
      ownerRef.current = null
      clearPersistedNavigation()
      setScreen('home')
      return
    }

    ownerRef.current = canonicalUserId
    setScreen(restoreForOwner(canonicalUserId))
  }, [authenticated, authLoading, canonicalUserId])

  React.useEffect(() => {
    if (typeof window === 'undefined') return

    const onPopState = (event: PopStateEvent) => {
      const ownerId = ownerRef.current
      if (!ownerId) return
      const state = event.state && typeof event.state === 'object' && !Array.isArray(event.state)
        ? event.state as Record<string, unknown>
        : {}
      const nextScreen = state[HISTORY_OWNER_KEY] === ownerId
        && isWalletNavigationScreen(state[HISTORY_STATE_KEY])
        ? state[HISTORY_STATE_KEY] as WalletNavigationScreen
        : 'home'
      setScreen(nextScreen)
      writeSessionRecord(ownerId, nextScreen)
    }

    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  const navigate = React.useCallback((nextScreen: WalletNavigationScreen) => {
    if (!isWalletNavigationScreen(nextScreen)) return
    const ownerId = ownerRef.current
    setScreen(current => {
      if (current === nextScreen) return current
      if (ownerId) {
        writeSessionRecord(ownerId, nextScreen)
        writeHistoryState(ownerId, nextScreen, 'push')
      }
      return nextScreen
    })
  }, [])

  return { screen, navigate }
}
