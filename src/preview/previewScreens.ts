export const PREVIEW_SCREENS = ['home', 'portfolio', 'swap', 'offramp', 'profile'] as const
export type PreviewScreen = (typeof PREVIEW_SCREENS)[number]

export function isPreviewScreen(value: string | null): value is PreviewScreen {
  return PREVIEW_SCREENS.includes(value as PreviewScreen)
}
