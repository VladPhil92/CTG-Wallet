import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.ctgone.wallet',
  appName: 'CTG One Wallet',
  webDir: 'dist',
  server: {
    androidScheme: 'https',
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 2000,
      backgroundColor: '#040404',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false,
    },
  },
}

export default config
