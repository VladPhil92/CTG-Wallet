// CTG One Wallet visual contract.
// Keep these values aligned with ctg_one_website/src/app/globals.css so the
// downloadable client and the web wallet feel like one product.

export const T = {
  // Canonical CTG One backgrounds
  bg: '#031B2E',
  bg1: '#05202F',
  bg2: '#082538',
  bg3: '#0B2C42',
  bg4: '#113850',
  bg5: '#18455F',

  // Canonical refined-gold brand
  gold: '#C9A962',
  goldL: '#D4B676',
  goldM: '#A68B4B',
  goldD: 'rgba(201,169,98,0.15)',
  goldG: 'rgba(201,169,98,0.22)',
  goldF: 'rgba(201,169,98,0.06)',
  brd: 'rgba(255,255,255,0.07)',
  brdA: 'rgba(201,169,98,0.22)',

  // Interactive accent of the redesigned wallet screens. Gold stays reserved for
  // the CTG brand mark (always the solid gold coin) and legacy screens.
  mint: '#62F1DA',
  mintD: 'rgba(98,241,218,0.12)',
  mintB: 'rgba(98,241,218,0.30)',
  onMint: '#03202B',
  ink2: '#9DB9CC',

  // Canonical semantics
  green: '#34D399',
  greenD: 'rgba(52,211,153,0.13)',
  red: '#F87171',
  redD: 'rgba(248,113,113,0.13)',
  blue: '#9A9A9A',
  blueD: 'rgba(154,154,154,0.13)',
  purple: '#B0B0B0',
  purpleD: 'rgba(176,176,176,0.13)',
  teal: '#34D399',
  tealD: 'rgba(52,211,153,0.13)',
  orange: '#D4B676',
  orangeD: 'rgba(212,182,118,0.13)',
  amber: '#D4B676',
  amberD: 'rgba(212,182,118,0.13)',

  // CTG One accessible text hierarchy
  w: '#FFFFFF',
  w80: '#E5E5E5',
  w60: '#B0B0B0',
  w40: '#9A9A9A',
  w25: '#8998A5',
  w15: '#71818E',
  w08: 'rgba(255,255,255,0.08)',
  w04: 'rgba(255,255,255,0.04)',
} as const

export const sp = (n: number) => `${n * 4}px`

export const br = {
  sm: '8px',
  md: '12px',
  lg: '16px',
  xl: '20px',
  full: '9999px',
} as const

export const fs = {
  xs: '9px',
  sm: '11px',
  base: '13px',
  md: '15px',
  lg: '18px',
  xl: '22px',
  '2xl': '28px',
  '3xl': '36px',
  '4xl': '44px',
} as const

export const CSS_VARS = `
  :root {
    color-scheme: dark;
    --bg-primary: ${T.bg};
    --bg-secondary: ${T.bg1};
    --bg-tertiary: ${T.bg3};
    --accent: ${T.mint};
    --accent-light: ${T.mint};
    --accent-dark: ${T.goldM};
    --border: ${T.brd};
    --border-accent: ${T.brdA};
    --text-primary: ${T.w};
    --text-secondary: ${T.w80};
    --text-muted: ${T.w60};
    --text-dim: ${T.w40};
    --success: ${T.green};
    --error: ${T.red};
    --warning: ${T.amber};
    --font-heading: 'Outfit', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    --font-body: 'DM Sans', system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    --safe-top: env(safe-area-inset-top, 0px);
    --safe-right: env(safe-area-inset-right, 0px);
    --safe-bottom: env(safe-area-inset-bottom, 0px);
    --safe-left: env(safe-area-inset-left, 0px);
  }
  * { -webkit-tap-highlight-color: transparent; box-sizing: border-box; }
  html { background: var(--bg-primary); -webkit-font-smoothing: antialiased; text-rendering: optimizeLegibility; }
  body { background: var(--bg-primary); color: var(--text-secondary); font-family: var(--font-body); }
  button, input, select, textarea { font: inherit; }
  button, a, input, select, textarea, [role='button'] { touch-action: manipulation; }
  a:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible, [role='button']:focus-visible {
    outline: 2px solid var(--accent);
    outline-offset: 2px;
  }
  ::selection { background: var(--accent); color: var(--bg-primary); }
  ::-webkit-scrollbar { width: 5px; height: 5px; }
  ::-webkit-scrollbar-thumb { background: rgba(255,255,255,0.14); border-radius: 999px; }
  input::placeholder { color: ${T.w25}; }
  select option { background: ${T.bg3}; color: ${T.w}; }
  @keyframes pulse-glow {
    0%, 100% { box-shadow: 0 0 60px rgba(201,169,98,0.06); }
    50% { box-shadow: 0 0 80px rgba(201,169,98,0.14); }
  }
  @keyframes fade-in {
    from { opacity: 0; transform: translateY(8px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes slide-up {
    from { opacity: 0; transform: translateY(20px); }
    to { opacity: 1; transform: translateY(0); }
  }
  @keyframes shake {
    0%, 100% { transform: translateX(0); }
    20% { transform: translateX(-6px); }
    40% { transform: translateX(6px); }
    60% { transform: translateX(-4px); }
    80% { transform: translateX(4px); }
  }
  @keyframes spin {
    from { transform: rotate(0deg); }
    to { transform: rotate(360deg); }
  }
  @keyframes count-up {
    from { opacity: 0; transform: translateY(4px); }
    to { opacity: 1; transform: translateY(0); }
  }
  .fade-in { animation: fade-in 0.3s ease forwards; }
  .slide-up { animation: slide-up 0.4s ease forwards; }
  .shake { animation: shake 0.4s ease; }
  .spin { animation: spin 1s linear infinite; }
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      animation-iteration-count: 1 !important;
      transition-duration: 0.01ms !important;
      scroll-behavior: auto !important;
    }
  }
`
