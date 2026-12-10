import React, { useMemo, useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { checksLeft, canOpenCountry, isLocked, ACCESS, type Feature } from '../access';
import { toggle } from '../appState';
import { useAppState } from '../AppStateProvider';
import { useBilling } from '../billing/BillingProvider';
import { platformOf, subscriptionManagementUrl } from '../billing/plans';
import { getPrivacyPolicyUrl, getTermsOfUseUrl } from '../config';
import { REGIONS, type Region } from '../data';
import { DateField } from '../DateField';
import { requestPushPermission } from '../notifications';
import { showPaywall } from '../PaywallHost';
import { c, Rule, ruleStyle } from '../theme';
import { tripVerdict } from '../trip';
import { BackIcon, Badge, BellIcon, Btn, Card, CheckIcon, Chip, Choice, FieldError, IconBtn, MapArt, Nav, Pill, PlusIcon, s, TabBar } from '../ui';
import {
  formatDay, formatMonthYear, monthsUntil, reminderMonth, toIsoDay, TRIP_MAX_STOPS, validateTripDate, validateTripStops,
} from '../validation';
import {
  asOfLabel, bestEntry, dataAsOf, formatIsoDate, getDestination, getPassport, getRule, listDestinations, listPassports,
  passportStats, refreshData, ruleOf, type DestinationRow, type EntryRule,
} from '../visaData';

const page = { flex: 1, backgroundColor: c.ground } as const;
const body = { flex: 1, paddingHorizontal: 16 } as const;
export const SUPPORT_EMAIL = 'samayhuf@gmail.com';

/** Opens a country, counting it against the free daily limit. Opens the paywall when the limit is used up. */
function useOpenCountry(nav: Nav) {
  const { state, recordCheck } = useAppState();
  const billing = useBilling();
  return async (code: string) => {
    if (canOpenCountry(state.checkLog, code, new Date(), billing.isPro)) {
      recordCheck(code);
      nav.go('Country', { code });
      return;
    }
    if (await showPaywall('default')) nav.go('Country', { code });
  };
}

/** Runs `action` when the feature is unlocked, otherwise shows the paywall first. */
function useRequire() {
  const billing = useBilling();
  return async (feature: Feature, action: () => void) => {
    if (!isLocked(feature, billing.isPro) || await showPaywall('default')) action();
  };
}

function RuleBadge({ code, entry }: { code: string; entry: EntryRule }) {
  const r = ruleStyle[ruleOf(entry)];
  return <Badge code={code} bg={r.bg} fg={r.fg} />;
}

function AsOf({ entry, light }: { entry?: EntryRule; light?: boolean }) {
  return <Text style={{ fontSize: 12, fontWeight: '600', color: light ? c.onPrimarySub : c.sub, marginTop: 6 }}>{asOfLabel(entry)}</Text>;
}

function Locked({ title, text, cta }: { title: string; text: string; cta: string }) {
  return (
    <Card style={{ padding: 20 }}>
      <Text style={s.h2}>{title}</Text>
      <Text style={[s.body, { marginTop: 6 }]}>{text}</Text>
      <Btn label={cta} onPress={() => void showPaywall('default')} style={{ marginTop: 14 }} />
    </Card>
  );
}

function Header({ title, nav, back, right }: { title?: string; nav: Nav; back?: boolean; right?: React.ReactNode }) {
  return (
    <View style={[s.row, { justifyContent: 'space-between', marginTop: 8, minHeight: 44 }]}>
      {back ? <IconBtn label="Back" onPress={nav.back}><BackIcon /></IconBtn> : <Text style={s.h1}>{title}</Text>}
      {right}
    </View>
  );
}

const FILTERS = ['All', 'Visa-free', '90+ days', 'No fee'] as const;
type Filter = typeof FILTERS[number];

export function matchesFilter(row: DestinationRow, filter: Filter): boolean {
  const e = row.entry;
  if (filter === 'All') return true;
  if (!e.verified) return false;
  if (filter === 'Visa-free') return e.rule === 'free';
  if (filter === '90+ days') return e.rule !== 'visa' && (e.stayDays ?? 0) >= 90;
  return e.feeUsd === 0;
}

export function Home({ nav }: { nav: Nav }) {
  const { state } = useAppState();
  const billing = useBilling();
  const openCountry = useOpenCountry(nav);
  const [filter, setFilter] = useState<Filter>('All');
  const passport = getPassport(state.passport);
  const code = state.passport ?? '';
  const stats = passportStats(code);
  const left = checksLeft(state.checkLog, new Date(), billing.isPro);

  const groups = useMemo(() => {
    const rows = listDestinations(code).filter((r) => matchesFilter(r, filter));
    const mine = state.answers.regions;
    const order: Region[] = [...mine, ...REGIONS.filter((r) => !mine.includes(r))];
    return order
      .map((region) => ({
        region,
        favourite: mine.includes(region),
        rows: rows.filter((r) => r.region === region).sort((a, b) => a.name.localeCompare(b.name)),
      }))
      .filter((g) => g.rows.length > 0);
  }, [code, filter, state.answers.regions]);

  return (
    <View style={page}>
      <ScrollView style={body} contentContainerStyle={{ paddingBottom: 16 }}>
        <View style={[s.row, { justifyContent: 'space-between', marginTop: 8 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel={`Passport: ${passport?.name ?? 'not set'}. Change`} onPress={() => nav.go('Profile')}
            style={[s.row, { gap: 10, backgroundColor: c.white, height: 44, borderRadius: 22, paddingLeft: 6, paddingRight: 14 }]}>
            {passport && <Badge code={passport.code} bg={passport.bg} fg={passport.fg} size={32} />}
            <Text style={{ fontSize: 15, fontWeight: '700', color: c.ink }}>{passport?.name ?? 'Choose passport'}</Text>
          </Pressable>
          <IconBtn label="Alerts" onPress={() => nav.go('Alerts')}><BellIcon /></IconBtn>
        </View>
        {!!state.answers.firstName && <Text style={[s.h1, { marginTop: 14 }]}>Hi, {state.answers.firstName}</Text>}
        <View style={{ backgroundColor: c.primary, borderRadius: 24, padding: 20, marginTop: 14 }}>
          <View style={[s.row, { justifyContent: 'space-between' }]}>
            <View><Text style={{ fontSize: 13, fontWeight: '600', color: c.onPrimarySub }}>Passport rank</Text><Text style={{ fontSize: 34, fontWeight: '800', color: c.white }}>#{stats.rank}</Text></View>
            <View style={{ alignItems: 'flex-end' }}><Text style={{ fontSize: 13, fontWeight: '600', color: c.onPrimarySub }}>Open to you</Text><Text style={{ fontSize: 34, fontWeight: '800', color: c.white }}>{stats.openCount}</Text></View>
          </View>
          <Text style={{ fontSize: 12, fontWeight: '600', color: c.onPrimarySub }}>Out of {stats.rankedOutOf} passports, {stats.total} destinations</Text>
          <AsOf light />
        </View>
        <Card style={{ marginTop: 12, padding: 14, alignItems: 'center' }}>
          <MapArt width={310} />
          <View style={[s.row, { gap: 12, marginTop: 10, flexWrap: 'wrap' }]}>
            {(['free', 'arrival', 'visa', 'unverified'] as Rule[]).map((r) => (
              <View key={r} style={[s.row, { gap: 6 }]}><View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: ruleStyle[r].dot }} /><Text style={{ fontSize: 12, fontWeight: '600', color: c.sub2 }}>{ruleStyle[r].label}</Text></View>
            ))}
          </View>
        </Card>
        <Btn label="Check a multi-country trip" kind="soft" onPress={() => nav.go('TripBuild')} style={{ marginTop: 12, height: 48 }} />
        {left !== Infinity && (
          <Pressable accessibilityRole="button" onPress={() => void showPaywall('default')} style={[s.row, { marginTop: 12, backgroundColor: c.white, borderRadius: 16, padding: 12, gap: 8 }]}>
            <Text style={{ flex: 1, fontSize: 13, fontWeight: '600', color: c.sub2 }}>{left} of {ACCESS.freeCountryChecksPerDay} free country checks left today</Text>
            <Text style={{ fontSize: 13, fontWeight: '700', color: c.primary }}>Go unlimited</Text>
          </Pressable>
        )}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }} contentContainerStyle={{ gap: 8 }}>
          {FILTERS.map((f) => <Chip key={f} label={f} active={filter === f} onPress={() => setFilter(f)} />)}
        </ScrollView>
        {groups.map((g) => (
          <View key={g.region}>
            <Text style={[s.rowSub, { fontWeight: '700', marginTop: 16, marginBottom: 6 }]}>{g.region}{g.favourite ? ' · your region' : ''}</Text>
            <Card style={{ paddingVertical: 4 }}>
              {g.rows.map((d, i) => (
                <Pressable key={d.code} accessibilityRole="button" onPress={() => void openCountry(d.code)} style={[s.row, { height: 68, gap: 12 }, i > 0 && s.divider]}>
                  <RuleBadge code={d.code} entry={d.entry} />
                  <View style={{ flex: 1 }}><Text style={s.rowTitle}>{d.name}</Text><Text style={s.rowSub}>{d.entry.verified ? d.entry.stay : 'Not yet verified'}</Text></View>
                  <Pill rule={ruleOf(d.entry)} />
                </Pressable>
              ))}
            </Card>
          </View>
        ))}
        {groups.length === 0 && <Card style={{ marginTop: 12 }}><Text style={[s.body, { textAlign: 'center', paddingVertical: 12 }]}>No countries match this filter.</Text></Card>}
      </ScrollView>
      <TabBar active="Home" nav={nav} />
    </View>
  );
}

