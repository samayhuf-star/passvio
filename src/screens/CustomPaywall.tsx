import React, { useRef, useState } from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useBilling } from '../billing/BillingProvider';
import { PAYWALL_SUBTITLE, paywallHeadline, planDisclosure, plansForOffering, type OfferingId, type PlanId } from '../billing/plans';
import { getPrivacyPolicyUrl, getTermsOfUseUrl } from '../config';
import { c } from '../theme';
import { Btn, s } from '../ui';

/**
 * Our own paywall. Used only where RevenueCat's paywall cannot run: the web preview,
 * and native builds without a RevenueCat key (it then shows that purchases are unavailable).
 */
export function CustomPaywall({ offering, onDone }: { offering: OfferingId; onDone: (purchased: boolean) => void }) {
  const billing = useBilling();
  const plans = plansForOffering(billing.plans, offering);
  const [planId, setPlanId] = useState<PlanId>(offering === 'upgrade' ? 'lifetime' : 'yearly');
  const [busy, setBusy] = useState<'purchase' | 'restore' | 'retry' | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const done = useRef(false);
  const selected = plans.find((plan) => plan.id === planId) ?? plans[0];
  const loading = billing.loading || billing.priceStatus === 'loading';
  const unconfigured = !loading && !billing.purchasesEnabled;
  const unavailable = !loading && billing.purchasesEnabled && billing.priceStatus === 'unavailable';
  const partial = !loading && billing.purchasesEnabled && plans.some((plan) => plan.priceAvailable) && plans.some((plan) => !plan.priceAvailable);
  const showRetry = unavailable || partial;

  function finish(purchased: boolean) {
    if (done.current) return;
    done.current = true;
    onDone(purchased);
  }

  async function restore() {
    if (busy) return;
    setBusy('restore');
    setMessage(null);
    const result = await billing.restore();
    setBusy(null);
    if (!result.ok) return setMessage(result.message ?? 'Could not restore purchases.');
    if (result.isPro) finish(true);
    else setMessage('No active purchases to restore.');
  }

  async function retry() {
    if (busy) return;
    setBusy('retry');
    setMessage(null);
    await billing.refresh().catch(() => undefined);
    setBusy(null);
  }

  async function buy() {
    if (busy || !selected?.canPurchase) return;
    setBusy('purchase');
    setMessage(null);
    const result = await billing.purchase(selected.id);
    setBusy(null);
    if (!result.ok) {
      if (result.reason !== 'cancelled') setMessage(result.message ?? 'Purchase could not be completed.');
      return;
    }
    if (result.isPro) finish(true);
    else setMessage('Purchase completed, but Passvio Pro is not active yet.');
  }

  function openLegal(url: string) {
    Linking.openURL(url).catch(() => setMessage('Could not open that link.'));
  }

  const cta = unconfigured
    ? 'Purchases unavailable'
    : loading
      ? 'Loading prices…'
      : unavailable || !selected?.canPurchase
        ? 'Unavailable'
        : busy === 'purchase'
          ? 'Working…'
          : selected.cta;

  return (
    <View style={{ flex: 1, backgroundColor: c.white, paddingHorizontal: 20, paddingBottom: 12 }}>
      <View style={[s.row, { justifyContent: 'space-between', height: 44 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Restore Purchases" onPress={restore} style={{ height: 44, justifyContent: 'center', flexShrink: 1 }}>
          <Text numberOfLines={1} style={{ color: c.primary, fontWeight: '600', fontSize: 16 }}>{busy === 'restore' ? 'Restoring…' : 'Restore Purchases'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel="Close" onPress={() => finish(billing.isPro)} style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c.ground, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ color: c.sub, fontSize: 16, fontWeight: '700' }}>✕</Text>
        </Pressable>
      </View>
      <Text style={[s.h1, { marginTop: 8 }]}>{offering === 'upgrade' ? 'Change plan or go Lifetime' : selected ? paywallHeadline(selected) : 'Passvio Pro'}</Text>
      <Text style={[s.body, { marginTop: 6, marginBottom: 16 }]}>{PAYWALL_SUBTITLE}</Text>
      <ScrollView style={{ flex: 1 }}>
        {plans.map((plan) => {
          const disabled = loading || !plan.priceAvailable;
          return (
            <Pressable key={plan.id} accessibilityRole="radio" accessibilityState={{ selected: selected?.id === plan.id, disabled }}
              accessibilityLabel={`${plan.name}, ${plan.price}, ${plan.note}`} disabled={disabled}
              onPress={() => setPlanId(plan.id)}
              style={[s.row, { minHeight: 68, borderRadius: 18, borderWidth: 2, paddingHorizontal: 16, marginBottom: 10, gap: 12, opacity: disabled ? 0.55 : 1,
                borderColor: selected?.id === plan.id ? c.primary : '#E4E0F3', backgroundColor: selected?.id === plan.id ? c.ground : c.white }]}>
              <View style={{ flex: 1 }}>
                <View style={[s.row, { gap: 8 }]}>
                  <Text style={{ fontSize: 17, fontWeight: '700', color: c.ink }}>{plan.name}</Text>
                  {plan.best && <View style={{ backgroundColor: c.primary, borderRadius: 8, paddingHorizontal: 8, paddingVertical: 3 }}><Text style={{ color: c.white, fontSize: 11, fontWeight: '700' }}>Best value</Text></View>}
                </View>
                <Text style={[s.rowSub, { marginTop: 2 }]}>{plan.note}</Text>
              </View>
              <Text style={{ fontSize: 17, fontWeight: '800', color: c.ink }}>{plan.price}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
      {!!selected && (
        <ScrollView style={{ maxHeight: 96, backgroundColor: c.ground, borderRadius: 14 }} contentContainerStyle={{ padding: 12 }}>
          <Text style={{ fontSize: 12, lineHeight: 17, color: c.sub2 }}>{planDisclosure(selected, billing.accountLabel, { loading })}</Text>
        </ScrollView>
      )}
      {unconfigured && (
        <Text style={{ fontSize: 13, lineHeight: 18, color: c.sub, textAlign: 'center', marginTop: 12 }}>Purchases are unavailable in this build</Text>
      )}
      {unavailable && (
        <Text style={{ fontSize: 13, lineHeight: 18, color: c.sub, textAlign: 'center', marginTop: 12 }}>{`Couldn't load prices from the store`}</Text>
      )}
      {partial && (
        <Text style={{ fontSize: 13, lineHeight: 18, color: c.sub, textAlign: 'center', marginTop: 12 }}>Some prices could not be loaded from the store</Text>
      )}
      {showRetry && (
        <Btn label={busy === 'retry' ? 'Retrying…' : 'Retry'} onPress={retry} disabled={!!busy} kind="soft" style={{ marginTop: 12 }} />
      )}
      <Btn label={cta} onPress={buy} disabled={!selected?.canPurchase || !!busy || loading} style={{ marginTop: 12 }} />
      <View style={[s.row, { justifyContent: 'center', gap: 18, marginTop: 10 }]}>
        <Pressable accessibilityRole="link" onPress={() => openLegal(getPrivacyPolicyUrl())}><Text style={{ color: c.primary, fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' }}>Privacy Policy</Text></Pressable>
        <Pressable accessibilityRole="link" onPress={() => openLegal(getTermsOfUseUrl())}><Text style={{ color: c.primary, fontSize: 13, fontWeight: '600', textDecorationLine: 'underline' }}>Terms of Use</Text></Pressable>
      </View>
      {!!message && <Text style={{ fontSize: 12, lineHeight: 17, color: c.bad, textAlign: 'center', marginTop: 8 }}>{message}</Text>}
    </View>
  );
}
