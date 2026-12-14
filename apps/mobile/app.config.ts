import type { ConfigContext, ExpoConfig } from 'expo/config';

const APP_URL = process.env.EXPO_PUBLIC_APP_URL || 'https://sumakaugsai.nexuscloud.com.co';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Suma Kaugsai',
  slug: 'suma-kaugsai',
  version: '1.0.1',
  orientation: 'portrait',
  icon: './assets/icon.png',
  scheme: 'sumakaugsai',
  userInterfaceStyle: 'light',
  newArchEnabled: true,
  splash: {
    image: './assets/splash-icon.png',
    resizeMode: 'contain',
    backgroundColor: '#F8F5EF',
  },
  ios: {
    supportsTablet: true,
    bundleIdentifier: 'co.com.nexuscloud.sumakaugsai',
    infoPlist: {
      NSCameraUsageDescription:
        'Suma Kaugsai usa la cámara para tomar fotografías de comprobantes de pago o perfil.',
      NSPhotoLibraryUsageDescription:
        'Suma Kaugsai accede a tus fotos para adjuntar comprobantes de pago o imágenes de perfil.',
      NSAppTransportSecurity: {
        NSAllowsArbitraryLoads: true,
      },
    },
  },
  android: {
    package: 'co.com.nexuscloud.sumakaugsai',
    versionCode: 2,
    adaptiveIcon: {
      foregroundImage: './assets/adaptive-icon.png',
      backgroundColor: '#F8F5EF',
    },
    permissions: ['INTERNET', 'CAMERA', 'READ_MEDIA_IMAGES'],
  },
  plugins: [
    [
      'expo-build-properties',
      {
        android: {
          usesCleartextTraffic: true,
        },
      },
    ],
  ],
  extra: {
    appUrl: APP_URL,
    eas: {
      projectId: process.env.EAS_PROJECT_ID || '183b10cd-af3d-494f-8584-db3f92e4b428',
    },
  },
});