export function Country({ nav, code }: { nav: Nav; code: string }) {
  const { state, toggleWatch } = useAppState();
  const requireFeature = useRequire();
  const passport = getPassport(state.passport);
  const dest = getDestination(code);
  const entry = getRule(state.passport ?? '', code);
  const second = getPassport(state.answers.secondPassport);
  const secondEntry = second ? getRule(second.code, code) : null;
  const watching = state.watchList.includes(code);
  const r = ruleStyle[ruleOf(entry)];
  if (!dest) {
    return <View style={[page, body]}><Header nav={nav} back /><Text style={[s.body, { marginTop: 24 }]}>This country is not in the data yet.</Text></View>;
  }
  const rows: [string, string][] = entry.verified
    ? [['Longest stay', entry.stay], ['Passport validity', entry.validity], ['Entry fee', entry.fee], ['Safety advisory', dest.safety], ['Health entry rules', dest.health], ['Land borders', dest.border]]
    : [];
  const onWatch = () => void requireFeature('watchList', () => toggleWatch(code));
  return (
    <View style={page}>
      <ScrollView style={body} contentContainerStyle={{ paddingBottom: 16 }}>
        <Header nav={nav} back right={
          <IconBtn label={watching ? 'Stop alerts for this country' : 'Save and get alerts'} onPress={onWatch}><BellIcon color={c.primary} filled={watching} /></IconBtn>
        } />
        <Card style={{ marginTop: 12, padding: 20 }}>
          <View style={[s.row, { gap: 14 }]}>
            <RuleBadge code={dest.code} entry={entry} />
            <View style={{ flex: 1 }}><Text style={{ fontSize: 26, fontWeight: '800', color: c.ink }}>{dest.name}</Text><Text style={s.rowSub}>With a {passport?.name ?? ''} passport · {dest.region}</Text></View>
          </View>
          <View style={{ backgroundColor: r.bg, borderRadius: 18, padding: 16, marginTop: 16 }}>
            <Text style={{ fontSize: 13, fontWeight: '700', color: r.fg }}>{r.label}</Text>
            <Text style={{ fontSize: 22, fontWeight: '800', color: r.fg, marginTop: 2 }}>{entry.verified ? entry.stay : 'Not yet verified'}</Text>
            {!entry.verified && <Text style={{ fontSize: 14, color: r.fg, marginTop: 6 }}>We have not verified this rule yet. Check with the embassy before you book.</Text>}
          </View>
          <View style={[s.row, { gap: 8, marginTop: 12 }]}><CheckIcon color={c.primary} size={18} /><Text style={{ fontSize: 13, fontWeight: '600', color: c.sub2 }}>{asOfLabel(entry)}</Text></View>
        </Card>
        {rows.length > 0 && (
          <Card style={{ marginTop: 12, paddingVertical: 4, paddingHorizontal: 20 }}>
            {rows.filter(([, v]) => !!v).map(([k, v], i) => (
              <View key={k} style={[{ paddingVertical: 14 }, i > 0 && s.divider]}><Text style={s.rowSub}>{k}</Text><Text style={s.rowTitle}>{v}</Text></View>
            ))}
          </Card>
        )}
        {second && secondEntry && (
          <Card style={{ marginTop: 12 }}>
            <Text style={s.rowSub}>With your {second.name} passport</Text>
            <View style={[s.row, { gap: 10, marginTop: 6 }]}>
              <Pill rule={ruleOf(secondEntry)} />
              {secondEntry.verified && <Text style={[s.rowTitle, { flex: 1 }]}>{secondEntry.stay}</Text>}
            </View>
          </Card>
        )}
        {state.answers.residencePermit && (
          <Text style={[s.body, { fontSize: 13, marginTop: 12 }]}>You hold a residence permit. Some countries ease entry for permit holders. That is not reflected here, so check with the embassy.</Text>
        )}
        <Btn label={watching ? 'Stop alerts for this country' : 'Alert me if this changes'} kind={watching ? 'soft' : 'primary'} onPress={onWatch} style={{ marginTop: 16, marginHorizontal: 8 }} />
      </ScrollView>
    </View>
  );
}

