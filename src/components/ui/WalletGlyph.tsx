const paths = {
  home: 'M3 10 12 3l9 7v10H3z',
  portfolio: 'M3 5h18v15H3z M3 10h18 M7 15h4',
  swap: 'M7 3v15m0 0-4-4m4 4 4-4 M17 21V6m0 0-4 4m4-4 4 4',
  offramp: 'M3 9 12 3l9 6H3z M5 12v6m7-6v6m7-6v6 M3 21h18',
  profile: 'M20 21a8 8 0 0 0-16 0 M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  send: 'M22 2 9 15 M22 2l-7 20-6-7-7-6z',
  receive: 'M12 3v13m0 0-5-5m5 5 5-5 M4 18v3h16v-3',
  history: 'M3 12a9 9 0 1 0 3-7 M3 3v6h6 M12 7v5l3 2',
  plus: 'M12 5v14 M5 12h14',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9 M9 20h6',
  refresh: 'M20 8a8 8 0 1 0 0 8 M20 3v5h-5',
  chevron: 'M9 18l6-6-6-6',
  chevronDown: 'M6 9l6 6 6-6',
  info: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M12 11v6 M12 7.5v.01',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z M9 12l2 2 4-4',
  layers: 'M12 3l9 5-9 5-9-5z M3 13l9 5 9-5 M3 17l9 5 9-5',
  lock: 'M6 11h12v9H6z M8 11V8a4 4 0 0 1 8 0v3',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
  eyeOff: 'M3 3l18 18 M10.6 5.1A9.7 9.7 0 0 1 12 5c6 0 10 7 10 7a17 17 0 0 1-3.2 4 M6.6 6.6A17 17 0 0 0 2 12s4 7 10 7a9.7 9.7 0 0 0 4.4-1',
  copy: 'M9 9h11v11H9z M5 15H4V4h11v1',
  user: 'M20 21a8 8 0 0 0-16 0 M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8',
  bank: 'M3 9 12 3l9 6H3z M5 12v6m7-6v6m7-6v6 M3 21h18',
  logout: 'M9 21H5V3h4 M16 17l5-5-5-5 M21 12H9',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z M3 12h18 M12 3c3 3 3 15 0 18 M12 3c-3 3-3 15 0 18',
} as const

export type WalletGlyphName = keyof typeof paths

export function WalletGlyph({ name, size = 20 }: { name: WalletGlyphName; size?: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none"
      stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
      <path d={paths[name]} />
    </svg>
  )
}
