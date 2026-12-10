import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { tripVerdict, type StopInput } from './trip';

const stop = (code: string, rule: StopInput['rule']): StopInput => ({ code, name: code, rule, viaPassport: 'P1' });

describe('Trip Check verdict', () => {
  it('is ready when every stop is visa-free', () => {
    const v = tripVerdict([stop('A', 'free'), stop('B', 'free')]);
    assert.equal(v.verdict, 'ready');
    assert.equal(v.readyCount, 2);
    assert.equal(v.stops[0].status, 'ready');
  });

  it('needs action when any stop needs a visa step', () => {
    const v = tripVerdict([stop('A', 'free'), stop('B', 'arrival'), stop('C', 'visa')]);
    assert.equal(v.verdict, 'action');
    assert.equal(v.title, '1 ready, 2 need action');
    assert.equal(v.stops[1].status, 'action');
    assert.match(v.stops[2].advice, /Apply for a visa/);
  });

  it('asks to check when any stop is not yet verified, even if others need action', () => {
    const v = tripVerdict([stop('A', 'visa'), stop('B', 'unverified')]);
    assert.equal(v.verdict, 'check');
    assert.equal(v.unknownCount, 1);
    assert.equal(v.stops[1].status, 'unknown');
    assert.match(v.title, /not yet verified/);
  });

  it('flags a passport with under 6 months left at the trip date', () => {
    const v = tripVerdict([stop('A', 'free'), stop('B', 'free')], { tripDate: '2027-03-01', expiry: { month: 6, year: 2027 } });
    assert.equal(v.validityWarning, true);
    assert.equal(v.verdict, 'action');
    assert.match(v.detail, /less than 6 months/);
    const fine = tripVerdict([stop('A', 'free'), stop('B', 'free')], { tripDate: '2027-03-01', expiry: { month: 12, year: 2027 } });
    assert.equal(fine.verdict, 'ready');
  });
});