export function Compare({ nav }: { nav: Nav }) {
  const { state } = useAppState();
  const mine = state.passport ?? '';
  const others = listPassports().filter((p) => p.code !== mine);
  const [otherCode, setOtherCode] = useState<string>(
    state.answers.secondPassport && state.answers.secondPassport !== mine ? state.answers.secondPassport : others[0]?.code ?? '');
  const a = getPassport(mine);
  const b = getPassport(otherCode);
  const rows = listDestinations(mine).filter((d) => d.code !== otherCode);
  const strength = (e: EntryRule) => (e.verified ? { free: 3, arrival: 2, visa: 1 }[e.rule] : 0);
  let aBetter = 0, bBetter = 0;
  for (const d of rows) {
    const x = strength(d.entry), y = strength(getRule(otherCode, d.code));
    if (x && y && x > y) aBetter += 1;
    if (x && y && y > x) bBetter += 1;
  }
  return (
    <View style={page}>
      <ScrollView style={body} contentContainerStyle={{ paddingBottom: 16 }}>
        <Header title="Compare" nav={nav} />
        <Text style={[s.rowSub, { fontWeight: '700', marginTop: 12, marginBottom: 8 }]}>Compare {a?.name ?? 'your passport'} with</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
          {others.map((p) => <Chip key={p.code} label={p.name} active={otherCode === p.code} onPress={() => setOtherCode(p.code)} />)}
        </ScrollView>
        <View style={[s.row, { gap: 10, marginTop: 14 }]}>
          {[a, b].map((p, i) => {
            if (!p) return <View key={i} style={{ flex: 1 }} />;
            const st = passportStats(p.code);
            return (
              <View key={p.code} style={{ flex: 1, borderRadius: 24, padding: 16, backgroundColor: i === 0 ? c.primary : c.white }}>
                <View style={[s.row, { gap: 8 }]}><Badge code={p.code} bg={i === 0 ? c.white : p.bg} fg={p.fg} size={32} /><Text style={{ fontSize: 15, fontWeight: '700', color: i === 0 ? c.white : c.ink, flexShrink: 1 }}>{p.name}</Text></View>
                <Text style={{ fontSize: 12, fontWeight: '600', color: i === 0 ? c.onPrimarySub : c.sub, marginTop: 14 }}>Open to you</Text>
                <Text style={{ fontSize: 34, fontWeight: '800', color: i === 0 ? c.white : c.ink }}>{st.openCount}</Text>
                <Text style={{ fontSize: 12, fontWeight: '600', color: i === 0 ? c.onPrimarySub : c.sub }}>Rank #{st.rank} of {st.rankedOutOf}</Text>
              </View>
            );
          })}
        </View>
        {a && b && <Text style={[s.body, { marginTop: 12 }]}>{a.name} is easier for {aBetter} {aBetter === 1 ? 'destination' : 'destinations'}, {b.name} for {bBetter}.</Text>}
        <Card style={{ marginTop: 12 }}>
          <View style={s.row}><Text style={[s.rowSub, { flex: 1, fontWeight: '700' }]}>Destination</Text><Text style={[s.rowSub, { width: 104, textAlign: 'center', fontWeight: '700' }]}>{mine}</Text><Text style={[s.rowSub, { width: 104, textAlign: 'center', fontWeight: '700' }]}>{otherCode}</Text></View>
          {rows.map((d, i) => {
            const other = getRule(otherCode, d.code);
            return (
              <View key={d.code} style={[s.row, { minHeight: 64, marginTop: i === 0 ? 6 : 0 }, s.divider]}>
                <Text style={[s.rowTitle, { flex: 1, fontSize: 15 }]}>{d.name}</Text>
                <View style={{ width: 104, alignItems: 'center' }}><Pill rule={ruleOf(d.entry)} /></View>
                <View style={{ width: 104, alignItems: 'center' }}><Pill rule={ruleOf(other)} /></View>
              </View>
            );
          })}
          <AsOf />
        </Card>
      </ScrollView>
      <TabBar active="Compare" nav={nav} />
    </View>
  );
}

