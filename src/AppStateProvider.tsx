import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { recordCountryCheck } from './access';
import { DEFAULT_STATE, parseState, toggle, type Answers, type AppState, type SavedTrip } from './appState';
import { TRIP_MAX_STOPS } from './validation';

const KEY = 'passvio:state:v1';

type Actions = {
  setPassport: (code: string) => void;
  setAnswers: (patch: Partial<Answers>) => void;
  completeOnboarding: () => void;
  toggleWatch: (code: string) => void;
  watchMany: (codes: string[]) => void;
  unwatch: (code: string) => void;
  setTripDraft: (codes: string[]) => void;
  saveTrip: (stops: string[], date: string | null) => SavedTrip;
  removeTrip: (id: string) => void;
  recordCheck: (code: string) => void;
  markDataSaved: () => void;
};

type Ctx = { ready: boolean; state: AppState } & Actions;

const AppStateContext = createContext<Ctx | null>(null);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<AppState>(DEFAULT_STATE);
  const loaded = useRef(false);

  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(KEY)
      .catch(() => null)
      .then((raw) => {
        if (!active) return;
        const parsed = parseState(raw);
        loaded.current = true;
        setState({ ...parsed, dataSavedAt: parsed.dataSavedAt ?? new Date().toISOString() });
        setReady(true);
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (!loaded.current) return;
    AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => undefined);
  }, [state]);

  const update = useCallback((fn: (prev: AppState) => AppState) => setState(fn), []);

  const actions = useMemo<Actions>(() => ({
    setPassport: (code) => update((p) => ({
      ...p,
      passport: code,
      answers: p.answers.secondPassport === code ? { ...p.answers, secondPassport: null } : p.answers,
    })),
    setAnswers: (patch) => update((p) => ({ ...p, answers: { ...p.answers, ...patch } })),
    completeOnboarding: () => update((p) => ({
      ...p,
      onboardingDone: true,
      tripDraft: p.tripDraft.length ? p.tripDraft : p.answers.nextTripStops.slice(0, TRIP_MAX_STOPS),
    })),
    toggleWatch: (code) => update((p) => ({ ...p, watchList: toggle(p.watchList, code) })),
    watchMany: (codes) => update((p) => ({ ...p, watchList: [...p.watchList, ...codes.filter((c) => !p.watchList.includes(c))] })),
    unwatch: (code) => update((p) => ({ ...p, watchList: p.watchList.filter((c) => c !== code) })),
    setTripDraft: (codes) => update((p) => ({ ...p, tripDraft: codes.slice(0, TRIP_MAX_STOPS) })),
    saveTrip: (stops, date) => {
      const trip: SavedTrip = { id: `${Date.now()}`, stops, date, checkedAt: new Date().toISOString() };
      update((p) => ({ ...p, trips: [trip, ...p.trips].slice(0, 10) }));
      return trip;
    },
    removeTrip: (id) => update((p) => ({ ...p, trips: p.trips.filter((t) => t.id !== id) })),
    recordCheck: (code) => update((p) => ({ ...p, checkLog: recordCountryCheck(p.checkLog, code, new Date()) })),
    markDataSaved: () => update((p) => ({ ...p, dataSavedAt: new Date().toISOString() })),
  }), [update]);

  const value = useMemo<Ctx>(() => ({ ready, state, ...actions }), [ready, state, actions]);
  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
}

export function useAppState(): Ctx {
  const value = useContext(AppStateContext);
  if (!value) throw new Error('useAppState must be used within AppStateProvider');
  return value;
}
