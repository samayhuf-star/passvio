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
  periodLabel: string;
  perPeriod: string | null;
  kind: 'subscription' | 'lifetime';
  best: boolean;
  packageTypes: string[];
  idHints: string[];
};

/** Dashboard packages should use these RevenueCat package types, or ids containing the hints. */
export const PLAN_CATALOG: CatalogPlan[] = [
  { id: 'yearly', name: 'Yearly', periodLabel: '1 year', perPeriod: 'year', kind: 'subscription', best: true, packageTypes: ['ANNUAL'], idHints: ['yearly', 'annual', '$rc_annual'] },
  { id: 'monthly', name: 'Monthly', periodLabel: '1 month', perPeriod: 'month', kind: 'subscription', best: false, packageTypes: ['MONTHLY'], idHints: ['monthly', '$rc_monthly'] },
  { id: 'weekly', name: 'Weekly', periodLabel: '1 week', perPeriod: 'week', kind: 'subscription', best: false, packageTypes: ['WEEKLY'], idHints: ['weekly', '$rc_weekly'] },
  { id: 'lifetime', name: 'Lifetime', periodLabel: 'lifetime', perPeriod: null, kind: 'lifetime', best: false, packageTypes: ['LIFETIME'], idHints: ['lifetime', '$rc_lifetime'] },
];

export const PAYWALL_SUBTITLE = 'Visa-free map, rule-change alerts, passport compare, and Trip Check.';

/** Shown in place of a price when the store package is missing or still loading. */
export const PRICE_PLACEHOLDER = '—';
export const PRICE_LOADING_NOTE = 'Loading price…';
export const PRICE_UNAVAILABLE_NOTE = 'Price unavailable right now';

export type DisplayPlan = {
  id: PlanId;
  name: string;
  price: string;
  priceAvailable: boolean;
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

/** RevenueCat entitlement that unlocks Passvio Pro. */
export const PRO_ENTITLEMENT_ID = 'pro';

/** RevenueCat offering identifiers. 'default' is shown after onboarding; 'upgrade' adds Lifetime for paying users. */
export type OfferingId = 'default' | 'upgrade';

type EntitlementLike = { isActive?: boolean; expirationDate?: string | null; productIdentifier?: string } | undefined;
type InfoLike = { entitlements?: { active?: Record<string, EntitlementLike> } } | null | undefined;

/** True when the "pro" entitlement is active. */
export function hasProEntitlement(info: InfoLike): boolean {
  return info?.entitlements?.active?.[PRO_ENTITLEMENT_ID]?.isActive === true;
}

/** Pro status, and whether it is a lifetime (non-expiring) purchase. */
export function proStatus(info: InfoLike): { isPro: boolean; isLifetime: boolean } {
  const pro = info?.entitlements?.active?.[PRO_ENTITLEMENT_ID];
  const isPro = pro?.isActive === true;
  const isLifetime = isPro && (pro?.expirationDate == null || /lifetime/i.test(pro?.productIdentifier ?? ''));
  return { isPro, isLifetime };
}

/** Plans each offering shows. Lifetime is only in the 'upgrade' offering, for people who already pay. */
export function plansForOffering<T extends { id: PlanId }>(plans: T[], offering: OfferingId): T[] {
  if (offering === 'upgrade') return plans;
  return plans.filter((plan) => plan.id !== 'lifetime');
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

function advertisedTrial(pkg: StorePackageLike | undefined, platform: StorePlatform, eligibility: IntroEligibility): TrialOffer {
  if (!pkg) return { trialDays: null, freeTrial: false };
  const intro = pkg.product.introPrice;
  if (!isFreeIntro(intro)) return { trialDays: null, freeTrial: false };
  // On iOS, only advertise a trial RevenueCat can confirm. Unknown eligibility must not claim a free trial.
  if (platform === 'ios' && eligibility !== 'eligible') return { trialDays: null, freeTrial: false };
  const days = freeTrialDays(intro);
  if (days == null) return { trialDays: null, freeTrial: true };
  return { trialDays: days, freeTrial: true };
}

function planNote(plan: CatalogPlan, price: string, trial: TrialOffer, priceAvailable: boolean, loading: boolean): string {
  if (loading) return PRICE_LOADING_NOTE;
  if (!priceAvailable) return PRICE_UNAVAILABLE_NOTE;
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
  loading?: boolean;
}): DisplayPlan {
  const loading = options.loading === true;
  const storePrice = pkg?.product.priceString?.trim() ?? '';
  const priceAvailable = !loading && !!pkg && storePrice !== '';
  const trial = priceAvailable ? advertisedTrial(pkg, options.platform, options.eligibility) : { trialDays: null, freeTrial: false };
  const price = priceAvailable ? storePrice : PRICE_PLACEHOLDER;
  return {
    id: plan.id,
    name: plan.name,
    price,
    priceAvailable,
    note: planNote(plan, price, trial, priceAvailable, loading),
    best: plan.best,
    kind: plan.kind,
    periodLabel: plan.periodLabel,
    perPeriod: plan.perPeriod,
    trialDays: trial.trialDays,
    freeTrial: trial.freeTrial,
    canPurchase: priceAvailable && options.purchasesEnabled && options.offeringsLoaded && !!pkg,
    cta: priceAvailable ? planCta(plan, trial) : 'Subscribe',
  };
}

export function buildPaywallPlans(packages: StorePackageLike[], options: {
  platform: StorePlatform;
  eligibilityByProductId: Record<string, IntroEligibility>;
  purchasesEnabled: boolean;
  offeringsLoaded: boolean;
  loading?: boolean;
}): DisplayPlan[] {
  return PLAN_CATALOG.map((plan) => {
    const pkg = findPackage(plan, packages);
    const eligibility = pkg ? options.eligibilityByProductId[pkg.product.identifier] ?? 'unknown' : 'unknown';
    return buildDisplayPlan(plan, pkg, { ...options, eligibility });
  });
}

export function paywallHeadline(plan: DisplayPlan): string {
  if (!plan.priceAvailable) return 'Passvio Pro';
  if (plan.trialDays === 7) return 'Try Passvio Pro free for 7 days';
  if (plan.trialDays != null) return `Try Passvio Pro free for ${plan.trialDays} days`;
  if (plan.freeTrial) return 'Try Passvio Pro free';
  return 'Passvio Pro';
}

export function planDisclosure(plan: DisplayPlan, account: string, options?: { loading?: boolean }): string {
  if (options?.loading) return PRICE_LOADING_NOTE;
  if (!plan.priceAvailable || !plan.price || plan.price === PRICE_PLACEHOLDER) return PRICE_UNAVAILABLE_NOTE;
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