export function Alerts({ nav }: { nav: Nav }) {
  const { state, unwatch } = useAppState();
  const billing = useBilling();
  const openCountry = useOpenCountry(nav);
  const locked = isLocked('alerts', billing.isPro);
  const { expiry, expiryUnknown, nextTripDate } = state.answers;
  const now = new Date();

  let expiryTitle = 'Add your passport expiry date';
  let expiryText = 'We remind you 6 months before it runs out, when many countries stop letting you in.';
  let expiryRule: Rule = 'unverified';
  if (expiry) {
    const left = monthsUntil(expiry, now);
    if (left < 6) {
      expiryTitle = `Passport expires ${formatMonthYear(expiry)}`;
      expiryText = 'That is less than 6 months away. Many countries need 6 months of validity on arrival, so renew soon.';
      expiryRule = 'visa';
    } else {
      expiryTitle = `Reminder set for ${formatMonthYear(reminderMonth(expiry))}`;
      expiryText = `Your passport expires ${formatMonthYear(expiry)}. We remind you 6 months before.`;
      expiryRule = 'free';
    }
  }

  return (
    <View style={page}>
      <ScrollView style={body} contentContainerStyle={{ paddingBottom: 16 }}>
        <Header title="Alerts" nav={nav} />
        {locked ? (
          <View style={{ marginTop: 14 }}>
            <Locked title="Alerts are part of Passvio Pro" text="Watch countries, get rule-change alerts and a passport expiry reminder." cta="Unlock alerts" />
          </View>
        ) : (
          <>
            <Text style={[s.h2, { marginTop: 14, marginBottom: 10 }]}>Reminders</Text>
            <Card style={{ paddingVertical: 4 }}>
              <Pressable accessibilityRole="button" onPress={() => nav.go('Expiry', { mode: 'profile' })} style={[s.row, { gap: 12, paddingVertical: 14, alignItems: 'flex-start' }]}>
                <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: expiryRule === 'unverified' ? c.lilac : ruleStyle[expiryRule].bg, alignItems: 'center', justifyContent: 'center' }}><BellIcon color={expiryRule === 'unverified' ? c.primary : ruleStyle[expiryRule].fg} /></View>
                <View style={{ flex: 1 }}>
                  <Text style={s.rowTitle}>{expiryTitle}</Text>
                  <Text style={{ fontSize: 14, lineHeight: 20, color: c.sub, marginTop: 2 }}>{expiryText}{!expiry && expiryUnknown ? ' Tap to add it.' : ''}</Text>
                </View>
              </Pressable>
              {!!nextTripDate && (
                <Pressable accessibilityRole="button" onPress={() => nav.go('TripBuild')} style={[s.row, { gap: 12, paddingVertical: 14, alignItems: 'flex-start' }, s.divider]}>
                  <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.lilac, alignItems: 'center', justifyContent: 'center' }}><CheckIcon color={c.primary} /></View>
                  <View style={{ flex: 1 }}><Text style={s.rowTitle}>Next trip {formatDay(nextTripDate)}</Text><Text style={{ fontSize: 14, lineHeight: 20, color: c.sub, marginTop: 2 }}>Run Trip Check for every stop.</Text></View>
                </Pressable>
              )}
            </Card>
            <Text style={[s.h2, { marginTop: 20, marginBottom: 10 }]}>Rule changes</Text>
            <Card>
              <Text style={s.body}>{state.watchList.length > 0
                ? `No rule changes for the countries you watch since ${formatIsoDate(dataAsOf().date)}.`
                : 'Watch a country to hear when its entry rule changes.'}</Text>
            </Card>
            <Text style={[s.h2, { marginTop: 20, marginBottom: 10 }]}>Watching</Text>
            <Card style={{ paddingVertical: 4 }}>
              {state.watchList.map((code, i) => {
                const dest = getDestination(code);
                const entry = getRule(state.passport ?? '', code);
                return (
                  <View key={code} style={[s.row, { height: 64, gap: 12 }, i > 0 && s.divider]}>
                    <Pressable accessibilityRole="button" onPress={() => void openCountry(code)} style={[s.row, { flex: 1, gap: 12 }]}>
                      <RuleBadge code={code} entry={entry} />
                      <View style={{ flex: 1 }}><Text style={s.rowTitle}>{dest?.name ?? code}</Text><Text style={s.rowSub}>{ruleStyle[ruleOf(entry)].label}</Text></View>
                    </Pressable>
                    <Pressable accessibilityRole="button" accessibilityLabel={`Stop watching ${dest?.name ?? code}`} onPress={() => unwatch(code)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#8C88A0', fontSize: 20 }}>×</Text></Pressable>
                  </View>
                );
              })}
              <Pressable accessibilityRole="button" onPress={() => nav.go('PickCountry', { purpose: 'watch' })} style={[s.row, { height: 64, gap: 12 }, state.watchList.length > 0 && s.divider]}>
                <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.lilac, alignItems: 'center', justifyContent: 'center' }}><PlusIcon /></View>
                <Text style={[s.rowTitle, { color: c.primaryDark }]}>{state.watchList.length > 0 ? 'Watch another country' : 'Watch a country'}</Text>
              </Pressable>
            </Card>
          </>
        )}
      </ScrollView>
      <TabBar active="Alerts" nav={nav} />
    </View>
  );
}

