import fs from 'node:fs'
import path from 'node:path'

const appPath = path.resolve('src/App.tsx')
const source = fs.readFileSync(appPath, 'utf8')

const required = [
  ['mobile breakpoint', '@media (max-width: 639px)'],
  ['viewport-native width', 'width: 100vw;'],
  ['dynamic viewport height', 'height: 100dvh;'],
  ['mobile border removal', 'border: 0;'],
  ['mobile radius removal', 'border-radius: 0;'],
  ['safe-area top handling', 'env(safe-area-inset-top)'],
  ['safe-area bottom handling', 'env(safe-area-inset-bottom)'],
  ['responsive shell class', 'className="ctg-wallet-shell"'],
]

for (const [label, needle] of required) {
  if (!source.includes(needle)) {
    throw new Error(`Responsive Wallet shell invariant failed: missing ${label}`)
  }
}

if (source.includes("width:390, height:844")) {
  throw new Error('Responsive Wallet shell invariant failed: legacy fixed inline device shell returned')
}

console.log('Wallet responsive shell contract: PASS')
