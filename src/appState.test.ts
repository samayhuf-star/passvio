import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { DEFAULT_STATE, parseState } from './appState';

describe('parseState', () => {
  it('falls back to defaults for missing or broken data', () => {
    assert.deepEqual(parseState(null), DEFAULT_STATE);
    assert.deepEqual(parseState('not json'), DEFAULT_STATE);
    assert.deepEqual(parseState('42'), DEFAULT_STATE);
  });

  it('keeps saved passport, answers, watch list, trips and the onboarding flag', () => {
    const saved = {
      onboardingDone: true, passport: 'MX', watchList: ['FI', 3], tripDraft: ['AA', 'BB'],
      trips: [{ id: '1', stops: ['AA', 'BB'], date: null, checkedAt: 'x' }, { nope: true }],
      answers: { firstName: 'Sam', regions: ['Europe'], expiry: { month: 3, year: 2028 }, residencePermit: true },
      checkLog: { day: '2026-12-10', codes: ['AA'] },
    };
    const s = parseState(JSON.stringify(saved));
    assert.equal(s.onboardingDone, true);
    assert.equal(s.passport, 'MX');
    assert.deepEqual(s.watchList, ['FI']);
    assert.equal(s.trips.length, 1);
    assert.equal(s.answers.firstName, 'Sam');
    assert.deepEqual(s.answers.expiry, { month: 3, year: 2028 });
    assert.equal(s.answers.residencePermit, true);
    assert.deepEqual(s.checkLog, { day: '2026-12-10', codes: ['AA'] });
  });
});