/** Pick countries for the watch list or the Trip Check draft. */
export function PickCountry({ nav, purpose }: { nav: Nav; purpose: 'watch' | 'trip' }) {
  const { state, toggleWatch, setTripDraft } = useAppState();
  const [q, setQ] = useState('');
  const [limit, setLimit] = useState<string | null>(null);
  const selected = purpose === 'watch' ? state.watchList : state.tripDraft;
  const rows = listDestinations(state.passport ?? '').filter((d) => d.name.toLowerCase().includes(q.trim().toLowerCase()));
  function press(code: string) {
    if (purpose === 'watch') return toggleWatch(code);
    if (!selected.includes(code) && selected.length >= TRIP_MAX_STOPS) return setLimit(`A trip can have up to ${TRIP_MAX_STOPS} countries.`);
    setLimit(null);
    setTripDraft(toggle(selected, code));
  }
  return (
    <View style={[page, { paddingHorizontal: 16, paddingBottom: 16 }]}>
      <Header nav={nav} back />
      <Text style={[s.h1, { marginTop: 12 }]}>{purpose === 'watch' ? 'Watch countries' : 'Add stops'}</Text>
      <Text style={[s.body, { marginTop: 6, marginBottom: 12 }]}>{purpose === 'watch' ? 'We alert you when an entry rule changes.' : `Choose 2 to ${TRIP_MAX_STOPS} countries, in any order.`}</Text>
      <TextInput accessibilityLabel="Search countries" placeholder="Search countries" placeholderTextColor={c.sub} value={q} onChangeText={setQ}
        style={{ height: 52, borderRadius: 16, backgroundColor: c.white, paddingHorizontal: 16, fontSize: 16, color: c.ink, marginBottom: 12 }} />
      <ScrollView style={{ flex: 1 }}>
        {rows.map((d) => <Choice key={d.code} multi label={d.name} sub={`${d.region} · ${d.entry.verified ? ruleStyle[d.entry.rule].label : 'Not yet verified'}`} selected={selected.includes(d.code)} onPress={() => press(d.code)} />)}
        {rows.length === 0 && <Text style={[s.body, { textAlign: 'center', marginTop: 24 }]}>No country matches that search.</Text>}
      </ScrollView>
      <FieldError message={limit} />
      <Btn label="Done" onPress={nav.back} style={{ marginTop: 12, marginHorizontal: 8 }} />
    </View>
  );
}

