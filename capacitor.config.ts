import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.bicay.game',
  appName: 'Bi Çay',
  webDir: 'dist',
  backgroundColor: '#1b1410',
  android: {
    allowMixedContent: false,
    backgroundColor: '#1b1410',
    captureInput: true,
    webContentsDebuggingEnabled: false,
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;
