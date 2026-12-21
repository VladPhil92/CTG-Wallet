import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.ctgone.wallet',
  appName: 'CTG One Wallet',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  android: {
    backgroundColor: '#10171D',
  },
  ios: {
    backgroundColor: '#10171D',
    contentInset: 'automatic',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1200,
      launchAutoHide: true,
      backgroundColor: '#10171D',
      androidScaleType: 'CENTER_INSIDE',
      showSpinner: false,
    },
  },
}

export default config
