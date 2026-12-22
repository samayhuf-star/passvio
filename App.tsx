import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { isLocked, SCREEN_FEATURE } from './src/access';
import { AppStateProvider, useAppState } from './src/AppStateProvider';
import { AppErrorBoundary } from './src/ErrorBoundary';
import { BillingProvider, useBilling } from './src/billing/BillingProvider';
import { initNotifications } from './src/notifications';
import { PaywallHost, showPaywall } from './src/PaywallHost';
import { c } from './src/theme';
import type { Nav } from './src/ui';
import {
  Expiry, Name, NextTrip, Notify, PickPassport, Regions, Reveal, SecondPassport, TravelStyle, Welcome, WhatYouGet,
} from './src/screens/onboarding';
import { Alerts, Compare, Country, Home, Offline, PickCountry, Profile, TripBuild, TripResult } from './src/screens/main';

type Route = { screen: string; params?: any };
const tabs = ['Home', 'Compare', 'Alerts', 'Profile'];
const bg: Record<string, string> = {
  Welcome: c.lilac, Reveal: c.primary, Name: c.white, PickPassport: c.white, SecondPassport: c.white, TravelStyle: c.white,
  Regions: c.white, NextTrip: c.white, Expiry: c.white, Notify: c.white,
};

function Root() {
  const { ready, state } = useAppState();
  const billing = useBilling();
  const isPro = useRef(billing.isPro);
  const [stack, setStack] = useState<Route[] | null>(null);

  useEffect(() => {
    isPro.current = billing.isPro;
  }, [billing.isPro]);

  useEffect(() => {
    void initNotifications();
  }, []);

  // On launch, skip onboarding once it is done.
  useEffect(() => {
    if (ready && !stack) setStack([{ screen: state.onboardingDone && state.passport ? 'Home' : 'Welcome' }]);
  }, [ready, stack, state.onboardingDone, state.passport]);

  const nav: Nav = useMemo(() => {
    const push = (screen: string, params?: any) =>
      setStack((prev) => (tabs.includes(screen) ? [{ screen }] : [...(prev ?? []), { screen, params }]));
    return {
      // Pro screens open the paywall first in limited free mode (see src/access.ts).
      go: (screen, params) => {
        const feature = SCREEN_FEATURE[screen];
        if (feature && isLocked(feature, isPro.current)) {
          void showPaywall('default').then((ok) => { if (ok) push(screen, params); });
          return;
        }
        push(screen, params);
      },
      back: () => setStack((prev) => (prev && prev.length > 1 ? prev.slice(0, -1) : prev)),
      reset: (screen, params) => setStack([{ screen, params }]),
    };
  }, []);

  if (!stack) {
    return <View style={{ flex: 1, backgroundColor: c.ground, alignItems: 'center', justifyContent: 'center' }}><ActivityIndicator color={c.primary} /></View>;
  }

  const route = stack[stack.length - 1];
  const p = route.params ?? {};
  let view: React.ReactNode;
  switch (route.screen) {
    case 'Name': view = <Name nav={nav} />; break;
    case 'PickPassport': view = <PickPassport nav={nav} mode={p.mode} />; break;
    case 'Reveal': view = <Reveal nav={nav} />; break;
    case 'SecondPassport': view = <SecondPassport nav={nav} mode={p.mode} />; break;
    case 'TravelStyle': view = <TravelStyle nav={nav} />; break;
    case 'Regions': view = <Regions nav={nav} />; break;
    case 'NextTrip': view = <NextTrip nav={nav} />; break;
    case 'Expiry': view = <Expiry nav={nav} mode={p.mode} />; break;
    case 'WhatYouGet': view = <WhatYouGet nav={nav} />; break;
    case 'Notify': view = <Notify nav={nav} />; break;
    case 'Home': view = <Home nav={nav} />; break;
    case 'Country': view = <Country nav={nav} code={p.code} />; break;
    case 'Compare': view = <Compare nav={nav} />; break;
    case 'Alerts': view = <Alerts nav={nav} />; break;
    case 'Profile': view = <Profile nav={nav} />; break;
    case 'Offline': view = <Offline nav={nav} />; break;
    case 'PickCountry': view = <PickCountry nav={nav} purpose={p.purpose === 'trip' ? 'trip' : 'watch'} />; break;
    case 'TripBuild': view = <TripBuild nav={nav} />; break;
    case 'TripResult': view = <TripResult nav={nav} stops={p.stops ?? []} date={p.date ?? null} />; break;
    default: view = <Welcome nav={nav} />;
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: bg[route.screen] ?? c.ground }}>
      <StatusBar style={route.screen === 'Reveal' ? 'light' : 'dark'} />
      {view}
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <SafeAreaProvider>
        <BillingProvider>
          <AppStateProvider>
            <Root />
            <PaywallHost />
          </AppStateProvider>
        </BillingProvider>
      </SafeAreaProvider>
    </AppErrorBoundary>
  );
}
