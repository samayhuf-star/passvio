import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { buildPaywallPlans, platformOf, storeAccountLabel, type DisplayPlan, type PlanId } from './plans';
import { listenForCustomerInfo, purchasePlan, refreshBilling, restoreUserPurchases, type PriceStatus, type PurchaseResult, type RestoreResult } from './purchases';

export type PriceLoadState = 'loading' | PriceStatus;

type BillingContextValue = {
  loading: boolean;
  priceStatus: PriceLoadState;
  purchasesEnabled: boolean;
  isPro: boolean;
  /** Pro bought as a one-time lifetime purchase. */
  isLifetime: boolean;
  plans: DisplayPlan[];
  pricesError: string | null;
  accountLabel: string;
  purchase: (id: PlanId) => Promise<PurchaseResult>;
  restore: () => Promise<RestoreResult>;
  /** Re-read customer info and prices, e.g. after the RevenueCat paywall closes. */
  refresh: () => Promise<boolean>;
};

function placeholderPlans(loading: boolean): DisplayPlan[] {
  return buildPaywallPlans([], {
    platform: platformOf(Platform.OS),
    eligibilityByProductId: {},
    purchasesEnabled: false,
    offeringsLoaded: false,
    loading,
  });
}

const BillingContext = createContext<BillingContextValue | null>(null);

export function BillingProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [priceStatus, setPriceStatus] = useState<PriceLoadState>('loading');
  const [purchasesEnabled, setPurchasesEnabled] = useState(false);
  const [isPro, setIsPro] = useState(false);
  const [isLifetime, setIsLifetime] = useState(false);
  const [plans, setPlans] = useState<DisplayPlan[]>(() => placeholderPlans(true));
  const [pricesError, setPricesError] = useState<string | null>(null);
  const isProRef = useRef(false);

  const apply = useCallback((snapshot: Awaited<ReturnType<typeof refreshBilling>>) => {
    setPurchasesEnabled(snapshot.enabled);
    setIsPro(snapshot.isPro);
    isProRef.current = snapshot.isPro;
    setIsLifetime(snapshot.isLifetime);
    setPlans(snapshot.plans);
    setPricesError(snapshot.pricesError);
    setPriceStatus(snapshot.priceStatus);
    setLoading(false);
  }, []);

  useEffect(() => {
    let active = true;
    refreshBilling().then((snapshot) => {
      if (active) apply(snapshot);
    }).catch(() => {
      if (!active) return;
      setPlans(placeholderPlans(false));
      setPricesError("Couldn't load prices from the store");
      setPriceStatus('unavailable');
      setLoading(false);
    });
    const stop = listenForCustomerInfo((status) => {
      if (!active) return;
      setIsPro(status.isPro);
      isProRef.current = status.isPro;
      setIsLifetime(status.isLifetime);
    });
    return () => {
      active = false;
      stop();
    };
  }, [apply]);

  const refresh = useCallback(async () => {
    setLoading(true);
    setPriceStatus('loading');
    setPlans(placeholderPlans(true));
    try {
      const snapshot = await refreshBilling();
      apply(snapshot);
      return snapshot.isPro;
    } catch {
      setPlans(placeholderPlans(false));
      setPricesError("Couldn't load prices from the store");
      setPriceStatus('unavailable');
      setLoading(false);
      return isProRef.current;
    }
  }, [apply]);

  const purchase = useCallback(async (id: PlanId) => {
    const result = await purchasePlan(id);
    if (result.ok) {
      setIsPro(result.isPro);
      isProRef.current = result.isPro;
    }
    return result;
  }, []);

  const restore = useCallback(async () => {
    const result = await restoreUserPurchases();
    if (result.ok) {
      setIsPro(result.isPro);
      isProRef.current = result.isPro;
    }
    return result;
  }, []);

  const value = useMemo<BillingContextValue>(() => ({
    loading,
    priceStatus,
    purchasesEnabled,
    isPro,
    isLifetime,
    plans,
    pricesError,
    accountLabel: storeAccountLabel(platformOf(Platform.OS)),
    purchase,
    restore,
    refresh,
  }), [loading, priceStatus, purchasesEnabled, isPro, isLifetime, plans, pricesError, purchase, restore, refresh]);

  return <BillingContext.Provider value={value}>{children}</BillingContext.Provider>;
}

export function useBilling(): BillingContextValue {
  const value = useContext(BillingContext);
  if (!value) throw new Error('useBilling must be used within BillingProvider');
  return value;
}
