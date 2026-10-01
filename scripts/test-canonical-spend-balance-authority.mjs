import fs from 'node:fs'
import path from 'node:path'

const root = process.cwd()
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8')

const send = read('src/screens/SendScreen.tsx')
const swap = read('src/screens/SwapScreen.tsx')
const helper = read('src/services/canonicalAssetBalances.ts')
const selector = read('src/components/ui/AssetSelectModal.tsx')

function requirePattern(source, pattern, message) {
  if (!pattern.test(source)) throw new Error(message)
}

function forbidPattern(source, pattern, message) {
  if (pattern.test(source)) throw new Error(message)
}

forbidPattern(send, /useWalletStore\(s\s*=>\s*s\.balances\)/, 'SendScreen must not read spendable balances from Zustand')
forbidPattern(swap, /useWalletStore\(s\s*=>\s*s\.balances\)/, 'SwapScreen must not read spendable balances from Zustand')
requirePattern(send, /resolveCanonicalSpendBalance/, 'SendScreen must resolve the canonical Polygon balance')
requirePattern(send, /canonicalAmountWithinBalance/, 'SendScreen must gate amount against the canonical raw balance')
requirePattern(send, /WALLET_CANONICAL_BALANCE_ACCOUNT_MISMATCH/, 'SendScreen must bind spend balance to the canonical signer')
requirePattern(swap, /resolveCanonicalSpendBalance/, 'SwapScreen must resolve the canonical source balance')
requirePattern(swap, /canonicalAmountWithinBalance/, 'SwapScreen must gate quotes against the canonical source balance')
requirePattern(helper, /BigInt\(balance\.rawBalance\)/, 'Canonical balance comparison must use exact base units')
requirePattern(helper, /parseUnits\(amount, balance\.decimals\)/, 'Canonical amount parsing must respect server-projected token decimals')
requirePattern(selector, /allowedSymbols/, 'Asset selector must support canonical allowlisting')

console.log('Canonical spend balance authority gate passed')
