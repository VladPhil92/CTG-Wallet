import fs from 'node:fs'

function read(path) {
  return fs.readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
}

function requireText(source, expected, label) {
  if (!source.includes(expected)) {
    throw new Error(`Mobile readiness contract failed: ${label}`)
  }
}

const main = read('src/main.tsx')
const lifecycle = read('src/services/mobileLifecycle.ts')
const androidActivity = read('android/app/src/main/java/com/ctgone/wallet/MainActivity.java')
const androidManifest = read('android/app/src/main/AndroidManifest.xml')
const iosDelegate = read('ios/App/App/AppDelegate.swift')
const vite = read('vite.config.ts')
const capacitor = read('capacitor.config.ts')
const androidWorkflow = read('.github/workflows/android.yml')
const iosWorkflow = read('.github/workflows/ios.yml')
const androidReleaseWorkflow = read('.github/workflows/android-release.yml')
const iosReleaseWorkflow = read('.github/workflows/ios-release.yml')

requireText(main, 'installMobileLifecycleSecurity', 'mobile lifecycle security must be installed before app render')
requireText(main, 'startAutoLock', 'the existing inactivity lock must be active')
requireText(main, 'useWalletStore.getState().lock()', 'lifecycle security must fail closed through wallet lock')
requireText(main, 'if (Capacitor.isNativePlatform()) return', 'native runtime must skip PWA service-worker maintenance')

requireText(lifecycle, 'Capacitor.isNativePlatform()', 'native runtime detection is required')
requireText(lifecycle, "document.addEventListener('visibilitychange'", 'visibility background lock is required')
requireText(lifecycle, "window.addEventListener('pagehide'", 'pagehide background lock is required')
requireText(lifecycle, "window.addEventListener('freeze'", 'freeze background lock is required')

requireText(androidActivity, 'WindowManager.LayoutParams.FLAG_SECURE', 'Android screenshots/app switcher must be protected')
requireText(androidManifest, 'android:allowBackup="false"', 'Android application backup must be disabled')
requireText(androidManifest, 'android:usesCleartextTraffic="false"', 'Android cleartext traffic must be disabled')

requireText(iosDelegate, 'ctg-wallet-privacy-cover', 'iOS must identify its app-switcher privacy cover')
requireText(iosDelegate, 'applicationWillResignActive', 'iOS privacy cover must activate before app-switcher capture')
requireText(iosDelegate, 'showPrivacyCover()', 'iOS privacy cover must be invoked during lifecycle transitions')

requireText(vite, "process.env.CTG_NATIVE_RELEASE === 'true'", 'native release build mode must be explicit')
requireText(vite, 'nativeReleaseBuild ? false : VitePWA(', 'native bundles must exclude the PWA service worker')
requireText(vite, 'sourcemap: nativeReleaseBuild ? false : true', 'native bundles must not ship browser source maps')

requireText(capacitor, "appId: 'com.ctgone.wallet'", 'canonical mobile application id must remain fixed')
requireText(capacitor, "webDir: 'dist'", 'Capacitor must package the reviewed dist output')

for (const [name, workflow] of [
  ['Android CI', androidWorkflow],
  ['iOS CI', iosWorkflow],
  ['Android release', androidReleaseWorkflow],
  ['iOS release', iosReleaseWorkflow],
]) {
  requireText(workflow, 'npm run test:mobile-readiness', `${name} must run the mobile readiness contract`)
  requireText(workflow, 'CTG_NATIVE_RELEASE=true npm run build', `${name} must build the optimized native bundle`)
}

console.log('Mobile runtime readiness contract: OK')
