import assert from 'node:assert/strict'
import { pathToFileURL } from 'node:url'
const schemas = await import(pathToFileURL(process.cwd() + '/node_modules/@reown/appkit-wallet/dist/esm/src/W3mFrameSchema.js'))
assert.equal(schemas.AppConnectEmailRequest.safeParse({ email: 'user@example.com' }).success, true)
assert.equal(schemas.AppConnectEmailRequest.safeParse({ email: 'invalid' }).success, false)
assert.equal(schemas.AppSwitchNetworkRequest.safeParse({ chainId: 137 }).success, true)
assert.equal(schemas.AppSwitchNetworkRequest.safeParse({ chainId: {} }).success, false)
assert.equal(schemas.AppSyncThemeRequest.safeParse({ themeMode: 'dark', themeVariables: { color: 'gold' } }).success, true)
assert.equal(schemas.AppSyncThemeRequest.safeParse({ themeVariables: { color: {} } }).success, false)
assert.equal(schemas.FrameGetUserResponse.safeParse({ address: '0x123', chainId: '137' }).success, true)
assert.equal(schemas.FrameGetUserResponse.safeParse({ address: 42 }).success, false)
console.log('Reown frame schema compatibility smoke: PASS')
