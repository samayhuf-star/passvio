const PENDING = 'PENDING';

/** A public config value is unusable when it is missing, blank, or the placeholder PENDING. */
export function resolvePublicValue(envValue: string | undefined, extraValue: unknown): string | null {
  const fromEnv = typeof envValue === 'string' ? envValue.trim() : '';
  if (fromEnv) return fromEnv.toUpperCase() === PENDING ? null : fromEnv;
  const fromExtra = typeof extraValue === 'string' ? extraValue.trim() : '';
  if (!fromExtra || fromExtra.toUpperCase() === PENDING) return null;
  return fromExtra;
}

export const DEFAULT_PRIVACY_POLICY_URL = 'https://samayhuf-star.github.io/app-legal/passvio/privacy.html';
export const DEFAULT_TERMS_URL = 'https://www.apple.com/legal/internet-services/itunes/dev/stdeula/';

export function resolveUrl(envValue: string | undefined, extraValue: unknown, fallback: string): string {
  return resolvePublicValue(envValue, extraValue) ?? fallback;
}
