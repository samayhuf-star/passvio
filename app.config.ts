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

  return {
    ...config,
    name: config.name ?? 'Passvio',
    slug: config.slug ?? 'passvio',
    plugins,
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
