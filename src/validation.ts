// Pure input checks for onboarding and Trip Check. Each returns an error message, or null when valid.

export function validateFirstName(raw: string): string | null {
  const name = raw.trim();
  if (!name) return 'Enter your first name.';
  if (!/^[\p{L}\p{M}' -]+$/u.test(name)) return 'Use letters, spaces, apostrophes or hyphens only.';
  const letters = name.match(/\p{L}/gu)?.length ?? 0;
  if (letters < 2) return 'Enter at least 2 letters.';
  if (name.length > 40) return 'Keep it to 40 characters or fewer.';
  return null;
}

/** Collapse inner spaces so "Mary   Ann" is stored as "Mary Ann". */
export function cleanName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export type MonthYear = { month: number; year: number }; // month 1-12

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/** ISO "YYYY-MM-DD" in local time. */
export function toIsoDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function fromIsoDay(iso: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
}

export function validateTripDate(iso: string | null, now: Date): string | null {
  if (!iso) return 'Choose a date, or tap "No trip planned yet".';
  const d = fromIsoDay(iso);
  if (!d) return 'Choose a date from the calendar.';
  if (d < startOfDay(now)) return 'That date has passed. Choose a future date.';
  return null;
}

export function validateExpiry(value: Partial<MonthYear>, now: Date): string | null {
  if (!value.month && !value.year) return 'Choose the month and year, or tap "I don\'t know right now".';
  if (!value.month) return 'Choose the month.';
  if (!value.year) return 'Choose the year.';
  const nowIndex = now.getFullYear() * 12 + now.getMonth();
  const index = value.year * 12 + (value.month - 1);
  if (index < nowIndex) return 'That date has passed. Choose the expiry date printed in your passport.';
  return null;
}

/** Whole months from `from` to the end of the expiry month. Negative when already expired. */
export function monthsUntil(expiry: MonthYear, from: Date): number {
  return expiry.year * 12 + (expiry.month - 1) - (from.getFullYear() * 12 + from.getMonth());
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const MONTH_SHORT = MONTHS.map((m) => m.slice(0, 3));

export function formatMonthYear(v: MonthYear): string {
  return `${MONTHS[v.month - 1]} ${v.year}`;
}

/** The month to remind someone about renewing: 6 months before expiry. */
export function reminderMonth(expiry: MonthYear): MonthYear {
  const index = expiry.year * 12 + (expiry.month - 1) - 6;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

export function formatDay(iso: string): string {
  const d = fromIsoDay(iso);
  if (!d) return iso;
  return `${d.getDate()} ${MONTH_SHORT[d.getMonth()]} ${d.getFullYear()}`;
}

export const TRIP_MIN_STOPS = 2;
export const TRIP_MAX_STOPS = 6;

export function validateTripStops(count: number): string | null {
  if (count < TRIP_MIN_STOPS) return `Add at least ${TRIP_MIN_STOPS} countries to check a trip.`;
  if (count > TRIP_MAX_STOPS) return `A trip can have up to ${TRIP_MAX_STOPS} countries.`;
  return null;
}
