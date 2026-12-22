import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildPaywallPlans,
  hasProEntitlement,
  PAYWALL_SUBTITLE,
  paywallHeadline,
  planDisclosure,
  plansForOffering,
  PRICE_LOADING_NOTE,
  PRICE_PLACEHOLDER,
  PRICE_UNAVAILABLE_NOTE,
  proStatus,
  type StorePackageLike,
} from './plans';

const fallbackOptions = {
  platform: 'ios' as const,
  eligibilityByProductId: {},
  purchasesEnabled: false,
  offeringsLoaded: false,
};

function pkg(partial: {
  identifier: string;
  packageType: string;
  productId: string;
  priceString: string;
  intro?: { price: number; periodNumberOfUnits: number; periodUnit: string } | null;
}): StorePackageLike {
  return {
    identifier: partial.identifier,
    packageType: partial.packageType,
    product: {
      identifier: partial.productId,
      priceString: partial.priceString,
      introPrice: partial.intro ?? null,
    },
  };
}

const sevenDay = { price: 0, periodNumberOfUnits: 7, periodUnit: 'DAY' };

const storePackages = [
  pkg({ identifier: '$rc_weekly', packageType: 'WEEKLY', productId: 'passvio_weekly', priceString: '€2.99', intro: sevenDay }),
  pkg({ identifier: '$rc_monthly', packageType: 'MONTHLY', productId: 'passvio_monthly', priceString: '€5.99', intro: sevenDay }),
  pkg({ identifier: '$rc_annual', packageType: 'ANNUAL', productId: 'passvio_yearly', priceString: '€29.99', intro: sevenDay }),
  pkg({ identifier: 'custom_lifetime', packageType: 'CUSTOM', productId: 'passvio_lifetime', priceString: '€39.99' }),
];

function assertNoProhibitedClaims(text: string) {
  assert.doesNotMatch(text, /\bAI\b|artificial intelligence|medical advice|diagnos/i);
}

function assertNoFabricatedPrice(text: string) {
  assert.doesNotMatch(text, /\$29\.99|\$5\.99|\$2\.99|\$39\.99|7-day free trial|7 days free/);
}

describe('paywall without store packages', () => {
  const plans = buildPaywallPlans([], fallbackOptions);

  it('lists yearly, monthly, weekly, and lifetime with a placeholder price and no trial', () => {
    assert.deepEqual(plans.map((plan) => plan.id), ['yearly', 'monthly', 'weekly', 'lifetime']);
    assert.deepEqual(plans.map((plan) => plan.price), [PRICE_PLACEHOLDER, PRICE_PLACEHOLDER, PRICE_PLACEHOLDER, PRICE_PLACEHOLDER]);
    assert.equal(plans.every((plan) => plan.priceAvailable === false), true);
    assert.equal(plans.every((plan) => plan.freeTrial === false && plan.trialDays == null), true);
    assert.equal(plans[0].best, true);
    assert.equal(plans[0].canPurchase, false);
    assert.equal(plans[0].note, PRICE_UNAVAILABLE_NOTE);
    assert.equal(plans[3].note, PRICE_UNAVAILABLE_NOTE);
    assert.equal(paywallHeadline(plans[2]), 'Passvio Pro');
  });

  it('shows a loading note instead of a price while offerings are fetching', () => {
    const loadingPlans = buildPaywallPlans([], { ...fallbackOptions, loading: true });
    assert.equal(loadingPlans.every((plan) => plan.price === PRICE_PLACEHOLDER && plan.priceAvailable === false), true);
    assert.equal(loadingPlans[0].note, PRICE_LOADING_NOTE);
    assert.equal(planDisclosure(loadingPlans[0], 'Apple ID account', { loading: true }), PRICE_LOADING_NOTE);
  });
});