export function Profile({ nav }: { nav: Nav }) {
  const { state } = useAppState();
  const billing = useBilling();
  const store = platformOf(Platform.OS);
  const passport = getPassport(state.passport);
  const second = getPassport(state.answers.secondPassport);
  const { expiry, firstName } = state.answers;

  async function onRestore() {
    const result = await billing.restore();
    if (!result.ok) {
      Alert.alert('Restore purchases', result.message ?? 'Purchases are not available in this build.');
      return;
    }
    Alert.alert('Restore purchases', result.isPro ? 'Passvio Pro is active on this account.' : 'No active purchases to restore.');
  }

  function openUrl(url: string, title: string) {
    Linking.openURL(url).catch(() => Alert.alert(title, 'Could not open that link.'));
  }

  async function onAlertSettings() {
    const granted = await requestPushPermission();
    if (granted) return Alert.alert('Alert settings', 'Notifications are on for Passvio.');
    Alert.alert('Alert settings', 'Notifications are off or not available in this build. You can turn them on in Settings.', [
      { text: 'Open Settings', onPress: () => { Linking.openSettings().catch(() => undefined); } },
      { text: 'OK', style: 'cancel' },
    ]);
  }

  function onDataSource() {
    const asOf = dataAsOf();
    Alert.alert('Where our data comes from', asOf.sample
      ? `This version shows sample data as of ${formatIsoDate(asOf.date)} while we connect a verified source. Always confirm entry rules with the embassy before you travel.`
      : `Rules as of ${formatIsoDate(asOf.date)}. Each rule shows the date it was last verified.`);
  }

  const settings: { label: string; onPress: () => void }[] = [
    ...(billing.isPro && !billing.isLifetime ? [{ label: 'Change plan or get Lifetime', onPress: () => void showPaywall('upgrade') }] : []),
    { label: 'Manage subscription', onPress: () => openUrl(subscriptionManagementUrl(store), 'Manage subscription') },
    { label: 'Restore purchases', onPress: () => void onRestore() },
    { label: 'Alert settings', onPress: () => void onAlertSettings() },
    { label: 'Saved data', onPress: () => nav.go('Offline') },
    { label: 'Where our data comes from', onPress: onDataSource },
    { label: 'Terms of Use', onPress: () => openUrl(getTermsOfUseUrl(), 'Terms of Use') },
    { label: 'Privacy Policy', onPress: () => openUrl(getPrivacyPolicyUrl(), 'Privacy Policy') },
    { label: 'Contact support', onPress: () => openUrl(`mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Passvio support')}`, 'Contact support') },
  ];

  return (
    <View style={page}>
      <ScrollView style={body} contentContainerStyle={{ paddingBottom: 16 }}>
        <Header title={firstName ? `Hi, ${firstName}` : 'Profile'} nav={nav} />
        <View style={[s.row, { backgroundColor: c.primary, borderRadius: 24, padding: 20, justifyContent: 'space-between', marginTop: 14 }]}>
          <View style={{ flexShrink: 1 }}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: c.white }}>Passvio Pro</Text>
            <Text style={{ fontSize: 13, color: c.onPrimarySub, marginTop: 2 }}>{billing.loading ? 'Checking subscription…' : billing.isLifetime ? 'Lifetime' : billing.isPro ? 'Active' : 'Free plan'}</Text>
          </View>
          <Pressable accessibilityRole="button" onPress={() => billing.isPro ? openUrl(subscriptionManagementUrl(store), 'Manage subscription') : void showPaywall('default')}
            style={{ height: 44, borderRadius: 14, backgroundColor: c.white, paddingHorizontal: 16, justifyContent: 'center' }}>
            <Text style={{ color: c.primaryDark, fontWeight: '700' }}>{billing.isPro ? 'Manage' : 'View plans'}</Text>
          </Pressable>
        </View>
        <Text style={[s.h2, { marginTop: 20, marginBottom: 10 }]}>My passports</Text>
        <Card style={{ paddingVertical: 4 }}>
          <Pressable accessibilityRole="button" accessibilityLabel="Change main passport" onPress={() => nav.go('PickPassport', { mode: 'change' })} style={[s.row, { height: 68, gap: 12 }]}>
            {passport && <Badge code={passport.code} bg={passport.bg} fg={passport.fg} />}
            <View style={{ flex: 1 }}><Text style={s.rowTitle}>{passport?.name ?? 'Choose your passport'}</Text><Text style={s.rowSub}>Main · tap to change</Text></View>
            <Text style={{ color: '#8C88A0', fontSize: 18 }}>›</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => nav.go('Expiry', { mode: 'profile' })} style={[s.row, { height: 56, gap: 12 }, s.divider]}>
            <Text style={{ flex: 1, fontSize: 16, fontWeight: '600', color: c.ink }}>Expiry</Text>
            <Text style={s.rowSub}>{expiry ? formatMonthYear(expiry) : 'Not set'}</Text>
            <Text style={{ color: '#8C88A0', fontSize: 18 }}>›</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => nav.go('SecondPassport', { mode: 'profile' })} style={[s.row, { height: 64, gap: 12 }, s.divider]}>
            {second
              ? <Badge code={second.code} bg={second.bg} fg={second.fg} />
              : <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.lilac, alignItems: 'center', justifyContent: 'center' }}><PlusIcon /></View>}
            <Text style={[s.rowTitle, { flex: 1, color: second ? c.ink : c.primaryDark }]}>{second ? `${second.name} (second)` : 'Add a second passport'}</Text>
            {!!second && <Text style={{ color: '#8C88A0', fontSize: 18 }}>›</Text>}
          </Pressable>
        </Card>
        <Text style={[s.h2, { marginTop: 20, marginBottom: 10 }]}>Settings</Text>
        <Card style={{ paddingVertical: 0 }}>
          {settings.map((row, i) => (
            <Pressable key={row.label} accessibilityRole="button" onPress={row.onPress} style={[s.row, { height: 56 }, i > 0 && s.divider]}>
              <Text style={{ flex: 1, fontSize: 16, fontWeight: '600', color: c.ink }}>{row.label}</Text><Text style={{ color: '#8C88A0', fontSize: 18 }}>›</Text>
            </Pressable>
          ))}
        </Card>
        <Text style={[s.rowSub, { marginTop: 14, textAlign: 'center' }]}>Support: {SUPPORT_EMAIL}</Text>
      </ScrollView>
      <TabBar active="Profile" nav={nav} />
    </View>
  );
}

