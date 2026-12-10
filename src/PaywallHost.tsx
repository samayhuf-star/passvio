import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native';
import type { PurchasesOffering } from 'react-native-purchases';
import RevenueCatUI from 'react-native-purchases-ui';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { useBilling } from './billing/BillingProvider';
import { hasProEntitlement } from './billing/plans';
import { getOffering } from './billing/purchases';
import { CLOSE_BUTTON_DELAY_MS, closePaywall, subscribePaywall, type PaywallRequest } from './paywallBus';
import { CustomPaywall } from './screens/CustomPaywall';
import { c } from './theme';

export { showPaywall } from './paywallBus';

type Loaded = { requestId: number; available: boolean; offering: PurchasesOffering | null };

/** Renders RevenueCat's own paywall full screen. Mount once, near the root. Open it with showPaywall(). */
export function PaywallHost() {
  const billing = useBilling();
  const [request, setRequest] = useState<PaywallRequest | null>(null);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [closeFor, setCloseFor] = useState<number | null>(null);
  const closing = useRef(false);

  useEffect(() => subscribePaywall(setRequest), []);

  useEffect(() => {
    if (!request) return;
    closing.current = false;
    let active = true;
    const timer = setTimeout(() => setCloseFor(request.id), CLOSE_BUTTON_DELAY_MS);
    getOffering(request.offering).then((result) => {
      if (active) setLoaded({ requestId: request.id, ...result });
    });
    return () => { active = false; clearTimeout(timer); };
  }, [request]);

  const close = useCallback(async (purchased?: boolean) => {
    if (closing.current) return;
    closing.current = true;
    const pro = await billing.refresh().catch(() => billing.isPro);
    closePaywall(purchased === true || pro);
  }, [billing]);

  const ready = !!request && loaded?.requestId === request.id;
  const showClose = !!request && closeFor === request.id;

  return (
    <Modal visible={!!request} animationType="slide" presentationStyle="fullScreen" onRequestClose={() => { if (showClose) void close(); }}>
      <SafeAreaProvider>
        <View style={{ flex: 1, backgroundColor: c.white }}>
          {!ready && <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={c.primary} /></View>}
          {ready && request && !loaded.available && (
            <SafeAreaView style={{ flex: 1 }}>
              <CustomPaywall offering={request.offering} onDone={(purchased) => void close(purchased)} />
            </SafeAreaView>
          )}
          {ready && loaded.available && (
            <RevenueCatUI.Paywall
              style={{ flex: 1 }}
              options={{ offering: loaded.offering, displayCloseButton: false }}
              onPurchaseCompleted={({ customerInfo }) => void close(hasProEntitlement(customerInfo))}
              onRestoreCompleted={({ customerInfo }) => { if (hasProEntitlement(customerInfo)) void close(true); }}
              onDismiss={() => void close()}
            />
          )}
          {ready && loaded.available && showClose && (
            <SafeAreaView edges={['top']} pointerEvents="box-none" style={{ position: 'absolute', top: 0, right: 0 }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} onPress={() => void close()}
                style={{ margin: 12, width: 32, height: 32, borderRadius: 16, backgroundColor: 'rgba(23,19,43,0.08)', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ color: c.sub2, fontSize: 15, fontWeight: '700' }}>✕</Text>
              </Pressable>
            </SafeAreaView>
          )}
        </View>
      </SafeAreaProvider>
    </Modal>
  );
}
