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

interface NavigationRecordV2 {
  version: 'ctg-wallet-navigation-v2'
  ownerId: string
  screen: WalletNavigationScreen
  updatedAt: number
}

interface LegacyNavigationRecordV1 {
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

const STORAGE_KEY = 'ctg.wallet.navigation.v2'
const LEGACY_STORAGE_KEY = 'ctg.wallet.navigation.v1'
const HISTORY_STATE_KEY = 'ctgWalletScreen'
const HISTORY_OWNER_KEY = 'ctgWalletOwner'
const HISTORY_UPDATED_AT_KEY = 'ctgWalletUpdatedAt'
const RECORD_VERSION: NavigationRecordV2['version'] = 'ctg-wallet-navigation-v2'
const LEGACY_RECORD_VERSION: LegacyNavigationRecordV1['version'] = 'ctg-wallet-navigation-v1'
const RECORD_MAX_AGE_MS = 8 * 60 * 60 * 1000

export const WALLET_SCREEN_PATHS: Readonly<Record<WalletNavigationScreen, string>> = Object.freeze({
  home: '/',
  portfolio: '/portfolio',
  swap: '/swap',
  offramp: '/withdraw',
  profile: '/profile',
  send: '/send',
  receive: '/receive',
  notifications: '/notifications',
  history: '/history',
  ecosystem: '/ecosystem',
  buy: '/buy',
  security: '/security',
  alerts: '/price-alerts',
  fiataccounts: '/bank-accounts',
})

const LEGACY_PATH_ALIASES = Object.freeze({
  '/offramp': 'offramp',
  '/alerts': 'alerts',
  '/fiataccounts': 'fiataccounts',
} satisfies Readonly<Record<string, WalletNavigationScreen>>)

const VALID_SCREENS = new Set<WalletNavigationScreen>(Object.keys(WALLET_SCREEN_PATHS) as WalletNavigationScreen[])
const PATH_TO_SCREEN = new Map<string, WalletNavigationScreen>(
  Object.entries(WALLET_SCREEN_PATHS).map(([screen, pathname]) => [pathname, screen as WalletNavigationScreen]),
)

function isWalletNavigationScreen(value: unknown): value is WalletNavigationScreen {
  return typeof value === 'string' && VALID_SCREENS.has(value as WalletNavigationScreen)
}

function isFreshTimestamp(value: unknown, now = Date.now()) {
  return typeof value === 'number'
    && Number.isFinite(value)
    && value <= now
    && now - value <= RECORD_MAX_AGE_MS
}

function normalizePathname(pathname: string) {
  if (!pathname || pathname === '/') return '/'
  const collapsed = pathname.replace(/\/{2,}/g, '/').replace(/\/$/, '')
  return collapsed || '/'
}

export function walletScreenFromPathname(pathname: string): WalletNavigationScreen | null {
  const normalized = normalizePathname(pathname)
  return PATH_TO_SCREEN.get(normalized)
    ?? LEGACY_PATH_ALIASES[normalized as keyof typeof LEGACY_PATH_ALIASES]
    ?? null
}

export function walletPathForScreen(screen: WalletNavigationScreen) {
  return WALLET_SCREEN_PATHS[screen]
}

function readHistoryState(): Record<string, unknown> {
  if (typeof window === 'undefined') return {}
  const value = window.history.state
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : {}
}

function readSessionRecord(now = Date.now()): NavigationRecordV2 | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<NavigationRecordV2>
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
    return parsed as NavigationRecordV2
  } catch {
    return null
  }
}

function readLegacySessionRecord(now = Date.now()): LegacyNavigationRecordV1 | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = window.sessionStorage.getItem(LEGACY_STORAGE_KEY)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<LegacyNavigationRecordV1>
    if (
      parsed.version !== LEGACY_RECORD_VERSION
      || typeof parsed.ownerId !== 'string'
      || !parsed.ownerId
      || !isWalletNavigationScreen(parsed.screen)
      || !isFreshTimestamp(parsed.updatedAt, now)
    ) {
      window.sessionStorage.removeItem(LEGACY_STORAGE_KEY)
      return null
    }
    return parsed as LegacyNavigationRecordV1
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

function readPathScreen(): WalletNavigationScreen | null {
  if (typeof window === 'undefined') return null
  return walletScreenFromPathname(window.location.pathname)
}

function readInitialScreen(): WalletNavigationScreen {
  return readPathScreen() ?? readHistoryScreen() ?? readSessionRecord()?.screen ?? 'home'
}

function routeUrl(screen: WalletNavigationScreen) {
  if (typeof window === 'undefined') return walletPathForScreen(screen)
  return `${walletPathForScreen(screen)}${window.location.search}${window.location.hash}`
}

