import type { Rule } from './theme';
import { monthsUntil, fromIsoDay, type MonthYear } from './validation';

export type StopInput = { code: string; name: string; rule: Rule; viaPassport: string };
export type StopStatus = 'ready' | 'action' | 'unknown';
export type StopResult = StopInput & { status: StopStatus; advice: string };
export type TripVerdict = {
  verdict: 'ready' | 'action' | 'check';
  title: string;
  detail: string;
  stops: StopResult[];
  readyCount: number;
  actionCount: number;
  unknownCount: number;
  validityWarning: boolean;
};

const ADVICE: Record<Rule, string> = {
  free: 'No visa needed in advance.',
  arrival: 'Get an eVisa or a visa on arrival.',
  visa: 'Apply for a visa before you go.',
  unverified: 'Not yet verified. Check with the embassy before you book.',
};

export function stopStatus(rule: Rule): StopStatus {
  if (rule === 'free') return 'ready';
  if (rule === 'unverified') return 'unknown';
  return 'action';
}

/**
 * Overall verdict for a multi-country trip.
 * check: any stop is not yet verified. action: any stop needs a visa step, or the passport is short on validity.
 * ready: every stop is visa-free and validity is fine.
 */
export function tripVerdict(stops: StopInput[], opts: { tripDate?: string | null; expiry?: MonthYear | null } = {}): TripVerdict {
  const results: StopResult[] = stops.map((s) => ({ ...s, status: stopStatus(s.rule), advice: ADVICE[s.rule] }));
  const readyCount = results.filter((r) => r.status === 'ready').length;
  const actionCount = results.filter((r) => r.status === 'action').length;
  const unknownCount = results.filter((r) => r.status === 'unknown').length;

  let validityWarning = false;
  if (opts.expiry) {
    const tripDay = (opts.tripDate && fromIsoDay(opts.tripDate)) || new Date();
    validityWarning = monthsUntil(opts.expiry, tripDay) < 6;
  }

  if (unknownCount > 0) {
    return { verdict: 'check', title: `${unknownCount} ${unknownCount === 1 ? 'stop is' : 'stops are'} not yet verified`,
      detail: 'Check those stops with the embassy before you book.', stops: results, readyCount, actionCount, unknownCount, validityWarning };
  }
  if (actionCount > 0 || validityWarning) {
    const parts: string[] = [];
    if (actionCount > 0) parts.push(`${actionCount} ${actionCount === 1 ? 'stop needs' : 'stops need'} a visa step`);
    if (validityWarning) parts.push('your passport has less than 6 months left at the trip date');
    return { verdict: 'action', title: `${readyCount} ready, ${actionCount} need action`,
      detail: `${parts.join(', and ')}.`.replace(/^./, (ch) => ch.toUpperCase()), stops: results, readyCount, actionCount, unknownCount, validityWarning };
  }
  return { verdict: 'ready', title: 'Ready for every stop', detail: 'No visa needed in advance for any stop.', stops: results, readyCount, actionCount, unknownCount, validityWarning };
}
