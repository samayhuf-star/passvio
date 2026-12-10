import React, { useState } from 'react';
import { Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { TRAVEL_FREQUENCIES, TRIP_PURPOSES, toggle, type TravelFrequency, type TripPurpose } from '../appState';
import { useAppState } from '../AppStateProvider';
import { useBilling } from '../billing/BillingProvider';
import { REGIONS, type Region } from '../data';
import { DateField } from '../DateField';
import { requestPushPermission } from '../notifications';
import { showPaywall } from '../PaywallHost';
import { c } from '../theme';
import { BackIcon, Badge, BellIcon, Btn, Card, CheckIcon, Choice, ErrorFrame, FieldError, GlobeIcon, MapArt, Nav, s, TextField, Tile } from '../ui';
import { asOfLabel, getPassport, listDestinations, listPassports, passportStats } from '../visaData';
import {
  cleanName, formatMonthYear, MONTH_SHORT, TRIP_MAX_STOPS, validateExpiry, validateFirstName, validateTripDate, type MonthYear,
} from '../validation';

/** Onboarding, in order. The RevenueCat paywall opens right after the last one. */
export const ONBOARDING_STEPS = ['Welcome', 'Name', 'PickPassport', 'Reveal', 'SecondPassport', 'TravelStyle', 'Regions', 'NextTrip', 'Expiry', 'WhatYouGet', 'Notify'];

const pad = { paddingHorizontal: 24 };

function Progress({ screen, light }: { screen: string; light?: boolean }) {
  const step = ONBOARDING_STEPS.indexOf(screen) + 1;
  const total = ONBOARDING_STEPS.length;
  return (
    <View accessibilityLabel={`Step ${step} of ${total}`} style={{ flex: 1, height: 6, borderRadius: 3, backgroundColor: light ? '#A99BFA' : '#E4E0F3', marginHorizontal: 12 }}>
      <View style={{ width: `${(step / total) * 100}%`, height: 6, borderRadius: 3, backgroundColor: light ? c.white : c.primary }} />
    </View>
  );
}

/** Shared layout for onboarding questions. `fromProfile` turns it into a one-screen editor that returns to Profile. */
function Frame({ nav, screen, title, subtitle, children, onContinue, continueLabel = 'Continue', fromProfile }: {
  nav: Nav; screen: string; title: string; subtitle?: string; children: React.ReactNode; onContinue: () => void;
  continueLabel?: string; fromProfile?: boolean;
}) {
  return (
    <View style={{ flex: 1, backgroundColor: c.white, ...pad, paddingBottom: 16 }}>
      <View style={[s.row, { height: 44 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={nav.back} style={{ width: 44, height: 44, justifyContent: 'center' }}><BackIcon color={c.primary} /></Pressable>
        {fromProfile ? <View style={{ flex: 1 }} /> : <Progress screen={screen} />}
        <View style={{ width: 44 }} />
      </View>
      <Text style={[s.h1, { fontSize: 30, marginTop: 16 }]}>{title}</Text>
      {!!subtitle && <Text style={[s.body, { marginTop: 8 }]}>{subtitle}</Text>}
      <ScrollView style={{ flex: 1, marginTop: 20 }} contentContainerStyle={{ paddingBottom: 16, paddingHorizontal: 8 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
      <Btn label={fromProfile ? 'Save' : continueLabel} onPress={onContinue} />
    </View>
  );
}

function Label({ children }: { children: React.ReactNode }) {
  return <Text style={{ fontSize: 15, fontWeight: '800', color: c.ink, marginBottom: 10, marginTop: 6 }}>{children}</Text>;
}

export function Welcome({ nav }: { nav: Nav }) {
  const billing = useBilling();
  const [restoring, setRestoring] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  async function restore() {
    if (restoring) return;
    setRestoring(true);
    setNote(null);
    const result = await billing.restore();
    setRestoring(false);
    if (!result.ok) {
      setNote(result.message ?? 'Purchases are not available in this build.');
      return;
    }
    setNote(result.isPro ? 'Purchases restored. Passvio Pro is active.' : 'No active purchases to restore.');
  }
  return (
    <View style={{ flex: 1, backgroundColor: c.lilac, ...pad, paddingBottom: 16 }}>
      <View style={[s.row, { gap: 10, marginTop: 16 }]}>
        <View style={{ width: 32, height: 32, borderRadius: 9, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}>
          <GlobeIcon color={c.white} size={20} />
        </View>
        <Text style={{ fontSize: 20, fontWeight: '800', color: c.ink }}>Passvio</Text>
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 170, height: 240, borderRadius: 18, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '-6deg' }] }}>
          <GlobeIcon color={c.white} size={96} />
        </View>
      </View>
      <Text style={{ fontSize: 32, lineHeight: 37, fontWeight: '800', color: c.ink, textAlign: 'center', letterSpacing: -0.6 }}>See where your passport can take you</Text>
      <Text style={[s.body, { textAlign: 'center', fontSize: 16, marginTop: 12, color: c.sub2 }]}>Every country, with the date its entry rule was last verified.</Text>
      <Btn label="Get started" onPress={() => nav.go('Name')} style={{ marginTop: 28 }} />
      <Btn label={restoring ? 'Restoring…' : 'Restore Purchases'} kind="white" onPress={restore} style={{ marginTop: 12 }} />
      {!!note && <Text style={{ fontSize: 13, lineHeight: 18, color: c.sub2, textAlign: 'center', marginTop: 10 }}>{note}</Text>}
    </View>
  );
}

export function Name({ nav }: { nav: Nav }) {
  const { state, setAnswers } = useAppState();
  const [name, setName] = useState(state.answers.firstName);
  const [tried, setTried] = useState(false);
  const error = tried ? validateFirstName(name) : null;
  function next() {
    setTried(true);
    if (validateFirstName(name)) return;
    setAnswers({ firstName: cleanName(name) });
    nav.go('PickPassport');
  }
  return (
    <Frame nav={nav} screen="Name" title="What should we call you?" subtitle="Your first name, so Passvio can greet you." onContinue={next}>
      <TextField label="First name" placeholder="First name" value={name} onChangeText={setName} error={error} autoFocus />
    </Frame>
  );
}

function PassportList({ selected, onSelect, exclude, error }: { selected: string | null; onSelect: (code: string) => void; exclude?: string | null; error?: string | null }) {
  const [q, setQ] = useState('');
  const list = listPassports().filter((p) => p.code !== exclude && p.name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <View>
      <TextInput accessibilityLabel="Search countries" placeholder="Search countries" placeholderTextColor={c.sub} value={q} onChangeText={setQ}
        style={{ height: 52, borderRadius: 16, backgroundColor: c.ground, paddingHorizontal: 16, fontSize: 16, color: c.ink, marginBottom: 12 }} />
      <ErrorFrame error={error}>
        {list.map((p) => (
          <Pressable key={p.code} accessibilityRole="radio" accessibilityState={{ selected: selected === p.code }} onPress={() => onSelect(p.code)} style={[s.row, { height: 64, gap: 14 }]}>
            <Badge code={p.code} bg={p.bg} fg={p.fg} />
            <Text style={{ flex: 1, fontSize: 17, fontWeight: '600', color: c.ink }}>{p.name}</Text>
            {selected === p.code
              ? <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}><CheckIcon color={c.white} size={14} /></View>
              : <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#C9C4DC' }} />}
          </Pressable>
        ))}
        {list.length === 0 && <Text style={[s.body, { textAlign: 'center', marginVertical: 24 }]}>No country matches that search.</Text>}
      </ErrorFrame>
    </View>
  );
}

export function PickPassport({ nav, mode }: { nav: Nav; mode?: 'change' }) {
  const { state, setPassport } = useAppState();
  const [selected, setSelected] = useState<string | null>(state.passport);
  const [tried, setTried] = useState(false);
  const error = tried && !selected ? 'Choose the passport you hold.' : null;
  function next() {
    setTried(true);
    if (!selected) return;
    setPassport(selected);
    if (mode === 'change') nav.back();
    else nav.go('Reveal');
  }
  return (
    <Frame nav={nav} screen="PickPassport" fromProfile={mode === 'change'} title={mode === 'change' ? 'Change your passport' : 'Which passport do you hold?'}
      subtitle={mode === 'change' ? 'Your map, rank and Trip Check switch to this passport.' : 'Pick the one you travel on most. You can add a second one next.'}
      onContinue={next} continueLabel="Show my map">
      <PassportList selected={selected} onSelect={setSelected} error={error} />
    </Frame>
  );
}

export function Reveal({ nav }: { nav: Nav }) {
  const { state } = useAppState();
  const passport = getPassport(state.passport);
  const stats = passportStats(state.passport ?? '');
  const tiles: [string, string, number][] = [['Visa-free', c.okDot, stats.freeCount], ['On arrival', '#B86E00', stats.arrivalCount], ['Visa first', c.badDot, stats.visaCount]];
  return (
    <View style={{ flex: 1, backgroundColor: c.primary, ...pad, paddingBottom: 16 }}>
      <View style={[s.row, { height: 44 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={nav.back} style={{ width: 44, height: 44, justifyContent: 'center' }}><BackIcon color={c.white} /></Pressable>
        <Progress screen="Reveal" light />
        <View style={{ width: 44 }} />
      </View>
      <Text style={{ fontSize: 15, fontWeight: '600', color: c.onPrimarySub, textAlign: 'center', marginTop: 16 }}>
        {state.answers.firstName ? `${state.answers.firstName}, your` : 'Your'} {passport?.name ?? ''} passport opens
      </Text>
      <Text style={{ fontSize: 84, fontWeight: '800', color: c.white, textAlign: 'center', letterSpacing: -3 }}>{stats.openCount}</Text>
      <Text style={{ fontSize: 20, fontWeight: '700', color: c.white, textAlign: 'center' }}>of {stats.total} countries without a visa in advance</Text>
      <Text style={{ fontSize: 13, fontWeight: '600', color: c.onPrimarySub, textAlign: 'center', marginTop: 6 }}>Rank #{stats.rank} of {stats.rankedOutOf} passports · {asOfLabel()}</Text>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><MapArt dark /></View>
      <View style={[s.row, { gap: 8 }]}>
        {tiles.map(([label, dot, n]) => (
          <View key={label} style={{ flex: 1, backgroundColor: c.white, borderRadius: 18, padding: 12 }}>
            <View style={[s.row, { gap: 6 }]}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: dot }} /><Text style={{ fontSize: 12, fontWeight: '600', color: c.sub2 }}>{label}</Text></View>
            <Text style={{ fontSize: 24, fontWeight: '800', color: c.ink, marginTop: 6 }}>{n}</Text>
          </View>
        ))}
      </View>
      {stats.unverifiedCount > 0 && <Text style={{ fontSize: 12, color: c.onPrimarySub, textAlign: 'center', marginTop: 10 }}>{stats.unverifiedCount} not yet verified</Text>}
      <Btn label="Continue" kind="white" onPress={() => nav.go('SecondPassport')} style={{ marginTop: 16 }} />
    </View>
  );
}

export function SecondPassport({ nav, mode }: { nav: Nav; mode?: 'profile' }) {
  const { state, setAnswers } = useAppState();
  const fromProfile = mode === 'profile';
  const [second, setSecond] = useState<string | null>(state.answers.secondPassport);
  const [permit, setPermit] = useState<boolean | null>(state.onboardingDone || state.answers.residencePermit ? state.answers.residencePermit : null);
  const [tried, setTried] = useState(false);
  const permitError = tried && permit === null ? 'Choose Yes or No.' : null;
  function next() {
    setTried(true);
    if (permit === null) return;
    setAnswers({ secondPassport: second, residencePermit: permit });
    if (fromProfile) nav.back();
    else nav.go('TravelStyle');
  }
  return (
    <Frame nav={nav} screen="SecondPassport" fromProfile={fromProfile} title="Any other passport?" subtitle="With two passports, Trip Check uses whichever gets you in more easily." onContinue={next}>
      <Label>Second passport (optional)</Label>
      <Choice label="No, just one passport" selected={second === null} onPress={() => setSecond(null)} />
      <PassportList selected={second} onSelect={(code) => setSecond(second === code ? null : code)} exclude={state.passport} />
      <Label>Do you hold a residence permit, such as a green card?</Label>
      <ErrorFrame error={permitError}>
        <View style={[s.row, { gap: 10 }]}>
          <View style={{ flex: 1 }}><Choice label="Yes" selected={permit === true} onPress={() => setPermit(true)} /></View>
          <View style={{ flex: 1 }}><Choice label="No" selected={permit === false} onPress={() => setPermit(false)} /></View>
        </View>
      </ErrorFrame>
    </Frame>
  );
}

export function TravelStyle({ nav }: { nav: Nav }) {
  const { state, setAnswers } = useAppState();
  const [purpose, setPurpose] = useState<TripPurpose | null>(state.answers.purpose);
  const [frequency, setFrequency] = useState<TravelFrequency | null>(state.answers.frequency);
  const [tried, setTried] = useState(false);
  function next() {
    setTried(true);
    if (!purpose || !frequency) return;
    setAnswers({ purpose, frequency });
    nav.go('Regions');
  }
  return (
    <Frame nav={nav} screen="TravelStyle" title="How do you travel?" subtitle="We use this to set up Trip Check and your reminders." onContinue={next}>
      <Label>Main reason for your trips</Label>
      <ErrorFrame error={tried && !purpose ? 'Choose a reason.' : null}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {TRIP_PURPOSES.map((p) => <Tile key={p} width={140} label={p} selected={purpose === p} onPress={() => setPurpose(p)} />)}
        </View>
      </ErrorFrame>
      <View style={{ height: 18 }} />
      <Label>How often do you travel abroad?</Label>
      <ErrorFrame error={tried && !frequency ? 'Choose how often you travel.' : null}>
        {TRAVEL_FREQUENCIES.map((f) => <Choice key={f} label={f} selected={frequency === f} onPress={() => setFrequency(f)} />)}
      </ErrorFrame>
    </Frame>
  );
}

export function Regions({ nav }: { nav: Nav }) {
  const { state, setAnswers } = useAppState();
  const [regions, setRegions] = useState<Region[]>(state.answers.regions);
  const [tried, setTried] = useState(false);
  const error = tried && regions.length === 0 ? 'Choose at least one region.' : null;
  function next() {
    setTried(true);
    if (regions.length === 0) return;
    setAnswers({ regions });
    nav.go('NextTrip');
  }
  return (
    <Frame nav={nav} screen="Regions" title="Where do you like to go?" subtitle="Pick every region you are interested in. Your map lists these first." onContinue={next}>
      <ErrorFrame error={error}>
        {REGIONS.map((r) => <Choice key={r} multi label={r} selected={regions.includes(r)} onPress={() => setRegions(toggle(regions, r))} />)}
      </ErrorFrame>
    </Frame>
  );
}

export function NextTrip({ nav }: { nav: Nav }) {
  const { state, setAnswers } = useAppState();
  const [date, setDate] = useState<string | null>(state.answers.nextTripDate);
  const [none, setNone] = useState(state.answers.noTripPlanned);
  const [stops, setStops] = useState<string[]>(state.answers.nextTripStops);
  const [tried, setTried] = useState(false);
  const [limit, setLimit] = useState<string | null>(null);
  const dateError = tried && !none ? validateTripDate(date, new Date()) : null;
  const destinations = listDestinations(state.passport ?? '');
  function toggleStop(code: string) {
    if (!stops.includes(code) && stops.length >= TRIP_MAX_STOPS) { setLimit(`You can choose up to ${TRIP_MAX_STOPS} countries.`); return; }
    setLimit(null);
    setStops(toggle(stops, code));
  }
  function next() {
    setTried(true);
    if (!none && validateTripDate(date, new Date())) return;
    setAnswers({ nextTripDate: none ? null : date, noTripPlanned: none, nextTripStops: stops });
    nav.go('Expiry');
  }
  return (
    <Frame nav={nav} screen="NextTrip" title="When is your next trip?" subtitle="We fill in Trip Check for you and warn you if your passport runs short." onContinue={next}>
      {!none && <DateField label="Next trip date" value={date} onChange={setDate} error={dateError} />}
      <View style={{ height: 10 }} />
      <Choice label="No trip planned yet" selected={none} onPress={() => { if (!none) setDate(null); setNone(!none); }} />
      <Label>Where are you going? (optional, up to {TRIP_MAX_STOPS})</Label>
      {destinations.map((d) => <Choice key={d.code} multi label={d.name} sub={d.region} selected={stops.includes(d.code)} onPress={() => toggleStop(d.code)} />)}
      <FieldError message={limit} />
    </Frame>
  );
}

export function Expiry({ nav, mode }: { nav: Nav; mode?: 'profile' }) {
  const { state, setAnswers } = useAppState();
  const fromProfile = mode === 'profile';
  const [value, setValue] = useState<Partial<MonthYear>>(state.answers.expiry ?? {});
  const [unknown, setUnknown] = useState(state.answers.expiryUnknown);
  const [tried, setTried] = useState(false);
  const error = tried && !unknown ? validateExpiry(value, new Date()) : null;
  const thisYear = new Date().getFullYear();
  const years = Array.from({ length: 11 }, (_, i) => thisYear + i);
  function next() {
    setTried(true);
    if (!unknown && validateExpiry(value, new Date())) return;
    setAnswers({ expiry: unknown ? null : { month: value.month!, year: value.year! }, expiryUnknown: unknown });
    if (fromProfile) nav.back();
    else nav.go('WhatYouGet');
  }
  return (
    <Frame nav={nav} screen="Expiry" fromProfile={fromProfile} title="When does your passport expire?"
      subtitle="Many countries want 6 months of validity left. We remind you 6 months before it runs out." onContinue={next}>
      {!unknown && (
        <ErrorFrame error={error}>
          <Label>Month</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {MONTH_SHORT.map((m, i) => <Tile key={m} label={m} selected={value.month === i + 1} onPress={() => setValue({ ...value, month: i + 1 })} />)}
          </View>
          <Label>Year</Label>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {years.map((y) => <Tile key={y} label={String(y)} selected={value.year === y} onPress={() => setValue({ ...value, year: y })} />)}
          </View>
          {!!value.month && !!value.year && !validateExpiry(value, new Date()) && (
            <Text style={{ marginTop: 12, fontWeight: '700', color: c.primaryDark }}>Expires {formatMonthYear({ month: value.month, year: value.year })}</Text>
          )}
        </ErrorFrame>
      )}
      <View style={{ height: 14 }} />
      <Choice label="I don't know right now" sub="You can add it later in Profile." selected={unknown} onPress={() => setUnknown(!unknown)} />
    </Frame>
  );
}

const features: [string, string][] = [
  ['Your visa-free map', 'Every country, coloured by rule'],
  ['Last verified date', 'Shown on every rule'],
  ['Rule-change alerts', 'For your passport and saved trips'],
  ['Compare passports', 'Two side by side'],
  ['Trip Check', 'One readiness list for every stop'],
  ['Passport expiry reminder', 'Before the validity rule bites'],
];

export function WhatYouGet({ nav }: { nav: Nav }) {
  const { state } = useAppState();
  const { firstName, purpose, nextTripStops } = state.answers;
  const line = nextTripStops.length > 0
    ? `Your next trip has ${nextTripStops.length} ${nextTripStops.length === 1 ? 'stop' : 'stops'}. Trip Check is ready for it.`
    : 'Know the rule before you book, and hear about it when it changes.';
  return (
    <View style={{ flex: 1, backgroundColor: c.ground, paddingHorizontal: 16, paddingBottom: 16 }}>
      <View style={[s.row, { height: 44 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={nav.back} style={{ width: 44, height: 44, justifyContent: 'center' }}><BackIcon color={c.primary} /></Pressable>
        <Progress screen="WhatYouGet" />
        <View style={{ width: 44 }} />
      </View>
      <View style={{ backgroundColor: c.primary, borderRadius: 24, padding: 20, marginTop: 8 }}>
        <Text style={{ fontSize: 22, fontWeight: '800', color: c.white }}>{firstName ? `${firstName}, here is Passvio Pro` : 'Passvio Pro'}</Text>
        {!!purpose && <Text style={{ fontSize: 14, color: c.onPrimarySub, marginTop: 4 }}>Set up for {purpose.toLowerCase()} trips</Text>}
        <Text style={{ fontSize: 14, lineHeight: 20, color: c.onPrimarySub, marginTop: 6 }}>{line}</Text>
      </View>
      <Card style={{ flex: 1, marginTop: 12, padding: 20 }}>
        <Text style={{ fontSize: 22, fontWeight: '800', color: c.ink, marginBottom: 6 }}>What you get</Text>
        <ScrollView>
          {features.map(([small, big]) => (
            <View key={small} style={[s.row, { gap: 14, marginTop: 14 }]}>
              <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.lilac, alignItems: 'center', justifyContent: 'center' }}><CheckIcon color={c.primary} /></View>
              <View style={{ flex: 1 }}><Text style={s.rowSub}>{small}</Text><Text style={s.rowTitle}>{big}</Text></View>
            </View>
          ))}
        </ScrollView>
      </Card>
      <Btn label="Continue" onPress={() => nav.go('Notify')} style={{ marginTop: 16, marginHorizontal: 8 }} />
    </View>
  );
}

export function Notify({ nav }: { nav: Nav }) {
  const { completeOnboarding } = useAppState();
  const billing = useBilling();
  const [busy, setBusy] = useState(false);

  async function finish(askPermission: boolean) {
    if (busy) return;
    setBusy(true);
    try {
      if (askPermission) await requestPushPermission();
      completeOnboarding();
      // The paywall comes right after onboarding. Closing it leaves the app in limited free mode.
      if (!billing.isPro) await showPaywall('default');
    } finally {
      setBusy(false);
      nav.reset('Home');
    }
  }

  return (
    <View style={{ flex: 1, backgroundColor: c.white, ...pad, paddingBottom: 16 }}>
      <View style={[s.row, { height: 44 }]}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={nav.back} style={{ width: 44, height: 44, justifyContent: 'center' }}><BackIcon color={c.primary} /></Pressable>
        <Progress screen="Notify" />
        <Pressable accessibilityRole="button" onPress={() => finish(false)} style={{ height: 44, justifyContent: 'center' }}><Text style={{ color: c.primary, fontWeight: '600', fontSize: 16 }}>Not now</Text></Pressable>
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <View style={{ width: 220, height: 220, borderRadius: 110, backgroundColor: c.lilac, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ transform: [{ scale: 4 }] }}><BellIcon color={c.primary} filled /></View>
        </View>
      </View>
      <Text style={[s.h1, { fontSize: 30, textAlign: 'center' }]}>Hear it when a rule changes</Text>
      <Text style={[s.body, { fontSize: 16, textAlign: 'center', marginTop: 12 }]}>We alert you only when an entry rule changes for your passport or a saved country, and before your passport runs short on validity.</Text>
      <Btn label={busy ? 'Turning on…' : 'Turn on alerts'} onPress={() => finish(true)} style={{ marginTop: 28 }} />
    </View>
  );
}
