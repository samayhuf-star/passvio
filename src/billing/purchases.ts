import { Platform } from 'react-native';
import type { CustomerInfo, PurchasesOffering, PurchasesOfferings, PurchasesPackage } from 'react-native-purchases';
import { getRevenueCatApiKey } from '../config';
import {
  buildPaywallPlans,
  findPackage,
  hasProEntitlement,
  PLAN_CATALOG,
  platformOf,
  proStatus,
  type DisplayPlan,
  type IntroEligibility,
  type OfferingId,
  type PlanId,
} from './plans';

type PurchasesStatic = typeof import('react-native-purchases').default;

export type PurchaseResult =
  | { ok: true; isPro: boolean }
  | { ok: false; reason: 'cancelled' | 'unavailable' | 'failed'; message?: string };

export type RestoreResult =
  | { ok: true; isPro: boolean }
  | { ok: false; reason: 'unavailable' | 'failed'; message?: string };

export type PriceStatus = 'ready' | 'unavailable';

export type BillingSnapshot = {
  enabled: boolean;
  isPro: boolean;
  isLifetime: boolean;
  plans: DisplayPlan[];
  pricesError: string | null;
  priceStatus: PriceStatus;
};

const packagesByPlan = new Map<PlanId, PurchasesPackage>();
let configured = false;
let purchasesDisabled = false;
let purchasesModule: Promise<PurchasesStatic | null> | null = null;
let configureTask: Promise<boolean> | null = null;

function loadPurchases(): Promise<PurchasesStatic | null> {
  if (!purchasesModule) {
    purchasesModule = import('react-native-purchases')
      .then((mod) => (typeof mod.default?.configure === 'function' ? mod.default : null))
      .catch(() => null);
  }
  return purchasesModule;
}

export function configurePurchases(): Promise<boolean> {
  if (configured) return Promise.resolve(true);
  if (purchasesDisabled) return Promise.resolve(false);
  if (configureTask) return configureTask;
  configureTask = (async () => {
    const apiKey = getRevenueCatApiKey();
    if (!apiKey) {
      purchasesDisabled = true;
      return false;
    }
    const Purchases = await loadPurchases();
    if (!Purchases) {
      purchasesDisabled = true;
      return false;
    }
    try {
      Purchases.setLogLevel(__DEV__ ? Purchases.LOG_LEVEL.DEBUG : Purchases.LOG_LEVEL.INFO);
      Purchases.configure({ apiKey });
      configured = true;
      return true;
    } catch (error) {
      const message = error instanceof Error ? error.message : '';
      if (/already/i.test(message)) {
        configured = true;
        return true;
      }
      purchasesDisabled = true;
      return false;
    }
  })();
  return configureTask;
}

function packagesFromOfferings(offerings: PurchasesOfferings): PurchasesPackage[] {
  const current = offerings.current?.availablePackages ?? [];
  const rest = Object.values(offerings.all).flatMap((offering) => offering.availablePackages);
  return [...current, ...rest];
}

async function loadEligibility(Purchases: PurchasesStatic, packages: PurchasesPackage[]): Promise<Record<string, IntroEligibility>> {
  if (Platform.OS !== 'ios' || packages.length === 0) return {};
  try {
    const ids = packages.map((pkg) => pkg.product.identifier);
    const result = await Purchases.checkTrialOrIntroductoryPriceEligibility(ids);
    const eligibility: Record<string, IntroEligibility> = {};
    for (const id of ids) {
      const status = result[id]?.status;
      const codes = Purchases.INTRO_ELIGIBILITY_STATUS;
      if (status === codes.INTRO_ELIGIBILITY_STATUS_ELIGIBLE) eligibility[id] = 'eligible';
      else if (status === codes.INTRO_ELIGIBILITY_STATUS_INELIGIBLE) eligibility[id] = 'ineligible';
      else if (status === codes.INTRO_ELIGIBILITY_STATUS_NO_INTRO_OFFER_EXISTS) eligibility[id] = 'none';
      else eligibility[id] = 'unknown';
    }
    return eligibility;
  } catch {
    return {};
  }
}

function fallbackPlans(enabled: boolean): DisplayPlan[] {
  return buildPaywallPlans([], {
    platform: platformOf(Platform.OS),
    eligibilityByProductId: {},
    purchasesEnabled: enabled,
    offeringsLoaded: false,
  });
}

function priceStatusFor(plans: DisplayPlan[]): PriceStatus {
  return plans.some((plan) => plan.priceAvailable) ? 'ready' : 'unavailable';
}

