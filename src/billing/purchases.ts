import { Platform } from 'react-native';
import type { CustomerInfo, PurchasesOfferings, PurchasesPackage } from 'react-native-purchases';
import { getRevenueCatApiKey } from '../config';
import {
  buildPaywallPlans,
  findPackage,
  hasProEntitlement,
  PLAN_CATALOG,
  platformOf,
  type DisplayPlan,
  type IntroEligibility,
  type PlanId,
} from './plans';

type PurchasesStatic = typeof import('react-native-purchases').default;

export type PurchaseResult =
  | { ok: true; isPro: boolean }
  | { ok: false; reason: 'cancelled' | 'unavailable' | 'failed'; message?: string };

export type RestoreResult =
  | { ok: true; isPro: boolean }
  | { ok: false; reason: 'unavailable' | 'failed'; message?: string };

export type BillingSnapshot = {
  enabled: boolean;
  isPro: boolean;
  plans: DisplayPlan[];
  pricesError: string | null;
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

export async function refreshBilling(): Promise<BillingSnapshot> {
  if (!await configurePurchases()) {
    packagesByPlan.clear();
    return { enabled: false, isPro: false, pricesError: null, plans: fallbackPlans(false) };
  }
  const Purchases = await loadPurchases();
  if (!Purchases) {
    packagesByPlan.clear();
    return { enabled: false, isPro: false, pricesError: null, plans: fallbackPlans(false) };
  }
  const platform = platformOf(Platform.OS);
  try {
    const customerInfo = await Purchases.getCustomerInfo();
    const isPro = hasProEntitlement(customerInfo);
    try {
      const offerings = await Purchases.getOfferings();
      const storePackages = packagesFromOfferings(offerings);
      packagesByPlan.clear();
      for (const plan of PLAN_CATALOG) {
        const match = findPackage(plan, storePackages);
        if (match) packagesByPlan.set(plan.id, match);
      }
      const eligibilityByProductId = await loadEligibility(Purchases, storePackages);
      return {
        enabled: true,
        isPro,
        pricesError: null,
        plans: buildPaywallPlans(storePackages, {
          platform,
          eligibilityByProductId,
          purchasesEnabled: true,
          offeringsLoaded: true,
        }),
      };
    } catch {
      packagesByPlan.clear();
      return { enabled: true, isPro, pricesError: 'Live prices could not be loaded.', plans: fallbackPlans(true) };
    }
  } catch {
    packagesByPlan.clear();
    return { enabled: true, isPro: false, pricesError: 'Purchases could not be loaded.', plans: fallbackPlans(true) };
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

export function listenForCustomerInfo(listener: (isPro: boolean) => void): () => void {
  let active = true;
  let wrapped: ((info: CustomerInfo) => void) | null = null;
  let purchases: PurchasesStatic | null = null;
  void (async () => {
    if (!await configurePurchases() || !active) return;
    purchases = await loadPurchases();
    if (!purchases || !active) return;
    wrapped = (info: CustomerInfo) => listener(hasProEntitlement(info));
    purchases.addCustomerInfoUpdateListener(wrapped);
  })();
  return () => {
    active = false;
    if (purchases && wrapped) purchases.removeCustomerInfoUpdateListener(wrapped);
  };
}
