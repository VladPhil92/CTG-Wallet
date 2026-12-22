export const PREVIEW_SCREENS = ['home', 'portfolio', 'swap', 'offramp', 'profile'] as const
export type PreviewScreen = (typeof PREVIEW_SCREENS)[number]

/**
 * Secondary screens reached from the main ones. `send` is intentionally absent: it needs a
 * Privy wallet provider and is the financial surface whose execution stays gated.
 */
export const PREVIEW_SECONDARY_SCREENS = [
  'receive', 'history', 'notifications', 'security', 'alerts', 'ecosystem', 'fiataccounts', 'buy',
] as const
export type PreviewSecondaryScreen = (typeof PREVIEW_SECONDARY_SCREENS)[number]

export type PreviewRoute = PreviewScreen | PreviewSecondaryScreen

/** Where each secondary screen's back button returns to, as in the real app. */
export const PREVIEW_BACK_TARGET: Record<PreviewSecondaryScreen, PreviewScreen> = {
  receive: 'home',
  history: 'home',
  notifications: 'home',
  buy: 'home',
  security: 'profile',
  alerts: 'profile',
  ecosystem: 'profile',
  fiataccounts: 'profile',
}

export function isPreviewScreen(value: string | null): value is PreviewRoute {
  return (
    PREVIEW_SCREENS.includes(value as PreviewScreen) ||
    PREVIEW_SECONDARY_SCREENS.includes(value as PreviewSecondaryScreen)
  )
}
