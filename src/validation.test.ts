import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { cleanName, monthsUntil, reminderMonth, validateExpiry, validateFirstName, validateTripDate, validateTripStops } from './validation';

describe('validateFirstName', () => {
  it('accepts letters, spaces, apostrophes and hyphens', () => {
    for (const name of ['Sam', 'Mary Ann', "O'Neil", 'Jean-Luc', 'José', 'Zoë', '  Li  ', 'Ana-María O\'Brien']) {
      assert.equal(validateFirstName(name), null, name);
    }
  });

  it('asks for a name when empty', () => {
    assert.equal(validateFirstName(''), 'Enter your first name.');
    assert.equal(validateFirstName('   '), 'Enter your first name.');
  });

  it('rejects digits, symbols and emoji', () => {
    for (const name of ['Sam1', 'Sam!', 'a_b', 'Sam😀', 'Sam.', 'S@m']) {
      assert.equal(validateFirstName(name), 'Use letters, spaces, apostrophes or hyphens only.', name);
    }
  });

  it('needs at least 2 letters', () => {
    assert.equal(validateFirstName('A'), 'Enter at least 2 letters.');
    assert.equal(validateFirstName("A'"), 'Enter at least 2 letters.');
    assert.equal(validateFirstName('- -'), 'Enter at least 2 letters.');
    assert.equal(validateFirstName('Al'), null);
  });

  it('tidies spaces', () => {
    assert.equal(cleanName('  Mary   Ann '), 'Mary Ann');
  });
});

describe('dates', () => {
  const now = new Date(2026, 11, 10); // 10 Dec 2026

  it('needs a future trip date', () => {
    assert.match(validateTripDate(null, now)!, /Choose a date/);
    assert.match(validateTripDate('2026-12-09', now)!, /passed/);
    assert.equal(validateTripDate('2026-12-10', now), null);
    assert.equal(validateTripDate('2027-03-01', now), null);
  });

  it('needs both month and year for expiry, not in the past', () => {
    assert.match(validateExpiry({}, now)!, /month and year/);
    assert.equal(validateExpiry({ year: 2028 }, now), 'Choose the month.');
    assert.equal(validateExpiry({ month: 3 }, now), 'Choose the year.');
    assert.match(validateExpiry({ month: 11, year: 2026 }, now)!, /passed/);
    assert.equal(validateExpiry({ month: 12, year: 2026 }, now), null);
  });

  it('reminds 6 months before expiry', () => {
    assert.deepEqual(reminderMonth({ month: 3, year: 2028 }), { month: 9, year: 2027 });
    assert.deepEqual(reminderMonth({ month: 7, year: 2028 }), { month: 1, year: 2028 });
    assert.equal(monthsUntil({ month: 6, year: 2027 }, now), 6);
  });

  it('allows 2 to 6 trip stops', () => {
    assert.match(validateTripStops(1)!, /at least 2/);
    assert.equal(validateTripStops(2), null);
    assert.equal(validateTripStops(6), null);
    assert.match(validateTripStops(7)!, /up to 6/);
  });
});