describe('store offerings', () => {
  it('uses localized store prices and keeps the 7-day trial when the customer is eligible', () => {
    const plans = buildPaywallPlans(storePackages, {
      platform: 'ios',
      eligibilityByProductId: {
        passvio_weekly: 'eligible',
        passvio_monthly: 'eligible',
        passvio_yearly: 'eligible',
      },
      purchasesEnabled: true,
      offeringsLoaded: true,
    });
    assert.deepEqual(plans.map((plan) => plan.price), ['€29.99', '€5.99', '€2.99', '€39.99']);
    assert.equal(plans.every((plan) => plan.priceAvailable), true);
    assert.equal(plans[2].note, '7 days free, then €2.99 per week');
    assert.equal(plans[2].canPurchase, true);
    assert.equal(plans[3].note, 'One payment of €39.99. No renewal.');
    assert.equal(plans.every((plan) => plan.canPurchase), true);
  });

  it('does not advertise a trial on iOS when eligibility is unknown or the customer is ineligible', () => {
    const plans = buildPaywallPlans(storePackages, {
      platform: 'ios',
      eligibilityByProductId: { passvio_weekly: 'ineligible', passvio_monthly: 'unknown' },
      purchasesEnabled: true,
      offeringsLoaded: true,
    });
    assert.equal(plans[2].freeTrial, false);
    assert.equal(plans[2].note, '€2.99 per week. Renews automatically');
    assert.equal(plans[2].cta, 'Subscribe');
    assert.equal(plans[1].freeTrial, false);
    assert.equal(paywallHeadline(plans[2]), 'Passvio Pro');
  });

  it('keeps the store trial on Android, where introductory eligibility is not available', () => {
    const plans = buildPaywallPlans(storePackages, {
      platform: 'android',
      eligibilityByProductId: {},
      purchasesEnabled: true,
      offeringsLoaded: true,
    });
    assert.equal(plans[2].note, '7 days free, then €2.99 per week');
  });

  it('describes a store trial that is not 7 days without calling it a 7-day trial', () => {
    const plans = buildPaywallPlans([
      pkg({
        identifier: '$rc_weekly',
        packageType: 'WEEKLY',
        productId: 'passvio_weekly',
        priceString: '$2.99',
        intro: { price: 0, periodNumberOfUnits: 3, periodUnit: 'DAY' },
      }),
    ], {
      platform: 'ios',
      eligibilityByProductId: { passvio_weekly: 'eligible' },
      purchasesEnabled: true,
      offeringsLoaded: true,
    });
    const weekly = plans.find((plan) => plan.id === 'weekly')!;
    assert.equal(weekly.note, '3 days free, then $2.99 per week');
    assert.equal(weekly.cta, 'Start 3-day free trial');
    assert.equal(paywallHeadline(weekly), 'Try Passvio Pro free for 3 days');
    assert.doesNotMatch(weekly.note, /7 days/);
  });

  it('treats a one-week free intro as a 7-day trial and ignores a paid intro', () => {
    const plans = buildPaywallPlans([
      pkg({
        identifier: '$rc_monthly',
        packageType: 'MONTHLY',
        productId: 'passvio_monthly',
        priceString: '$5.99',
        intro: { price: 0, periodNumberOfUnits: 1, periodUnit: 'WEEK' },
      }),
      pkg({
        identifier: '$rc_annual',
        packageType: 'ANNUAL',
        productId: 'passvio_yearly',
        priceString: '$29.99',
        intro: { price: 0.99, periodNumberOfUnits: 7, periodUnit: 'DAY' },
      }),
    ], {
      platform: 'android',
      eligibilityByProductId: {},
      purchasesEnabled: true,
      offeringsLoaded: true,
    });
    assert.equal(plans.find((plan) => plan.id === 'monthly')!.trialDays, 7);
    assert.equal(plans.find((plan) => plan.id === 'yearly')!.freeTrial, false);
  });

  it('matches a package by type before a custom id, and does not let yearly take monthly', () => {
    const plans = buildPaywallPlans([
      pkg({ identifier: 'annual_bonus', packageType: 'CUSTOM', productId: 'passvio_yearly_bonus', priceString: '$19.99', intro: sevenDay }),
      pkg({ identifier: '$rc_annual', packageType: 'ANNUAL', productId: 'passvio_yearly', priceString: '$29.99', intro: sevenDay }),
      pkg({ identifier: '$rc_monthly', packageType: 'MONTHLY', productId: 'passvio_monthly', priceString: '$5.99', intro: sevenDay }),
    ], {
      platform: 'android',
      eligibilityByProductId: {},
      purchasesEnabled: true,
      offeringsLoaded: true,
    });
    assert.equal(plans.find((plan) => plan.id === 'yearly')!.price, '$29.99');
    assert.equal(plans.find((plan) => plan.id === 'monthly')!.price, '$5.99');
  });

  it('marks a missing package as unpriced without inventing a fallback price', () => {
    const plans = buildPaywallPlans([
      pkg({ identifier: '$rc_annual', packageType: 'ANNUAL', productId: 'passvio_yearly', priceString: '$29.99', intro: sevenDay }),
    ], {
      platform: 'ios',
      eligibilityByProductId: { passvio_yearly: 'eligible' },
      purchasesEnabled: true,
      offeringsLoaded: true,
    });
    const yearly = plans.find((plan) => plan.id === 'yearly')!;
    const monthly = plans.find((plan) => plan.id === 'monthly')!;
    assert.equal(yearly.priceAvailable, true);
    assert.equal(yearly.price, '$29.99');
    assert.equal(monthly.priceAvailable, false);
    assert.equal(monthly.price, PRICE_PLACEHOLDER);
    assert.equal(monthly.note, PRICE_UNAVAILABLE_NOTE);
    assert.equal(monthly.canPurchase, false);
    assert.equal(monthly.freeTrial, false);
  });
});

