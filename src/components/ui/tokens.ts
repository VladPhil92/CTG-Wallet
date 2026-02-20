// ── DESIGN TOKENS ─────────────────────────────────────────
// All visual constants. Import this everywhere — never hardcode colors.

export const T = {
  // Backgrounds
  bg:    '#040404',
  bg1:   '#080808',
  bg2:   '#0C0C0C',
  bg3:   '#111111',
  bg4:   '#171717',
  bg5:   '#1E1E1E',

  // Brand — Gold
  gold:   '#C9A94E',
  goldL:  '#E2C97A',
  goldM:  '#9A7F3C',
  goldD:  'rgba(201,169,78,0.15)',
  goldG:  'rgba(201,169,78,0.28)',
  goldF:  'rgba(201,169,78,0.06)',
  brd:    'rgba(201,169,78,0.11)',
  brdA:   'rgba(201,169,78,0.28)',

  // Semantic
  green:   '#4ADE80',
  greenD:  'rgba(74,222,128,0.13)',
  red:     '#F87171',
  redD:    'rgba(248,113,113,0.13)',
  blue:    '#60A5FA',
  blueD:   'rgba(96,165,250,0.13)',
  purple:  '#A78BFA',
  purpleD: 'rgba(167,139,250,0.13)',
  teal:    '#2DD4BF',
  tealD:   'rgba(45,212,191,0.13)',
  orange:  '#FB923C',
  orangeD: 'rgba(251,146,60,0.13)',
  amber:   '#FCD34D',
  amberD:  'rgba(252,211,77,0.13)',

  // Text
  w:    '#F5F0E8',
  w80:  'rgba(245,240,232,0.80)',
  w60:  'rgba(245,240,232,0.60)',
  w40:  'rgba(245,240,232,0.40)',
  w25:  'rgba(245,240,232,0.25)',
  w15:  'rgba(245,240,232,0.15)',
  w08:  'rgba(245,240,232,0.08)',
  w04:  'rgba(245,240,232,0.04)',
} as const

// Spacing scale (px)
export const sp = (n: number) => `${n * 4}px`

// Border radius
export const br = {
  sm:  '8px',
  md:  '12px',
  lg:  '16px',
  xl:  '20px',
  full:'9999px',
} as const

// Font sizes
export const fs = {
  xs:   '9px',
  sm:   '11px',
  base: '13px',
  md:   '15px',
  lg:   '18px',
  xl:   '22px',
  '2xl':'28px',
  '3xl':'36px',
  '4xl':'44px',
} as const

// CSS custom properties for global use
export const CSS_VARS = `
  :root {
    --gold: ${T.gold};
    --bg: ${T.bg};
    --bg3: ${T.bg3};
    --brd: ${T.brd};
    --w: ${T.w};
  }
  * { -webkit-tap-highlight-color: transparent; box-sizing: border-box; }
  ::-webkit-scrollbar { width: 0; height: 0; }
  input::placeholder { color: ${T.w25}; }
  select option { background: #111; color: ${T.w}; }
  @keyframes pulse-glow {
    0%, 100% { box-shadow: 0 0 60px rgba(201,169,78,0.06); }
    50%       { box-shadow: 0 0 80px rgba(201,169,78,0.14); }
  }
  @keyframes fade-in {
    from { opacity: 0; transform: translateY(8px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes slide-up {
    from { opacity: 0; transform: translateY(20px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  @keyframes shake {
    0%, 100% { transform: translateX(0); }
    20%       { transform: translateX(-6px); }
    40%       { transform: translateX(6px); }
    60%       { transform: translateX(-4px); }
    80%       { transform: translateX(4px); }
  }
  @keyframes spin {
    from { transform: rotate(0deg); }
    to   { transform: rotate(360deg); }
  }
  @keyframes count-up {
    from { opacity: 0; transform: translateY(4px); }
    to   { opacity: 1; transform: translateY(0); }
  }
  .fade-in   { animation: fade-in  0.3s ease forwards; }
  .slide-up  { animation: slide-up 0.4s ease forwards; }
  .shake     { animation: shake    0.4s ease; }
  .spin      { animation: spin     1s linear infinite; }
`
