import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const vercel = JSON.parse(
  await readFile(new URL('../vercel.json', import.meta.url), 'utf8'),
)

assert.equal(vercel.framework, 'vite', 'Vercel must keep the Wallet on the Vite framework contract.')
assert.equal(vercel.outputDirectory, 'dist', 'Vercel must publish the Vite dist directory.')
assert.equal(vercel.installCommand, 'npm install', 'Vercel must use the same npm toolchain as repository CI.')
assert.equal(vercel.buildCommand, 'npm run build', 'Vercel must run the reviewed npm build script.')
assert.ok(!String(vercel.installCommand).includes('pnpm'), 'Vercel must not regress to the legacy pnpm 6 install path.')
assert.ok(!String(vercel.buildCommand).includes('pnpm'), 'Vercel must not regress to the legacy pnpm build path.')

console.log('CTG Wallet Vercel deployment contract: PASS')
