import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_PRIVACY_POLICY_URL, DEFAULT_TERMS_URL, resolvePublicValue, resolveUrl } from './publicConfig';

describe('resolvePublicValue', () => {
  it('returns null when the value is missing, blank, or PENDING', () => {
    assert.equal(resolvePublicValue(undefined, undefined), null);
    assert.equal(resolvePublicValue('', ''), null);
    assert.equal(resolvePublicValue('   ', '  '), null);
    assert.equal(resolvePublicValue('PENDING', 'appl_real'), null);
    assert.equal(resolvePublicValue(' pending ', undefined), null);
    assert.equal(resolvePublicValue(undefined, 'PENDING'), null);
  });

  it('prefers a real environment value over extra', () => {
    assert.equal(resolvePublicValue(' appl_ios ', 'goog_extra'), 'appl_ios');
  });

  it('falls back to extra when the environment value is empty', () => {
    assert.equal(resolvePublicValue(undefined, ' appl_from_extra '), 'appl_from_extra');
    assert.equal(resolvePublicValue('', 'onesignal-app'), 'onesignal-app');
  });

  it('does not treat a longer token as the PENDING placeholder', () => {
    assert.equal(resolvePublicValue('PENDINGS', undefined), 'PENDINGS');
  });
});

describe('resolveUrl', () => {
  it('uses the fallback when no url is configured', () => {
    assert.equal(resolveUrl(undefined, undefined, 'https://example.com/privacy'), 'https://example.com/privacy');
  });

  it('defaults the privacy policy to the hosted Passvio page and keeps Apple’s standard EULA', () => {
    assert.equal(DEFAULT_PRIVACY_POLICY_URL, 'https://samayhuf-star.github.io/app-legal/passvio/privacy.html');
    assert.equal(DEFAULT_TERMS_URL, 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/');
    assert.equal(resolveUrl(undefined, undefined, DEFAULT_PRIVACY_POLICY_URL), DEFAULT_PRIVACY_POLICY_URL);
  });
});
