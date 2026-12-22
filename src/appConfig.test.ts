import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { CLOSE_BUTTON_DELAY_MS } from './paywallBus';
import { DEFAULT_PRIVACY_POLICY_URL, DEFAULT_TERMS_URL } from './publicConfig';

const root = process.cwd();
const PRIVACY_URL = 'https://samayhuf-star.github.io/app-legal/passvio/privacy.html';
const TERMS_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

function read(name: string): string {
  return readFileSync(join(root, name), 'utf8');
}

describe('iOS App Store config', () => {
  const app = JSON.parse(read('app.json')) as {
    expo: {
      ios: {
        infoPlist: Record<string, unknown>;
        privacyManifests: {
          NSPrivacyTracking: boolean;
          NSPrivacyTrackingDomains: unknown[];
          NSPrivacyCollectedDataTypes: {
            NSPrivacyCollectedDataType: string;
            NSPrivacyCollectedDataTypeLinked: boolean;
            NSPrivacyCollectedDataTypeTracking: boolean;
            NSPrivacyCollectedDataTypePurposes: string[];
          }[];
          NSPrivacyAccessedAPITypes: {
            NSPrivacyAccessedAPIType: string;
            NSPrivacyAccessedAPITypeReasons: string[];
          }[];
        };
        ascAppId?: unknown;
      };
      extra: Record<string, unknown>;
    };
  };
  const manifest = read('PrivacyInfo.xcprivacy');
  const envExample = read('.env.example');

  it('declares that the app uses only exempt encryption', () => {
    assert.equal(app.expo.ios.infoPlist.ITSAppUsesNonExemptEncryption, false);
  });

  it('points the privacy policy at the hosted page and keeps Apple’s standard EULA', () => {
    assert.equal(app.expo.extra.privacyPolicyUrl, PRIVACY_URL);
    assert.equal(DEFAULT_PRIVACY_POLICY_URL, PRIVACY_URL);
    assert.match(envExample, /EXPO_PUBLIC_PRIVACY_POLICY_URL=https:\/\/samayhuf-star\.github\.io\/app-legal\/passvio\/privacy\.html/);
    assert.doesNotMatch(read('app.json') + envExample + DEFAULT_PRIVACY_POLICY_URL, /https:\/\/passvio\.app\/privacy/);
    assert.equal(app.expo.extra.termsOfUseUrl, TERMS_URL);
    assert.equal(DEFAULT_TERMS_URL, TERMS_URL);
  });

  it('keeps RevenueCat and OneSignal keys empty so they stay env-driven', () => {
    assert.equal(app.expo.extra.revenueCatIosKey, '');
    assert.equal(app.expo.extra.revenueCatAndroidKey, '');
    assert.equal(app.expo.extra.oneSignalAppId, '');
    assert.equal(app.expo.ios.ascAppId, undefined);
    assert.match(envExample, /EXPO_PUBLIC_REVENUECAT_IOS_KEY=PENDING/);
    assert.match(envExample, /EXPO_PUBLIC_ONESIGNAL_APP_ID=PENDING/);
  });

  it('declares purchase, device, and product-interaction data without tracking', () => {
    const privacy = app.expo.ios.privacyManifests;
    assert.equal(privacy.NSPrivacyTracking, false);
    assert.deepEqual(privacy.NSPrivacyTrackingDomains, []);
    const types = privacy.NSPrivacyCollectedDataTypes.map((entry) => entry.NSPrivacyCollectedDataType);
    assert.deepEqual(types, [
      'NSPrivacyCollectedDataTypePurchaseHistory',
      'NSPrivacyCollectedDataTypeDeviceID',
      'NSPrivacyCollectedDataTypeProductInteraction',
    ]);
    for (const entry of privacy.NSPrivacyCollectedDataTypes) {
      assert.equal(entry.NSPrivacyCollectedDataTypeLinked, false);
      assert.equal(entry.NSPrivacyCollectedDataTypeTracking, false);
      assert.deepEqual(entry.NSPrivacyCollectedDataTypePurposes, ['NSPrivacyCollectedDataTypePurposeAppFunctionality']);
    }
  });

  it('declares the required-reason APIs used by the app and its SDKs', () => {
    const reasons = Object.fromEntries(
      app.expo.ios.privacyManifests.NSPrivacyAccessedAPITypes.map((entry) => [entry.NSPrivacyAccessedAPIType, entry.NSPrivacyAccessedAPITypeReasons]),
    );
    assert.deepEqual(reasons['NSPrivacyAccessedAPICategoryUserDefaults'], ['CA92.1']);
    assert.deepEqual(reasons['NSPrivacyAccessedAPICategoryFileTimestamp'], ['C617.1']);
    assert.deepEqual(reasons['NSPrivacyAccessedAPICategorySystemBootTime'], ['35F9.1']);
    assert.deepEqual(reasons['NSPrivacyAccessedAPICategoryDiskSpace'], ['E174.1']);
  });

  it('ships a matching PrivacyInfo.xcprivacy file', () => {
    assert.match(manifest, /<key>NSPrivacyTracking<\/key>\s*<false\/>/);
    assert.match(manifest, /<key>NSPrivacyTrackingDomains<\/key>\s*<array\/>/);
    for (const value of [
      'NSPrivacyCollectedDataTypePurchaseHistory',
      'NSPrivacyCollectedDataTypeDeviceID',
      'NSPrivacyCollectedDataTypeProductInteraction',
      'NSPrivacyCollectedDataTypePurposeAppFunctionality',
      'NSPrivacyAccessedAPICategoryUserDefaults',
      'CA92.1',
      'NSPrivacyAccessedAPICategoryFileTimestamp',
      'C617.1',
      'NSPrivacyAccessedAPICategorySystemBootTime',
      '35F9.1',
      'NSPrivacyAccessedAPICategoryDiskSpace',
      'E174.1',
    ]) {
      assert.match(manifest, new RegExp(value));
    }
    assert.doesNotMatch(manifest, /<key>NSPrivacyCollectedDataTypeLinked<\/key>\s*<true\/>/);
    assert.doesNotMatch(manifest, /<key>NSPrivacyCollectedDataTypeTracking<\/key>\s*<true\/>/);
  });

  it('shows the paywall close button immediately', () => {
    assert.equal(CLOSE_BUTTON_DELAY_MS, 0);
  });
});