function writeSessionRecord(ownerId: string, screen: WalletNavigationScreen, updatedAt = Date.now()) {
  if (typeof window === 'undefined') return
  try {
    const record: NavigationRecordV2 = {
      version: RECORD_VERSION,
      ownerId,
      screen,
      updatedAt,
    }
    window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(record))
    window.sessionStorage.removeItem(LEGACY_STORAGE_KEY)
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
  const url = routeUrl(screen)
  try {
    if (mode === 'push') window.history.pushState(nextState, '', url)
    else window.history.replaceState(nextState, '', url)
  } catch {
    // Browser history state is optional; sessionStorage still preserves the route.
  }
}

function replaceAnonymousPath(screen: WalletNavigationScreen) {
  if (typeof window === 'undefined') return
  try {
    window.history.replaceState(readHistoryState(), '', routeUrl(screen))
  } catch {
    // A failed cosmetic URL reset must not block logout or authentication.
  }
}

function clearPersistedNavigation() {
  if (typeof window === 'undefined') return
  try {
    window.sessionStorage.removeItem(STORAGE_KEY)
    window.sessionStorage.removeItem(LEGACY_STORAGE_KEY)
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
  const currentPathScreen = readPathScreen()
  const history = readHistoryState()
  const historyOwner = typeof history[HISTORY_OWNER_KEY] === 'string'
    ? history[HISTORY_OWNER_KEY] as string
    : null
  const record = readSessionRecord()
  const legacyRecord = record ? null : readLegacySessionRecord()

  const persistedOwner = record?.ownerId ?? legacyRecord?.ownerId ?? historyOwner
  if (persistedOwner && persistedOwner !== ownerId) {
    clearPersistedNavigation()
    const updatedAt = Date.now()
    writeSessionRecord(ownerId, 'home', updatedAt)
    writeHistoryState(ownerId, 'home', 'replace', updatedAt)
    return 'home'
  }

  if (currentPathScreen) {
    const updatedAt = Date.now()
    writeSessionRecord(ownerId, currentPathScreen, updatedAt)
    writeHistoryState(ownerId, currentPathScreen, 'replace', updatedAt)
    return currentPathScreen
  }

  const historyScreen = readHistoryScreen(ownerId)
  if (historyScreen) {
    const updatedAt = Date.now()
    writeSessionRecord(ownerId, historyScreen, updatedAt)
    writeHistoryState(ownerId, historyScreen, 'replace', updatedAt)
    return historyScreen
  }

  const ownerRecord = record?.ownerId === ownerId
    ? record
    : legacyRecord?.ownerId === ownerId
      ? legacyRecord
      : null
  if (ownerRecord) {
    writeSessionRecord(ownerId, ownerRecord.screen, ownerRecord.updatedAt)
    writeHistoryState(ownerId, ownerRecord.screen, 'replace', ownerRecord.updatedAt)
    return ownerRecord.screen
  }

  clearPersistedNavigation()
  const updatedAt = Date.now()
  writeSessionRecord(ownerId, 'home', updatedAt)
  writeHistoryState(ownerId, 'home', 'replace', updatedAt)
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
    let cancelled = false
    let nextScreen: WalletNavigationScreen

    if (!authenticated || !canonicalUserId) {
      const wasAuthenticated = ownerRef.current !== null
      ownerRef.current = null
      clearPersistedNavigation()
      if (wasAuthenticated) {
        replaceAnonymousPath('home')
        nextScreen = 'home'
      } else {
        nextScreen = readPathScreen() ?? 'home'
      }
    } else {
      ownerRef.current = canonicalUserId
      nextScreen = restoreForOwner(canonicalUserId)
    }

    queueMicrotask(() => {
      if (!cancelled) setScreen(nextScreen)
    })
    return () => { cancelled = true }
  }, [authenticated, authLoading, canonicalUserId])

  React.useEffect(() => {
    if (typeof window === 'undefined') return

    const onPopState = () => {
      const ownerId = ownerRef.current
      if (!ownerId) return

      const history = readHistoryState()
      const historyOwner = typeof history[HISTORY_OWNER_KEY] === 'string'
        ? history[HISTORY_OWNER_KEY] as string
        : null
      if (historyOwner && historyOwner !== ownerId) {
        const updatedAt = Date.now()
        setScreen('home')
        writeSessionRecord(ownerId, 'home', updatedAt)
        writeHistoryState(ownerId, 'home', 'replace', updatedAt)
        return
      }

      const nextScreen = readPathScreen() ?? readHistoryScreen(ownerId) ?? 'home'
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
