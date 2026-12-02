import Constants from 'expo-constants';
import { Platform } from 'react-native';
import { DEFAULT_PRIVACY_POLICY_URL, DEFAULT_TERMS_URL, resolvePublicValue, resolveUrl } from './publicConfig';

type Extra = {
  revenueCatIosKey?: unknown;
  revenueCatAndroidKey?: unknown;
  oneSignalAppId?: unknown;
  privacyPolicyUrl?: unknown;
  termsOfUseUrl?: unknown;
};

function extra(): Extra {
  const value = Constants.expoConfig?.extra;
  if (!value || typeof value !== 'object') return {};
  return value as Extra;
}

/** Platform public SDK key. Purchases stay off when it is missing or PENDING. */
export function getRevenueCatApiKey(platform: string = Platform.OS): string | null {
  const values = extra();
  if (platform === 'ios') return resolvePublicValue(process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY, values.revenueCatIosKey);
  if (platform === 'android') return resolvePublicValue(process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY, values.revenueCatAndroidKey);
  return null;
}

/** OneSignal App ID. Push setup no-ops when this is missing or PENDING. */
export function getOneSignalAppId(): string | null {
  return resolvePublicValue(process.env.EXPO_PUBLIC_ONESIGNAL_APP_ID, extra().oneSignalAppId);
}

export function getPrivacyPolicyUrl(): string {
  return resolveUrl(process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL, extra().privacyPolicyUrl, DEFAULT_PRIVACY_POLICY_URL);
}

export function getTermsOfUseUrl(): string {
  return resolveUrl(process.env.EXPO_PUBLIC_TERMS_URL, extra().termsOfUseUrl, DEFAULT_TERMS_URL);
}
