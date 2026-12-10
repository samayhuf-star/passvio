import type { Rule } from './theme';

// SAMPLE DATA ONLY. Nothing here is a verified entry rule except where a record carries `verifiedOn`.
// Screens never read this file directly: they go through src/visaData.ts, so a real, approved
// source can replace this dataset later without touching the screens.

export type Region = 'Europe' | 'Asia' | 'Americas' | 'Africa' | 'Middle East' | 'Oceania';
export const REGIONS: Region[] = ['Europe', 'Asia', 'Americas', 'Africa', 'Middle East', 'Oceania'];

export type Passport = { code: string; name: string; bg: string; fg: string };

export type DestinationInfo = {
  code: string;
  name: string;
  region: Region;
  safety: string;
  health: string;
  border: string;
};

export type RuleRecord = {
  passport: string;
  destination: string;
  rule: Rule;
  /** Longest stay in days, when known. */
  stayDays: number | null;
  stay: string;
  /** Entry fee in US dollars, when known. 0 means no fee. */
  feeUsd: number | null;
  fee: string;
  validity: string;
  /** ISO date this record was last checked against an official source. Absent for sample records. */
  verifiedOn?: string;
  sample: boolean;
};

export type VisaDataset = {
  /** ISO date the dataset was put together. */
  asOf: string;
  sample: boolean;
  passports: Passport[];
  destinations: DestinationInfo[];
  rules: RuleRecord[];
};

const passports: Passport[] = [
  { code: 'IN', name: 'India', bg: '#FDE7D8', fg: '#8A3B00' },
  { code: 'MX', name: 'Mexico', bg: '#DDF3E8', fg: '#0B5C40' },
  { code: 'US', name: 'United States', bg: '#DCE8FD', fg: '#173F8A' },
  { code: 'GB', name: 'United Kingdom', bg: '#FBE0E6', fg: '#8A1830' },
  { code: 'AE', name: 'United Arab Emirates', bg: '#EEEAFE', fg: '#3F27C4' },
  { code: 'DE', name: 'Germany', bg: '#FFF1C9', fg: '#6E4A00' },
];

const destinations: DestinationInfo[] = [
  { code: 'FI', name: 'Finland', region: 'Europe', safety: 'Level 1: exercise normal precautions', health: 'None required', border: 'Crossings with Russia closed' },
  { code: 'AA', name: 'Sample country A', region: 'Asia', safety: 'Sample level', health: 'Sample', border: 'Sample' },
  { code: 'BB', name: 'Sample country B', region: 'Africa', safety: 'Sample level', health: 'Sample', border: 'Sample' },
  { code: 'CC', name: 'Sample country C', region: 'Oceania', safety: '', health: '', border: '' },
  { code: 'DD', name: 'Sample country D', region: 'Americas', safety: 'Sample level', health: 'Sample', border: 'Sample' },
  { code: 'EE', name: 'Sample country E', region: 'Europe', safety: 'Sample level', health: 'Sample', border: 'Sample' },
  { code: 'FF', name: 'Sample country F', region: 'Middle East', safety: 'Sample level', health: 'Sample', border: 'Sample' },
  { code: 'GG', name: 'Sample country G', region: 'Asia', safety: 'Sample level', health: 'Sample', border: 'Sample' },
  { code: 'HH', name: 'Sample country H', region: 'Africa', safety: 'Sample level', health: 'Sample', border: 'Sample' },
  { code: 'II', name: 'Sample country I', region: 'Americas', safety: 'Sample level', health: 'Sample', border: 'Sample' },
  { code: 'JJ', name: 'Sample country J', region: 'Oceania', safety: 'Sample level', health: 'Sample', border: 'Sample' },
  { code: 'KK', name: 'Sample country K', region: 'Europe', safety: 'Sample level', health: 'Sample', border: 'Sample' },
];

// Sample matrix. One letter per passport, in the order of `passports` above:
// F = visa-free, A = on arrival or eVisa, V = visa first, U = not yet verified.
const SAMPLE_MATRIX: Record<string, { rules: string; freeDays: number }> = {
  AA: { rules: 'FAFFAF', freeDays: 30 },
  BB: { rules: 'VVAFVA', freeDays: 90 },
  CC: { rules: 'UUUUUU', freeDays: 90 },
  DD: { rules: 'AFFFFF', freeDays: 180 },
  EE: { rules: 'VFFFFF', freeDays: 90 },
  FF: { rules: 'AAVAFA', freeDays: 30 },
  GG: { rules: 'FAAAFA', freeDays: 60 },
  HH: { rules: 'AVVAAF', freeDays: 90 },
  II: { rules: 'VFFAAF', freeDays: 180 },
  JJ: { rules: 'VVFFVF', freeDays: 90 },
  KK: { rules: 'VAFFFF', freeDays: 90 },
};

const letterRule: Record<string, Rule> = { F: 'free', A: 'arrival', V: 'visa', U: 'unverified' };

function sampleRecord(passport: string, destination: string, rule: Rule, freeDays: number): RuleRecord {
  const base = { passport, destination, rule, sample: true };
  if (rule === 'free') return { ...base, stayDays: freeDays, stay: `Sample: up to ${freeDays} days`, feeUsd: 0, fee: 'Sample: no fee', validity: 'Sample: 3 months beyond your stay' };
  if (rule === 'arrival') return { ...base, stayDays: 30, stay: 'Sample: 30 days', feeUsd: 25, fee: 'Sample: $25', validity: 'Sample: 6 months on arrival' };
  if (rule === 'visa') return { ...base, stayDays: null, stay: 'Sample: set by your visa', feeUsd: 60, fee: 'Sample fee', validity: 'Sample: 6 months on arrival' };
  return { ...base, stayDays: null, stay: '', feeUsd: null, fee: '', validity: '' };
}

function buildRules(): RuleRecord[] {
  const rules: RuleRecord[] = [];
  for (const p of passports) {
    // The one record carried over from the original skeleton with a verification date.
    if (p.code === 'MX') {
      rules.push({ passport: 'MX', destination: 'FI', rule: 'free', stayDays: 90, stay: 'Up to 90 days', feeUsd: 0, fee: 'Free (visa exemption)',
        validity: '3 months beyond your stay', verifiedOn: '2026-08-14', sample: false });
    } else {
      rules.push(sampleRecord(p.code, 'FI', 'unverified', 0));
    }
  }
  passports.forEach((p, index) => {
    for (const [dest, row] of Object.entries(SAMPLE_MATRIX)) {
      rules.push(sampleRecord(p.code, dest, letterRule[row.rules[index]] ?? 'unverified', row.freeDays));
    }
  });
  return rules;
}

export const SAMPLE_DATASET: VisaDataset = {
  asOf: '2026-12-06',
  sample: true,
  passports,
  destinations,
  rules: buildRules(),
};
