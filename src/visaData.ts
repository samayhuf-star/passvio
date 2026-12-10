import { SAMPLE_DATASET, type DestinationInfo, type Passport, type RuleRecord, type VisaDataset } from './data';
import type { Rule } from './theme';

// The only module screens use for visa facts. Today it is backed by the bundled sample dataset;
// a real, approved source plugs in by calling `setDataset()` with its own data (see `refreshData`).

export type { DestinationInfo, Passport, Region } from './data';

/** What a screen may show for one passport and destination. An unverified record never carries a rule. */
export type EntryRule =
  | { verified: false; passport: string; destination: string }
  | {
      verified: true;
      passport: string;
      destination: string;
      rule: Exclude<Rule, 'unverified'>;
      stayDays: number | null;
      stay: string;
      feeUsd: number | null;
      fee: string;
      validity: string;
      verifiedOn: string | null;
      sample: boolean;
    };

export type DestinationRow = DestinationInfo & { entry: EntryRule };

export type PassportStats = {
  passport: string;
  /** Destinations open without a visa in advance (visa-free, on arrival or eVisa). */
  openCount: number;
  freeCount: number;
  arrivalCount: number;
  visaCount: number;
  unverifiedCount: number;
  total: number;
  /** 1 is best. Passports with the same open count share a rank. */
  rank: number;
  rankedOutOf: number;
};

export type DataAsOf = { date: string; sample: boolean };

function toEntry(record: RuleRecord | undefined, passport: string, destination: string): EntryRule {
  if (!record || record.rule === 'unverified') return { verified: false, passport, destination };
  return {
    verified: true,
    passport,
    destination,
    rule: record.rule,
    stayDays: record.stayDays,
    stay: record.stay,
    feeUsd: record.feeUsd,
    fee: record.fee,
    validity: record.validity,
    verifiedOn: record.verifiedOn ?? null,
    sample: record.sample,
  };
}

export function createVisaSource(dataset: VisaDataset) {
  const byKey = new Map<string, RuleRecord>();
  for (const r of dataset.rules) byKey.set(`${r.passport}>${r.destination}`, r);

  function getRule(passport: string, destination: string): EntryRule {
    return toEntry(byKey.get(`${passport}>${destination}`), passport, destination);
  }

  function counts(passport: string) {
    let free = 0, arrival = 0, visa = 0, unverified = 0;
    for (const d of dataset.destinations) {
      if (d.code === passport) continue;
      const e = getRule(passport, d.code);
      if (!e.verified) unverified += 1;
      else if (e.rule === 'free') free += 1;
      else if (e.rule === 'arrival') arrival += 1;
      else visa += 1;
    }
    return { free, arrival, visa, unverified };
  }

  function passportStats(passport: string): PassportStats {
    const mine = counts(passport);
    const openCount = mine.free + mine.arrival;
    const others = dataset.passports.map((p) => { const x = counts(p.code); return x.free + x.arrival; });
    const known = dataset.passports.some((p) => p.code === passport);
    const rank = 1 + others.filter((n) => n > openCount).length;
    return {
      passport,
      openCount,
      freeCount: mine.free,
      arrivalCount: mine.arrival,
      visaCount: mine.visa,
      unverifiedCount: mine.unverified,
      total: mine.free + mine.arrival + mine.visa + mine.unverified,
      rank: known ? rank : dataset.passports.length + 1,
      rankedOutOf: dataset.passports.length,
    };
  }

  return {
    listPassports: (): Passport[] => dataset.passports.slice(),
    getPassport: (code: string | null | undefined): Passport | null => dataset.passports.find((p) => p.code === code) ?? null,
    getDestination: (code: string): DestinationInfo | null => dataset.destinations.find((d) => d.code === code) ?? null,
    getRule,
    listDestinations: (passport: string): DestinationRow[] =>
      dataset.destinations.filter((d) => d.code !== passport).map((d) => ({ ...d, entry: getRule(passport, d.code) })),
    passportStats,
    dataAsOf: (): DataAsOf => ({ date: dataset.asOf, sample: dataset.sample }),
  };
}

export type VisaSource = ReturnType<typeof createVisaSource>;

let source: VisaSource = createVisaSource(SAMPLE_DATASET);

/** Swap the dataset (used by a future approved source, and by tests). */
export function setDataset(dataset: VisaDataset): void {
  source = createVisaSource(dataset);
}

export const listPassports = () => source.listPassports();
export const getPassport = (code: string | null | undefined) => source.getPassport(code);
export const getDestination = (code: string) => source.getDestination(code);
export const getRule = (passport: string, destination: string) => source.getRule(passport, destination);
export const listDestinations = (passport: string) => source.listDestinations(passport);
export const passportStats = (passport: string) => source.passportStats(passport);
export const dataAsOf = () => source.dataAsOf();

/**
 * Re-load the rules. No network source is approved yet, so this returns the bundled data.
 * A real source fetches and validates here, then calls `setDataset`.
 */
export async function refreshData(): Promise<DataAsOf> {
  return dataAsOf();
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-08-14" -> "14 Aug 2026". */
export function formatIsoDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return iso;
  return `${Number(m[3])} ${MONTHS[Number(m[2]) - 1]} ${m[1]}`;
}

/** One line to show next to any visa fact. */
export function asOfLabel(entry?: EntryRule): string {
  if (entry?.verified && entry.verifiedOn) return `Last verified ${formatIsoDate(entry.verifiedOn)}`;
  const asOf = dataAsOf();
  return asOf.sample ? `Sample data as of ${formatIsoDate(asOf.date)}` : `Data as of ${formatIsoDate(asOf.date)}`;
}

const RULE_STRENGTH: Record<Rule, number> = { free: 3, arrival: 2, visa: 1, unverified: 0 };

/** Best rule among the passports a person holds. Returns the entry and which passport gives it. */
export function bestEntry(passports: string[], destination: string): EntryRule {
  let best: EntryRule | null = null;
  for (const p of passports) {
    const e = getRule(p, destination);
    const score = e.verified ? RULE_STRENGTH[e.rule] : 0;
    const bestScore = best && best.verified ? RULE_STRENGTH[best.rule] : 0;
    if (!best || score > bestScore) best = e;
  }
  return best ?? { verified: false, passport: passports[0] ?? '', destination };
}

export function ruleOf(entry: EntryRule): Rule {
  return entry.verified ? entry.rule : 'unverified';
}
