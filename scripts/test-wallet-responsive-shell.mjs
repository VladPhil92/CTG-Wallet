import fs from 'node:fs'
import path from 'node:path'

const appPath = path.resolve('src/App.tsx')
const source = fs.readFileSync(appPath, 'utf8')

const required = [
  ['portrait mobile breakpoint', '@media (max-width: 639px)'],
  ['short landscape mobile detection', '(max-height: 520px) and (hover: none) and (pointer: coarse)'],
  ['viewport-native width', 'width: 100vw;'],
  ['dynamic viewport height', 'height: 100dvh;'],
  ['mobile border removal', 'border: 0;'],
  ['mobile radius removal', 'border-radius: 0;'],
  ['safe-area top handling', 'padding-top: env(safe-area-inset-top);'],
  ['safe-area bottom handling', 'padding-bottom: env(safe-area-inset-bottom);'],
  ['responsive shell class', 'className="ctg-wallet-shell"'],
]

for (const [label, needle] of required) {
  if (!source.includes(needle)) {
    throw new Error(`Responsive Wallet shell invariant failed: missing ${label}`)
  }
}

const nativeRule = source.match(/@media \(max-width: 639px\),[\s\S]*?@media \(min-width: 640px\)/)?.[0] ?? ''
if (!nativeRule.includes('.ctg-wallet-island') || !nativeRule.includes('display: none;')) {
  throw new Error('Responsive Wallet shell invariant failed: simulated device island must be hidden on native mobile viewports')
}

if (source.includes("width:390, height:844")) {
  throw new Error('Responsive Wallet shell invariant failed: legacy fixed inline device shell returned')
}

console.log('Wallet responsive shell contract: PASS')
