import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Platform } from 'react-native';
import { buildPaywallPlans, platformOf, storeAccountLabel, type DisplayPlan, type PlanId } from './plans';
import { listenForCustomerInfo, purchasePlan, refreshBilling, restoreUserPurchases, type PurchaseResult, type RestoreResult } from './purchases';

type BillingContextValue = {
  loading: boolean;
  purchasesEnabled: boolean;
  isPro: boolean;
  plans: DisplayPlan[];
  pricesError: string | null;
  accountLabel: string;
  purchase: (id: PlanId) => Promise<PurchaseResult>;
  restore: () => Promise<RestoreResult>;
};

function fallbackPlans(): DisplayPlan[] {
  return buildPaywallPlans([], {
    platform: platformOf(Platform.OS),
    eligibilityByProductId: {},
    purchasesEnabled: false,
    offeringsLoaded: false,
  });
}

const BillingContext = createContext<BillingContextValue | null>(null);

export function BillingProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [purchasesEnabled, setPurchasesEnabled] = useState(false);
  const [isPro, setIsPro] = useState(false);
  const [plans, setPlans] = useState<DisplayPlan[]>(fallbackPlans);
  const [pricesError, setPricesError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    refreshBilling().then((snapshot) => {
      if (!active) return;
      setPurchasesEnabled(snapshot.enabled);
      setIsPro(snapshot.isPro);
      setPlans(snapshot.plans);
      setPricesError(snapshot.pricesError);
      setLoading(false);
    });
    const stop = listenForCustomerInfo((pro) => {
      if (active) setIsPro(pro);
    });
    return () => {
      active = false;
      stop();
    };
  }, []);

  const purchase = useCallback(async (id: PlanId) => {
    const result = await purchasePlan(id);
    if (result.ok) setIsPro(result.isPro);
    return result;
  }, []);

  const restore = useCallback(async () => {
    const result = await restoreUserPurchases();
    if (result.ok) setIsPro(result.isPro);
    return result;
  }, []);

  const value = useMemo<BillingContextValue>(() => ({
    loading,
    purchasesEnabled,
    isPro,
    plans,
    pricesError,
    accountLabel: storeAccountLabel(platformOf(Platform.OS)),
    purchase,
    restore,
  }), [loading, purchasesEnabled, isPro, plans, pricesError, purchase, restore]);

  return <BillingContext.Provider value={value}>{children}</BillingContext.Provider>;
}

export function useBilling(): BillingContextValue {
  const value = useContext(BillingContext);
  if (!value) throw new Error('useBilling must be used within BillingProvider');
  return value;
}
