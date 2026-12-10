// Limited free mode: the ONE place that says what is free and what needs Passvio Pro.
// The owner still has to approve this list. Change it here and every screen follows.

export type Feature =
  | 'passportScore'   // passport rank and "open to you" count
  | 'countryDetails'  // full rule details for a country (limited per day when free)
  | 'compare'
  | 'tripCheck'
  | 'alerts'          // alerts screen: expiry reminder and rule-change alerts
  | 'watchList'
  | 'unlimitedCountryChecks';

export const ACCESS = {
  free: ['passportScore', 'countryDetails'] as Feature[],
  pro: ['compare', 'tripCheck', 'alerts', 'watchList', 'unlimitedCountryChecks'] as Feature[],
  /** Countries a free user can open in full per calendar day (device time). */
  freeCountryChecksPerDay: 3,
};

/** Screens that need a feature before they open. */
export const SCREEN_FEATURE: Record<string, Feature | undefined> = {
  Compare: 'compare',
  TripBuild: 'tripCheck',
  TripResult: 'tripCheck',
};

export function isLocked(feature: Feature, isPro: boolean): boolean {
  if (isPro) return false;
  return !ACCESS.free.includes(feature);
}

/** Country checks made today, so a free user gets a fixed number per day. */
export type CheckLog = { day: string; codes: string[] };

export const EMPTY_CHECK_LOG: CheckLog = { day: '', codes: [] };

/** Local calendar day, e.g. "2026-12-10". */
export function dayKey(now: Date): string {
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${m}-${d}`;
}

function today(log: CheckLog, now: Date): string[] {
  return log.day === dayKey(now) ? log.codes : [];
}

/** Free checks left today. Infinity for Pro. */
export function checksLeft(log: CheckLog, now: Date, isPro: boolean): number {
  if (!isLocked('unlimitedCountryChecks', isPro)) return Infinity;
  return Math.max(0, ACCESS.freeCountryChecksPerDay - today(log, now).length);
}

/** Re-opening a country already checked today is always allowed and costs nothing. */
export function canOpenCountry(log: CheckLog, code: string, now: Date, isPro: boolean): boolean {
  if (isLocked('countryDetails', isPro)) return false;
  if (!isLocked('unlimitedCountryChecks', isPro)) return true;
  const used = today(log, now);
  return used.includes(code) || used.length < ACCESS.freeCountryChecksPerDay;
}

export function recordCountryCheck(log: CheckLog, code: string, now: Date): CheckLog {
  const day = dayKey(now);
  const codes = log.day === day ? log.codes : [];
  if (codes.includes(code)) return log.day === day ? log : { day, codes };
  return { day, codes: [...codes, code] };
}
