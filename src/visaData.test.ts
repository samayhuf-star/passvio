import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { RuleRecord, VisaDataset } from './data';
import { SAMPLE_DATASET } from './data';
import { createVisaSource, listPassports, passportStats } from './visaData';

function rec(passport: string, destination: string, rule: RuleRecord['rule']): RuleRecord {
  return { passport, destination, rule, stayDays: rule === 'free' ? 90 : null, stay: rule, feeUsd: 0, fee: '', validity: '', sample: true };
}

const fixture: VisaDataset = {
  asOf: '2026-01-01',
  sample: true,
  passports: [
    { code: 'P1', name: 'One', bg: '', fg: '' },
    { code: 'P2', name: 'Two', bg: '', fg: '' },
    { code: 'P3', name: 'Three', bg: '', fg: '' },
  ],
  destinations: ['D1', 'D2', 'D3', 'D4'].map((code) => ({ code, name: code, region: 'Europe' as const, safety: '', health: '', border: '' })),
  rules: [
    rec('P1', 'D1', 'free'), rec('P1', 'D2', 'arrival'), rec('P1', 'D3', 'visa'), rec('P1', 'D4', 'unverified'),
    rec('P2', 'D1', 'free'), rec('P2', 'D2', 'free'), rec('P2', 'D3', 'free'), rec('P2', 'D4', 'visa'),
    rec('P3', 'D1', 'arrival'), rec('P3', 'D2', 'visa'), rec('P3', 'D3', 'visa'),
    // P3 > D4 is missing on purpose: it must read as not yet verified.
  ],
};

describe('passportStats', () => {
  const src = createVisaSource(fixture);

  it('counts open destinations as visa-free plus on arrival', () => {
    const s = src.passportStats('P1');
    assert.equal(s.openCount, 2);
    assert.equal(s.freeCount, 1);
    assert.equal(s.arrivalCount, 1);
    assert.equal(s.visaCount, 1);
    assert.equal(s.unverifiedCount, 1);
    assert.equal(s.total, 4);
  });

  it('ranks passports by open count, best first', () => {
    assert.equal(src.passportStats('P2').rank, 1);
    assert.equal(src.passportStats('P1').rank, 2);
    assert.equal(src.passportStats('P3').rank, 3);
    assert.equal(src.passportStats('P1').rankedOutOf, 3);
  });

  it('gives tied passports the same rank', () => {
    const tied = createVisaSource({ ...fixture, rules: [...fixture.rules.filter((r) => r.passport !== 'P3'),
      rec('P3', 'D1', 'free'), rec('P3', 'D2', 'arrival')] });
    assert.equal(tied.passportStats('P1').rank, 2);
    assert.equal(tied.passportStats('P3').rank, 2);
  });

  it('never returns a rule for an unverified or missing record', () => {
    assert.deepEqual(src.getRule('P1', 'D4'), { verified: false, passport: 'P1', destination: 'D4' });
    assert.equal(src.getRule('P3', 'D4').verified, false);
    const row = src.listDestinations('P3').find((d) => d.code === 'D4')!;
    assert.equal('rule' in row.entry, false);
  });

  it('reports the dataset date', () => {
    assert.deepEqual(src.dataAsOf(), { date: '2026-01-01', sample: true });
  });
});

describe('bundled sample data', () => {
  it('computes a rank for every passport, with no placeholder values', () => {
    for (const p of listPassports()) {
      const s = passportStats(p.code);
      assert.ok(s.rank >= 1 && s.rank <= s.rankedOutOf, p.code);
      assert.equal(s.openCount + s.visaCount + s.unverifiedCount, s.total);
    }
  });

  it('marks the dataset as sample data', () => {
    assert.equal(SAMPLE_DATASET.sample, true);
  });
});
