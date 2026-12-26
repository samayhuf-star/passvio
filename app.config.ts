import type { ConfigContext, ExpoConfig } from 'expo/config';

function prefer(env: string | undefined, fallback: unknown): string {
  if (typeof env === 'string' && env.trim() !== '') return env.trim();
  return typeof fallback === 'string' ? fallback : '';
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const mode = process.env.EAS_BUILD_PROFILE === 'production' ? 'production' : 'development';
  const plugins = (config.plugins ?? []).map((plugin) => {
    if (Array.isArray(plugin) && plugin[0] === 'onesignal-expo-plugin') {
      const props = plugin[1] && typeof plugin[1] === 'object' ? plugin[1] : {};
      return ['onesignal-expo-plugin', { ...props, mode }] as [string, Record<string, unknown>];
    }
    return plugin;
  });

  // Android is built free with ads: AdMob + Firebase native config, bumped versionCode and branded adaptive icon.
  // Applied only for Android builds so the iOS config stays exactly as before.
  const androidOnly = process.env.EAS_BUILD_PLATFORM !== 'ios';
  const androidPlugins: NonNullable<ExpoConfig['plugins']> = androidOnly
    ? [
        ['react-native-google-mobile-ads', { androidAppId: 'ca-app-pub-1744216572388334~3917118022', delayAppMeasurementInit: true }],
        '@react-native-firebase/app',
      ]
    : [];
  const androidConfig: ExpoConfig['android'] = androidOnly
    ? {
        ...config.android,
        package: 'com.passvio.app',
        versionCode: 2,
        icon: './assets/android-icon-legacy.png',
        googleServicesFile: './google-services.json',
        permissions: [...new Set([...(config.android?.permissions ?? []), 'com.google.android.gms.permission.AD_ID'])],
        adaptiveIcon: {
          ...(config.android?.adaptiveIcon ?? {}),
          backgroundColor: '#5B3DF5',
          foregroundImage: './assets/android-icon-foreground.png',
          backgroundImage: './assets/android-icon-background.png',
          monochromeImage: './assets/android-icon-monochrome.png',
        },
      }
    : config.android;

  return {
    ...config,
    android: androidConfig,
    name: config.name ?? 'Passvio',
    slug: config.slug ?? 'passvio',
    plugins: [...plugins, ...androidPlugins],
    ios: {
      ...config.ios,
      entitlements: {
        ...config.ios?.entitlements,
        'aps-environment': mode,
      },
    },
    extra: {
      ...config.extra,
      revenueCatIosKey: prefer(process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY, config.extra?.revenueCatIosKey),
      revenueCatAndroidKey: prefer(process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY, config.extra?.revenueCatAndroidKey),
      oneSignalAppId: prefer(process.env.EXPO_PUBLIC_ONESIGNAL_APP_ID, config.extra?.oneSignalAppId),
      privacyPolicyUrl: prefer(process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL, config.extra?.privacyPolicyUrl),
      termsOfUseUrl: prefer(process.env.EXPO_PUBLIC_TERMS_URL, config.extra?.termsOfUseUrl),
    },
  };
};