export async function refreshBilling(): Promise<BillingSnapshot> {
  if (!await configurePurchases()) {
    packagesByPlan.clear();
    const plans = fallbackPlans(false);
    return { enabled: false, isPro: false, isLifetime: false, pricesError: null, priceStatus: 'unavailable', plans };
  }
  const Purchases = await loadPurchases();
  if (!Purchases) {
    packagesByPlan.clear();
    const plans = fallbackPlans(false);
    return { enabled: false, isPro: false, isLifetime: false, pricesError: null, priceStatus: 'unavailable', plans };
  }
  const platform = platformOf(Platform.OS);
  try {
    const customerInfo = await Purchases.getCustomerInfo();
    const { isPro, isLifetime } = proStatus(customerInfo);
    try {
      const offerings = await Purchases.getOfferings();
      const storePackages = packagesFromOfferings(offerings);
      packagesByPlan.clear();
      for (const plan of PLAN_CATALOG) {
        const match = findPackage(plan, storePackages);
        if (match) packagesByPlan.set(plan.id, match);
      }
      const eligibilityByProductId = await loadEligibility(Purchases, storePackages);
      const plans = buildPaywallPlans(storePackages, {
        platform,
        eligibilityByProductId,
        purchasesEnabled: true,
        offeringsLoaded: true,
      });
      const priceStatus = priceStatusFor(plans);
      return {
        enabled: true,
        isPro,
        isLifetime,
        pricesError: priceStatus === 'ready' ? null : "Couldn't load prices from the store",
        priceStatus,
        plans,
      };
    } catch {
      packagesByPlan.clear();
      return {
        enabled: true,
        isPro,
        isLifetime,
        pricesError: "Couldn't load prices from the store",
        priceStatus: 'unavailable',
        plans: fallbackPlans(true),
      };
    }
  } catch {
    packagesByPlan.clear();
    return {
      enabled: true,
      isPro: false,
      isLifetime: false,
      pricesError: "Couldn't load prices from the store",
      priceStatus: 'unavailable',
      plans: fallbackPlans(true),
    };
  }
}

function isUserCancelled(error: unknown): boolean {
  if (!error || typeof error !== 'object' || !('userCancelled' in error)) return false;
  return (error as { userCancelled?: boolean | null }).userCancelled === true;
}

export async function purchasePlan(id: PlanId): Promise<PurchaseResult> {
  if (!await configurePurchases()) return { ok: false, reason: 'unavailable', message: 'Purchases are not available in this build.' };
  const pkg = packagesByPlan.get(id);
  const Purchases = await loadPurchases();
  if (!pkg || !Purchases) return { ok: false, reason: 'unavailable', message: 'This plan is not available right now.' };
  try {
    const { customerInfo } = await Purchases.purchasePackage(pkg);
    return { ok: true, isPro: hasProEntitlement(customerInfo) };
  } catch (error) {
    if (isUserCancelled(error)) return { ok: false, reason: 'cancelled' };
    return { ok: false, reason: 'failed', message: 'Purchase could not be completed. Please try again.' };
  }
}

export async function restoreUserPurchases(): Promise<RestoreResult> {
  if (!await configurePurchases()) return { ok: false, reason: 'unavailable', message: 'Purchases are not available in this build.' };
  const Purchases = await loadPurchases();
  if (!Purchases) return { ok: false, reason: 'unavailable', message: 'Purchases are not available in this build.' };
  try {
    const customerInfo: CustomerInfo = await Purchases.restorePurchases();
    return { ok: true, isPro: hasProEntitlement(customerInfo) };
  } catch {
    return { ok: false, reason: 'failed', message: 'Could not restore purchases. Please try again.' };
  }
}

/**
 * The RevenueCat offering to hand to the paywall. Returns null when purchases are off.
 * 'default' falls back to the dashboard's current offering when no offering has that id.
 */
export async function getOffering(id: OfferingId): Promise<{ available: boolean; offering: PurchasesOffering | null }> {
  if (!await configurePurchases()) return { available: false, offering: null };
  const Purchases = await loadPurchases();
  if (!Purchases) return { available: false, offering: null };
  try {
    const offerings = await Purchases.getOfferings();
    const match = offerings.all[id] ?? (id === 'default' ? offerings.current : null);
    return { available: true, offering: match ?? null };
  } catch {
    return { available: true, offering: null };
  }
}

export function listenForCustomerInfo(listener: (status: { isPro: boolean; isLifetime: boolean }) => void): () => void {
  let active = true;
  let wrapped: ((info: CustomerInfo) => void) | null = null;
  let purchases: PurchasesStatic | null = null;
  void (async () => {
    if (!await configurePurchases() || !active) return;
    purchases = await loadPurchases();
    if (!purchases || !active) return;
    wrapped = (info: CustomerInfo) => listener(proStatus(info));
    purchases.addCustomerInfoUpdateListener(wrapped);
  })();
  return () => {
    active = false;
    if (purchases && wrapped) purchases.removeCustomerInfoUpdateListener(wrapped);
  };
}