describe('Apple review disclosures', () => {
  const [yearly, , , lifetime] = buildPaywallPlans(storePackages, {
    platform: 'ios',
    eligibilityByProductId: {
      passvio_weekly: 'eligible',
      passvio_monthly: 'eligible',
      passvio_yearly: 'eligible',
    },
    purchasesEnabled: true,
    offeringsLoaded: true,
  });
  const [fallbackYearly, , , fallbackLifetime] = buildPaywallPlans([], fallbackOptions);

  it('states the term, price, auto-renewal, and trial forfeiture for a subscription', () => {
    const text = planDisclosure(yearly, 'Apple ID account');
    assert.match(text, /Passvio Pro Yearly/);
    assert.match(text, /1 year/);
    assert.match(text, /€29\.99 per year/);
    assert.match(text, /7-day free trial/);
    assert.match(text, /renews automatically/);
    assert.match(text, /at least 24 hours/);
    assert.match(text, /Apple ID account/);
    assert.match(text, /forfeited/);
    assertNoProhibitedClaims(text);
  });

  it('states that lifetime access is a one-time purchase', () => {
    const text = planDisclosure(lifetime, 'Apple ID account');
    assert.match(text, /€39\.99/);
    assert.match(text, /does not automatically renew/);
    assert.doesNotMatch(text, /free trial/);
  });

  it('never fabricates a price or trial when the store package is missing', () => {
    const yearlyText = planDisclosure(fallbackYearly, 'Apple ID account');
    const lifetimeText = planDisclosure(fallbackLifetime, 'Apple ID account');
    assert.equal(yearlyText, PRICE_UNAVAILABLE_NOTE);
    assert.equal(lifetimeText, PRICE_UNAVAILABLE_NOTE);
    assertNoFabricatedPrice(yearlyText);
    assertNoFabricatedPrice(lifetimeText);
    assert.equal(planDisclosure(fallbackYearly, 'Apple ID account', { loading: true }), PRICE_LOADING_NOTE);
  });

  it('names the Google Play account on Android', () => {
    assert.match(planDisclosure(yearly, 'Google Play account'), /Google Play account/);
  });

  it('keeps the paywall subtitle to passport rules', () => {
    assertNoProhibitedClaims(PAYWALL_SUBTITLE);
    assert.match(PAYWALL_SUBTITLE, /Visa-free map/);
  });
});

describe('hasProEntitlement', () => {
  it('is true only when an entitlement is active', () => {
    assert.equal(hasProEntitlement(null), false);
    assert.equal(hasProEntitlement({ entitlements: { active: {} } }), false);
    assert.equal(hasProEntitlement({ entitlements: { active: { pro: { isActive: false } } } }), false);
    assert.equal(hasProEntitlement({ entitlements: { active: { pro: { isActive: true } } } }), true);
  });
});

describe('entitlement "pro"', () => {
  it('ignores entitlements other than pro', () => {
    assert.equal(hasProEntitlement({ entitlements: { active: { other: { isActive: true } } } }), false);
  });

  it('tells a lifetime purchase from a subscription', () => {
    assert.deepEqual(proStatus({ entitlements: { active: { pro: { isActive: true, expirationDate: '2027-01-01T00:00:00Z', productIdentifier: 'passvio_yearly' } } } }), { isPro: true, isLifetime: false });
    assert.deepEqual(proStatus({ entitlements: { active: { pro: { isActive: true, expirationDate: null, productIdentifier: 'passvio_lifetime' } } } }), { isPro: true, isLifetime: true });
    assert.deepEqual(proStatus(null), { isPro: false, isLifetime: false });
  });
});

describe('offerings', () => {
  const plans = buildPaywallPlans([], fallbackOptions);

  it('the default offering has weekly, monthly and yearly but no lifetime', () => {
    assert.deepEqual(plansForOffering(plans, 'default').map((p) => p.id), ['yearly', 'monthly', 'weekly']);
  });

  it('the upgrade offering adds lifetime without a fabricated price', () => {
    const upgrade = plansForOffering(plans, 'upgrade');
    assert.equal(upgrade.find((p) => p.id === 'lifetime')?.price, PRICE_PLACEHOLDER);
    assert.equal(upgrade.find((p) => p.id === 'lifetime')?.priceAvailable, false);
  });
});
