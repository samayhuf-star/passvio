import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ACCESS, canOpenCountry, checksLeft, EMPTY_CHECK_LOG, isLocked, recordCountryCheck, SCREEN_FEATURE } from './access';

const day1 = new Date(2026, 11, 10, 9, 0);
const day1Late = new Date(2026, 11, 10, 23, 59);
const day2 = new Date(2026, 11, 11, 0, 1);

describe('limited free mode', () => {
  it('keeps the passport score and country details free, and the rest Pro', () => {
    assert.equal(isLocked('passportScore', false), false);
    assert.equal(isLocked('countryDetails', false), false);
    for (const f of ['compare', 'tripCheck', 'alerts', 'watchList', 'unlimitedCountryChecks'] as const) {
      assert.equal(isLocked(f, false), true, f);
      assert.equal(isLocked(f, true), false, f);
    }
    assert.equal(SCREEN_FEATURE.Compare, 'compare');
    assert.equal(SCREEN_FEATURE.TripBuild, 'tripCheck');
  });

  it('gives 3 free country checks a day', () => {
    assert.equal(ACCESS.freeCountryChecksPerDay, 3);
    let log = EMPTY_CHECK_LOG;
    assert.equal(checksLeft(log, day1, false), 3);
    for (const code of ['AA', 'BB', 'CC']) {
      assert.equal(canOpenCountry(log, code, day1, false), true);
      log = recordCountryCheck(log, code, day1);
    }
    assert.equal(checksLeft(log, day1Late, false), 0);
    assert.equal(canOpenCountry(log, 'DD', day1Late, false), false);
  });

  it('lets a country checked today be opened again for free', () => {
    let log = EMPTY_CHECK_LOG;
    for (const code of ['AA', 'BB', 'CC']) log = recordCountryCheck(log, code, day1);
    assert.equal(canOpenCountry(log, 'BB', day1Late, false), true);
    const again = recordCountryCheck(log, 'BB', day1Late);
    assert.deepEqual(again.codes, ['AA', 'BB', 'CC']);
  });

  it('resets the next day', () => {
    let log = EMPTY_CHECK_LOG;
    for (const code of ['AA', 'BB', 'CC']) log = recordCountryCheck(log, code, day1);
    assert.equal(checksLeft(log, day2, false), 3);
    assert.equal(canOpenCountry(log, 'DD', day2, false), true);
    log = recordCountryCheck(log, 'DD', day2);
    assert.deepEqual(log.codes, ['DD']);
    assert.equal(checksLeft(log, day2, false), 2);
  });

  it('has no limit for Pro', () => {
    let log = EMPTY_CHECK_LOG;
    for (const code of ['AA', 'BB', 'CC', 'DD']) log = recordCountryCheck(log, code, day1);
    assert.equal(canOpenCountry(log, 'EE', day1, true), true);
    assert.equal(checksLeft(log, day1, true), Infinity);
  });
});
