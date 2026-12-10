import { EMPTY_CHECK_LOG, type CheckLog } from './access';
import type { Region } from './data';
import type { MonthYear } from './validation';

export type TripPurpose = 'Tourism' | 'Business' | 'Study' | 'Visiting family' | 'Work' | 'Transit';
export const TRIP_PURPOSES: TripPurpose[] = ['Tourism', 'Business', 'Study', 'Visiting family', 'Work', 'Transit'];
export type TravelFrequency = 'Once a year or less' | '2 to 4 times a year' | 'Every month or two' | 'All the time';
export const TRAVEL_FREQUENCIES: TravelFrequency[] = ['Once a year or less', '2 to 4 times a year', 'Every month or two', 'All the time'];

export type Answers = {
  firstName: string;
  secondPassport: string | null;
  residencePermit: boolean;
  purpose: TripPurpose | null;
  frequency: TravelFrequency | null;
  regions: Region[];
  /** ISO day, or null when no trip is planned. */
  nextTripDate: string | null;
  noTripPlanned: boolean;
  nextTripStops: string[];
  /** null with expiryUnknown = they chose "I don't know right now". */
  expiry: MonthYear | null;
  expiryUnknown: boolean;
};

export type SavedTrip = { id: string; stops: string[]; date: string | null; checkedAt: string };

export type AppState = {
  version: 1;
  onboardingDone: boolean;
  passport: string | null;
  answers: Answers;
  watchList: string[];
  tripDraft: string[];
  trips: SavedTrip[];
  checkLog: CheckLog;
  /** ISO time the rules were last saved on this device. */
  dataSavedAt: string | null;
};

export const DEFAULT_ANSWERS: Answers = {
  firstName: '',
  secondPassport: null,
  residencePermit: false,
  purpose: null,
  frequency: null,
  regions: [],
  nextTripDate: null,
  noTripPlanned: false,
  nextTripStops: [],
  expiry: null,
  expiryUnknown: false,
};

export const DEFAULT_STATE: AppState = {
  version: 1,
  onboardingDone: false,
  passport: null,
  answers: DEFAULT_ANSWERS,
  watchList: [],
  tripDraft: [],
  trips: [],
  checkLog: EMPTY_CHECK_LOG,
  dataSavedAt: null,
};

function strings(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
}

/** Read stored JSON defensively: anything missing or malformed falls back to defaults. */
export function parseState(raw: string | null): AppState {
  if (!raw) return DEFAULT_STATE;
  let data: Record<string, unknown>;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_STATE;
    data = parsed as Record<string, unknown>;
  } catch {
    return DEFAULT_STATE;
  }
  const a = (data.answers && typeof data.answers === 'object' ? data.answers : {}) as Record<string, unknown>;
  const expiry = a.expiry && typeof a.expiry === 'object' ? a.expiry as Record<string, unknown> : null;
  const log = data.checkLog && typeof data.checkLog === 'object' ? data.checkLog as Record<string, unknown> : {};
  return {
    version: 1,
    onboardingDone: data.onboardingDone === true,
    passport: typeof data.passport === 'string' ? data.passport : null,
    answers: {
      firstName: typeof a.firstName === 'string' ? a.firstName : '',
      secondPassport: typeof a.secondPassport === 'string' ? a.secondPassport : null,
      residencePermit: a.residencePermit === true,
      purpose: typeof a.purpose === 'string' ? a.purpose as TripPurpose : null,
      frequency: typeof a.frequency === 'string' ? a.frequency as TravelFrequency : null,
      regions: strings(a.regions) as Region[],
      nextTripDate: typeof a.nextTripDate === 'string' ? a.nextTripDate : null,
      noTripPlanned: a.noTripPlanned === true,
      nextTripStops: strings(a.nextTripStops),
      expiry: expiry && typeof expiry.month === 'number' && typeof expiry.year === 'number' ? { month: expiry.month, year: expiry.year } : null,
      expiryUnknown: a.expiryUnknown === true,
    },
    watchList: strings(data.watchList),
    tripDraft: strings(data.tripDraft),
    trips: Array.isArray(data.trips)
      ? (data.trips as unknown[]).filter((t): t is SavedTrip => !!t && typeof t === 'object' && typeof (t as SavedTrip).id === 'string').map((t) => ({
        id: t.id, stops: strings(t.stops), date: typeof t.date === 'string' ? t.date : null, checkedAt: typeof t.checkedAt === 'string' ? t.checkedAt : '',
      }))
      : [],
    checkLog: { day: typeof log.day === 'string' ? log.day : '', codes: strings(log.codes) },
    dataSavedAt: typeof data.dataSavedAt === 'string' ? data.dataSavedAt : null,
  };
}

export function toggle<T>(list: T[], item: T): T[] {
  return list.includes(item) ? list.filter((x) => x !== item) : [...list, item];
}