/** Saved data: when the rules were last saved on this phone, and a manual refresh. */
export function Offline({ nav }: { nav: Nav }) {
  const { state, markDataSaved } = useAppState();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const saved = state.dataSavedAt ? new Date(state.dataSavedAt) : null;
  async function refresh() {
    if (busy) return;
    setBusy(true);
    setNote(null);
    try {
      const asOf = await refreshData();
      markDataSaved();
      setNote(`You have the latest rules we hold: ${asOf.sample ? 'sample data' : 'data'} as of ${formatIsoDate(asOf.date)}.`);
    } catch {
      setNote('Could not check for updates. Your saved rules still work.');
    } finally {
      setBusy(false);
    }
  }
  return (
    <View style={[page, { paddingHorizontal: 16, paddingBottom: 16 }]}>
      <Header nav={nav} back />
      <View style={[s.row, { gap: 10, backgroundColor: c.warnBg, borderRadius: 16, padding: 12, marginTop: 12 }]}>
        <Text style={{ flex: 1, fontSize: 14, fontWeight: '600', color: c.warn }}>
          {saved ? `Rules saved on this phone ${formatDay(toIsoDay(saved))} at ${String(saved.getHours()).padStart(2, '0')}:${String(saved.getMinutes()).padStart(2, '0')}.` : 'Rules are saved on this phone.'}
        </Text>
      </View>
      <Card style={{ flex: 1, marginTop: 12, alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <Text style={{ fontSize: 24, fontWeight: '800', color: c.ink, textAlign: 'center' }}>Works without a connection</Text>
        <Text style={[s.body, { textAlign: 'center', marginTop: 12 }]}>Your map uses the rules saved on this phone. Check for updates before you travel.</Text>
        <AsOf />
        {!!note && <Text style={[s.body, { textAlign: 'center', marginTop: 12, color: c.ok }]}>{note}</Text>}
      </Card>
      <Btn label={busy ? 'Checking…' : 'Check for updates'} onPress={() => void refresh()} style={{ marginTop: 16, marginHorizontal: 8 }} />
      <Btn label="Open saved map" kind="white" onPress={() => nav.go('Home')} style={{ marginTop: 12, marginHorizontal: 8 }} />
    </View>
  );
}

export function TripBuild({ nav }: { nav: Nav }) {
  const { state, setTripDraft, saveTrip, removeTrip } = useAppState();
  const passport = getPassport(state.passport);
  const stops = state.tripDraft;
  const [date, setDate] = useState<string | null>(state.answers.nextTripDate);
  const [tried, setTried] = useState(false);
  const stopError = tried ? validateTripStops(stops.length) : null;
  const dateError = date ? validateTripDate(date, new Date()) : null;
  function check() {
    setTried(true);
    if (validateTripStops(stops.length) || dateError) return;
    const trip = saveTrip(stops, date);
    nav.go('TripResult', { stops: trip.stops, date: trip.date });
  }
  return (
    <View style={[page, { paddingHorizontal: 16, paddingBottom: 16 }]}>
      <Header nav={nav} back />
      <Text style={[s.h1, { marginTop: 14 }]}>Trip Check</Text>
      <Text style={[s.body, { marginTop: 6, marginBottom: 16 }]}>Add 2 to {TRIP_MAX_STOPS} stops. We check each one against your {passport?.name ?? ''} passport{state.answers.secondPassport ? ' and your second passport' : ''}.</Text>
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled">
        <Text style={[s.rowSub, { fontWeight: '700', marginBottom: 6 }]}>Trip date (optional)</Text>
        <DateField label="Trip date" value={date} onChange={setDate} error={dateError} />
        {!!date && <Pressable accessibilityRole="button" onPress={() => setDate(null)} style={{ height: 36, justifyContent: 'center' }}><Text style={{ color: c.primary, fontWeight: '600' }}>Clear date</Text></Pressable>}
        <Card style={{ paddingVertical: 4, marginTop: 12, borderWidth: 2, borderColor: stopError ? c.badDot : 'transparent' }}>
          {stops.map((code, i) => (
            <View key={code} style={[s.row, { height: 72, gap: 12 }, i > 0 && s.divider]}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.primary, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: c.white, fontWeight: '700', fontSize: 13 }}>{i + 1}</Text></View>
              <View style={{ flex: 1 }}><Text style={s.rowTitle}>{getDestination(code)?.name ?? code}</Text><Text style={s.rowSub}>{getDestination(code)?.region ?? ''}</Text></View>
              <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${getDestination(code)?.name ?? code}`} onPress={() => setTripDraft(stops.filter((x) => x !== code))} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#8C88A0', fontSize: 20 }}>×</Text></Pressable>
            </View>
          ))}
          {stops.length === 0 && <Text style={[s.body, { textAlign: 'center', paddingVertical: 24 }]}>No stops yet. Add your first one.</Text>}
          {stops.length < TRIP_MAX_STOPS && (
            <Pressable accessibilityRole="button" onPress={() => nav.go('PickCountry', { purpose: 'trip' })} style={[s.row, { height: 64, gap: 12 }, stops.length > 0 && s.divider]}>
              <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: c.lilac, alignItems: 'center', justifyContent: 'center' }}><PlusIcon size={16} /></View>
              <Text style={[s.rowTitle, { color: c.primaryDark }]}>Add a stop</Text>
            </Pressable>
          )}
        </Card>
        <FieldError message={stopError} />
        {state.trips.length > 0 && <Text style={[s.h2, { marginTop: 20, marginBottom: 10 }]}>Recent checks</Text>}
        {state.trips.length > 0 && (
          <Card style={{ paddingVertical: 4 }}>
            {state.trips.slice(0, 5).map((t, i) => (
              <View key={t.id} style={[s.row, { minHeight: 60, gap: 8 }, i > 0 && s.divider]}>
                <Pressable accessibilityRole="button" onPress={() => nav.go('TripResult', { stops: t.stops, date: t.date })} style={{ flex: 1, paddingVertical: 10 }}>
                  <Text style={s.rowTitle} numberOfLines={1}>{t.stops.map((x) => getDestination(x)?.name ?? x).join(', ')}</Text>
                  <Text style={s.rowSub}>{t.date ? `Trip ${formatDay(t.date)}` : 'No date'}</Text>
                </Pressable>
                <Pressable accessibilityRole="button" accessibilityLabel="Delete this check" onPress={() => removeTrip(t.id)} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#8C88A0', fontSize: 20 }}>×</Text></Pressable>
              </View>
            ))}
          </Card>
        )}
      </ScrollView>
      <Btn label="Check my trip" onPress={check} style={{ marginHorizontal: 8, marginTop: 12 }} />
    </View>
  );
}

export function TripResult({ nav, stops, date }: { nav: Nav; stops: string[]; date: string | null }) {
  const { state, watchMany } = useAppState();
  const requireFeature = useRequire();
  const held = [state.passport, state.answers.secondPassport].filter((p): p is string => !!p);
  const inputs = stops.map((code) => {
    const entry = bestEntry(held, code);
    return { code, name: getDestination(code)?.name ?? code, rule: ruleOf(entry), viaPassport: entry.passport, entry };
  });
  const result = tripVerdict(inputs, { tripDate: date, expiry: state.answers.expiry });
  const allWatched = stops.every((code) => state.watchList.includes(code));
  const tone = result.verdict === 'ready' ? c.ok : result.verdict === 'action' ? c.primary : c.sub2;
  return (
    <View style={[page, { paddingHorizontal: 16, paddingBottom: 16 }]}>
      <Header nav={nav} back />
      <ScrollView style={{ flex: 1, marginTop: 12 }}>
        <View style={{ backgroundColor: tone, borderRadius: 24, padding: 20 }}>
          <Text style={{ fontSize: 13, fontWeight: '600', color: c.onPrimarySub }}>{stops.length} stops checked{date ? ` · trip ${formatDay(date)}` : ''}</Text>
          <Text style={{ fontSize: 26, fontWeight: '800', color: c.white, marginTop: 2 }}>{result.title}</Text>
          <Text style={{ fontSize: 14, lineHeight: 20, color: c.white, marginTop: 6 }}>{result.detail}</Text>
          <AsOf light />
        </View>
        {result.stops.map((stop, i) => {
          const entry = inputs[i].entry;
          const via = stop.viaPassport !== state.passport ? getPassport(stop.viaPassport) : null;
          return (
            <Pressable key={stop.code} accessibilityRole="button" onPress={() => nav.go('Country', { code: stop.code })}>
              <Card style={{ marginTop: 12 }}>
                <View style={[s.row, { gap: 12 }]}>
                  <Text style={{ flex: 1, fontSize: 17, fontWeight: '800', color: c.ink }}>{i + 1}. {stop.name}</Text>
                  <Pill rule={stop.status === 'ready' ? 'free' : stop.status === 'action' ? 'arrival' : 'unverified'}
                    text={stop.status === 'ready' ? 'Ready' : stop.status === 'action' ? 'Action needed' : 'Not yet verified'} />
                </View>
                <Text style={{ fontSize: 14, color: c.sub2, marginTop: 10 }}>{stop.advice}</Text>
                {entry.verified && <Text style={{ fontSize: 14, color: c.sub2, marginTop: 6 }}>{ruleStyle[entry.rule].label}, {entry.stay}</Text>}
                {entry.verified && !!entry.validity && <Text style={{ fontSize: 14, color: c.sub2, marginTop: 6 }}>Passport validity: {entry.validity}</Text>}
                {!!via && <Text style={{ fontSize: 13, fontWeight: '700', color: c.primaryDark, marginTop: 6 }}>Using your {via.name} passport</Text>}
                <AsOf entry={entry} />
              </Card>
            </Pressable>
          );
        })}
      </ScrollView>
      <Btn label={allWatched ? 'Watching every stop' : 'Watch these countries for changes'} kind={allWatched ? 'soft' : 'primary'} disabled={allWatched}
        onPress={() => void requireFeature('watchList', () => watchMany(stops))} style={{ marginTop: 12, marginHorizontal: 8 }} />
    </View>
  );
}
