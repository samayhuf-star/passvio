export type PlanId = 'weekly' | 'monthly' | 'yearly' | 'lifetime';
export type StorePlatform = 'ios' | 'android' | 'web';
export type IntroEligibility = 'eligible' | 'ineligible' | 'unknown' | 'none';

export type StoreIntroPrice = {
  price: number;
  periodNumberOfUnits: number;
  periodUnit: string;
};

export type StorePackageLike = {
  identifier: string;
  packageType: string;
  product: {
    identifier: string;
    priceString: string;
    introPrice: StoreIntroPrice | null;
  };
};

type CatalogPlan = {
  id: PlanId;
  name: string;
  fallbackPrice: string;
  periodLabel: string;
  perPeriod: string | null;
  kind: 'subscription' | 'lifetime';
  best: boolean;
  packageTypes: string[];
  idHints: string[];
  defaultTrialDays: number | null;
};

/** Dashboard packages should use these RevenueCat package types, or ids containing the hints. */
export const PLAN_CATALOG: CatalogPlan[] = [
  { id: 'yearly', name: 'Yearly', fallbackPrice: '$29.99', periodLabel: '1 year', perPeriod: 'year', kind: 'subscription', best: true, packageTypes: ['ANNUAL'], idHints: ['yearly', 'annual', '$rc_annual'], defaultTrialDays: 7 },
  { id: 'monthly', name: 'Monthly', fallbackPrice: '$5.99', periodLabel: '1 month', perPeriod: 'month', kind: 'subscription', best: false, packageTypes: ['MONTHLY'], idHints: ['monthly', '$rc_monthly'], defaultTrialDays: 7 },
  { id: 'weekly', name: 'Weekly', fallbackPrice: '$2.99', periodLabel: '1 week', perPeriod: 'week', kind: 'subscription', best: false, packageTypes: ['WEEKLY'], idHints: ['weekly', '$rc_weekly'], defaultTrialDays: 7 },
  { id: 'lifetime', name: 'Lifetime', fallbackPrice: '$39.99', periodLabel: 'lifetime', perPeriod: null, kind: 'lifetime', best: false, packageTypes: ['LIFETIME'], idHints: ['lifetime', '$rc_lifetime'], defaultTrialDays: null },
];

export const PAYWALL_SUBTITLE = 'Visa-free map, rule-change alerts, passport compare, and Trip Check.';

export type DisplayPlan = {
  id: PlanId;
  name: string;
  price: string;
  note: string;
  best: boolean;
  kind: 'subscription' | 'lifetime';
  periodLabel: string;
  perPeriod: string | null;
  trialDays: number | null;
  freeTrial: boolean;
  canPurchase: boolean;
  cta: string;
};

export function platformOf(os: string): StorePlatform {
  if (os === 'ios' || os === 'android') return os;
  return 'web';
}

export function storeAccountLabel(platform: StorePlatform): string {
  if (platform === 'android') return 'Google Play account';
  if (platform === 'ios') return 'Apple ID account';
  return 'store account';
}

export function subscriptionManagementUrl(platform: StorePlatform): string {
  if (platform === 'android') return 'https://play.google.com/store/account/subscriptions';
  return 'https://apps.apple.com/account/subscriptions';
}

/** Active RevenueCat entitlement. Passvio only sells Pro, so any active entitlement unlocks it. Expected id: "pro". */
export function hasProEntitlement(info: { entitlements?: { active?: Record<string, { isActive?: boolean } | undefined> } } | null | undefined): boolean {
  const active = info?.entitlements?.active;
  if (!active) return false;
  return Object.values(active).some((entitlement) => entitlement?.isActive === true);
}

export function findPackage<T extends StorePackageLike>(plan: CatalogPlan, packages: T[]): T | undefined {
  const typed = packages.find((pkg) => plan.packageTypes.includes(pkg.packageType));
  if (typed) return typed;
  return packages.find((pkg) => {
    const haystack = `${pkg.identifier} ${pkg.product.identifier}`.toLowerCase();
    return plan.idHints.some((hint) => haystack.includes(hint));
  });
}

function freeTrialDays(intro: StoreIntroPrice | null | undefined): number | null {
  if (!intro || intro.price !== 0) return null;
  const count = intro.periodNumberOfUnits;
  if (!Number.isFinite(count) || count <= 0) return null;
  const unit = intro.periodUnit.toUpperCase();
  if (unit === 'DAY') return count;
  if (unit === 'WEEK') return count * 7;
  return null;
}

function isFreeIntro(intro: StoreIntroPrice | null | undefined): boolean {
  return !!intro && intro.price === 0;
}

type TrialOffer = { trialDays: number | null; freeTrial: boolean };

