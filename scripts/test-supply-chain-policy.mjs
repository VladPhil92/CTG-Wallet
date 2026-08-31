import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const root = new URL('../', import.meta.url)
const pkg = JSON.parse(await readFile(new URL('package.json', root), 'utf8'))
const lock = JSON.parse(await readFile(new URL('package-lock.json', root), 'utf8'))

assert.equal(lock.lockfileVersion, 3, 'package-lock.json must remain lockfileVersion 3')
assert.ok(lock.packages?.[''], 'package-lock.json must contain the root package record')

for (const hook of ['preinstall', 'install', 'postinstall', 'prepare']) {
  assert.ok(!pkg.scripts?.[hook], `Root package must not execute lifecycle hook ${hook}`)
}

const directSpecs = {
  ...(pkg.dependencies ?? {}),
  ...(pkg.devDependencies ?? {}),
}
for (const [name, spec] of Object.entries(directSpecs)) {
  assert.equal(typeof spec, 'string', `Dependency ${name} must use a string registry spec`)
  assert.ok(
    !/^(?:https?:|git(?:\+|:)|github:|file:|link:|workspace:)/i.test(spec),
    `Dependency ${name} must resolve from the configured package registry, not ${spec}`,
  )
}

const expectedInstallScriptPolicy = {
  '@reown/appkit@1.8.9': false,
  'bufferutil@4.1.0': true,
  'keccak@3.0.4': true,
  'sharp@0.32.6': true,
  'utf-8-validate@5.0.10': true,
}
assert.deepEqual(
  pkg.allowScripts,
  expectedInstallScriptPolicy,
  'Install-script authority must stay explicit, minimal and version-pinned',
)

for (const [selector, allowed] of Object.entries(expectedInstallScriptPolicy)) {
  const separator = selector.lastIndexOf('@')
  const name = selector.slice(0, separator)
  const version = selector.slice(separator + 1)
  const existsInLock = Object.entries(lock.packages ?? {}).some(([path, meta]) => (
    path.endsWith(`/node_modules/${name}`) || path === `node_modules/${name}`
  ) && meta?.version === version)
  assert.ok(existsInLock, `${selector} install-script decision must refer to a locked dependency`)
  assert.equal(typeof allowed, 'boolean')
}

assert.equal(pkg.allowScripts['@reown/appkit@1.8.9'], false, 'Reown version-check postinstall must remain denied')
assert.ok(pkg.overrides?.axios, 'axios security override must remain explicit')
assert.ok(pkg.overrides?.ws, 'ws security override must remain explicit')

console.log('CTG Wallet supply-chain lockfile, registry-source and install-script authority policy: PASS')
