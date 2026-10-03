import fs from 'node:fs';

const source = fs.readFileSync(new URL('../src/constants/index.ts', import.meta.url), 'utf8');

const ctgStart = source.indexOf('  CTG: {');
const usdcStart = source.indexOf('  USDC: {');

if (ctgStart < 0 || usdcStart <= ctgStart) {
  throw new Error('Unable to isolate CTG asset registry block');
}

const ctg = source.slice(ctgStart, usdcStart);

if (!ctg.includes("contractAddress: '0xe4200d6beD0DB8E720Cbb840c572182676515132'")) {
  throw new Error('CTG canonical Polygon contract drifted');
}

if (!ctg.includes("coingeckoId:     ''")) {
  throw new Error('CTG must remain unmapped until CoinGecko actually lists the canonical token');
}

if (/priceUSD\s*:/.test(ctg)) {
  throw new Error('CTG must not define a static fiat price fallback');
}

if (/ctg-one-token/i.test(ctg)) {
  throw new Error('Unverified historical CoinGecko identifier must not return');
}

console.log('CTG price authority invariant: PASS');