function advertisedTrial(plan: CatalogPlan, pkg: StorePackageLike | undefined, platform: StorePlatform, eligibility: IntroEligibility): TrialOffer {
  if (!pkg) {
    if (plan.defaultTrialDays == null) return { trialDays: null, freeTrial: false };
    return { trialDays: plan.defaultTrialDays, freeTrial: true };
  }
  const intro = pkg.product.introPrice;
  if (!isFreeIntro(intro)) return { trialDays: null, freeTrial: false };
  // On iOS, only advertise a trial RevenueCat can confirm. Unknown eligibility must not claim a free trial.
  if (platform === 'ios' && eligibility !== 'eligible') return { trialDays: null, freeTrial: false };
  const days = freeTrialDays(intro);
  if (days == null) return { trialDays: null, freeTrial: true };
  return { trialDays: days, freeTrial: true };
}

function planNote(plan: CatalogPlan, price: string, trial: TrialOffer): string {
  if (plan.kind === 'lifetime') return `One payment of ${price}. No renewal.`;
  if (trial.trialDays != null) return `${trial.trialDays} days free, then ${price} per ${plan.perPeriod}`;
  if (trial.freeTrial) return `Free trial, then ${price} per ${plan.perPeriod}`;
  return `${price} per ${plan.perPeriod}. Renews automatically`;
}

function planCta(plan: CatalogPlan, trial: TrialOffer): string {
  if (plan.kind === 'lifetime') return 'Buy lifetime access';
  if (trial.trialDays != null) return `Start ${trial.trialDays}-day free trial`;
  if (trial.freeTrial) return 'Start free trial';
  return 'Subscribe';
}

export function buildDisplayPlan(plan: CatalogPlan, pkg: StorePackageLike | undefined, options: {
  platform: StorePlatform;
  eligibility: IntroEligibility;
  purchasesEnabled: boolean;
  offeringsLoaded: boolean;
}): DisplayPlan {
  const trial = advertisedTrial(plan, pkg, options.platform, options.eligibility);
  const price = pkg?.product.priceString || plan.fallbackPrice;
  return {
    id: plan.id,
    name: plan.name,
    price,
    note: planNote(plan, price, trial),
    best: plan.best,
    kind: plan.kind,
    periodLabel: plan.periodLabel,
    perPeriod: plan.perPeriod,
    trialDays: trial.trialDays,
    freeTrial: trial.freeTrial,
    canPurchase: options.purchasesEnabled && options.offeringsLoaded && !!pkg,
    cta: planCta(plan, trial),
  };
}

export function buildPaywallPlans(packages: StorePackageLike[], options: {
  platform: StorePlatform;
  eligibilityByProductId: Record<string, IntroEligibility>;
  purchasesEnabled: boolean;
  offeringsLoaded: boolean;
}): DisplayPlan[] {
  return PLAN_CATALOG.map((plan) => {
    const pkg = findPackage(plan, packages);
    const eligibility = pkg ? options.eligibilityByProductId[pkg.product.identifier] ?? 'unknown' : 'unknown';
    return buildDisplayPlan(plan, pkg, { ...options, eligibility });
  });
}

export function paywallHeadline(plan: DisplayPlan): string {
  if (plan.trialDays === 7) return 'Try Passvio Pro free for 7 days';
  if (plan.trialDays != null) return `Try Passvio Pro free for ${plan.trialDays} days`;
  if (plan.freeTrial) return 'Try Passvio Pro free';
  return 'Passvio Pro';
}

export function planDisclosure(plan: DisplayPlan, account: string): string {
  if (plan.kind === 'lifetime') {
    return `Passvio Pro Lifetime. One-time purchase of ${plan.price}. This is not a subscription and does not automatically renew.`;
  }
  const pricePeriod = `${plan.price} per ${plan.perPeriod}`;
  const trial = plan.trialDays != null
    ? `${plan.trialDays}-day free trial, then ${pricePeriod}. `
    : plan.freeTrial
      ? `Free trial, then ${pricePeriod}. `
      : '';
  const renew = plan.freeTrial
    ? `After the trial, this ${plan.periodLabel} subscription renews automatically at ${pricePeriod} unless you cancel at least 24 hours before the trial ends. `
    : `This ${plan.periodLabel} subscription renews automatically at ${pricePeriod} unless you cancel at least 24 hours before the current period ends. `;
  const charge = plan.freeTrial
    ? `Payment is charged to your ${account} when the trial ends, and renewal is charged within 24 hours before the period ends. `
    : `Payment is charged to your ${account} at confirmation of purchase, and renewal is charged within 24 hours before the period ends. `;
  const forfeiture = plan.freeTrial ? ' Any unused part of the free trial is forfeited if you subscribe before it ends.' : '';
  return `Passvio Pro ${plan.name}. ${trial}${renew}${charge}Manage or cancel in your store account settings.${forfeiture}`;
}
