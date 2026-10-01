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
const HISTORY_UPDATED_AT_KEY = 'ctgWalletUpdatedAt'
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

function isFreshTimestamp(value: unknown, now = Date.now()) {
  return typeof value === 'number'
    && Number.isFinite(value)
    && value <= now
    && now - value <= RECORD_MAX_AGE_MS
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
      || !isFreshTimestamp(parsed.updatedAt, now)
    ) {
      window.sessionStorage.removeItem(STORAGE_KEY)
      return null
    }
    return parsed as NavigationRecordV1
  } catch {
    return null
  }
}

function readHistoryScreen(ownerId?: string, now = Date.now()): WalletNavigationScreen | null {
  const history = readHistoryState()
  if (!isWalletNavigationScreen(history[HISTORY_STATE_KEY])) return null
  if (!isFreshTimestamp(history[HISTORY_UPDATED_AT_KEY], now)) return null
  if (ownerId !== undefined && history[HISTORY_OWNER_KEY] !== ownerId) return null
  return history[HISTORY_STATE_KEY] as WalletNavigationScreen
}

function readInitialScreen(): WalletNavigationScreen {
  return readHistoryScreen() ?? readSessionRecord()?.screen ?? 'home'
}

function writeSessionRecord(ownerId: string, screen: WalletNavigationScreen, updatedAt = Date.now()) {
  if (typeof window === 'undefined') return
  try {
    const record: NavigationRecordV1 = {
      version: RECORD_VERSION,
      ownerId,
      screen,
      updatedAt,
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
  updatedAt = Date.now(),
) {
  if (typeof window === 'undefined') return
  const current = readHistoryState()
  const nextState = {
    ...current,
    [HISTORY_STATE_KEY]: screen,
    [HISTORY_OWNER_KEY]: ownerId,
    [HISTORY_UPDATED_AT_KEY]: updatedAt,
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
  delete nextState[HISTORY_UPDATED_AT_KEY]
  try {
    window.history.replaceState(nextState, '', window.location.href)
  } catch {
    // Ignore history cleanup failures.
  }
}

function restoreForOwner(ownerId: string): WalletNavigationScreen {
  const historyScreen = readHistoryScreen(ownerId)
  if (historyScreen) {
    const updatedAt = Date.now()
    writeSessionRecord(ownerId, historyScreen, updatedAt)
    writeHistoryState(ownerId, historyScreen, 'replace', updatedAt)
    return historyScreen
  }

  const record = readSessionRecord()
  if (record?.ownerId === ownerId) {
    writeHistoryState(ownerId, record.screen, 'replace', record.updatedAt)
    return record.screen
  }

  clearPersistedNavigation()
  const updatedAt = Date.now()
  writeHistoryState(ownerId, 'home', 'replace', updatedAt)
  writeSessionRecord(ownerId, 'home', updatedAt)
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

    const onPopState = () => {
      const ownerId = ownerRef.current
      if (!ownerId) return
      const nextScreen = readHistoryScreen(ownerId) ?? 'home'
      setScreen(nextScreen)
      const updatedAt = Date.now()
      writeSessionRecord(ownerId, nextScreen, updatedAt)
      writeHistoryState(ownerId, nextScreen, 'replace', updatedAt)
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
        const updatedAt = Date.now()
        writeSessionRecord(ownerId, nextScreen, updatedAt)
        writeHistoryState(ownerId, nextScreen, 'push', updatedAt)
      }
      return nextScreen
    })
  }, [])

  return { screen, navigate }
}
