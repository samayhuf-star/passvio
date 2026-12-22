import type { OfferingId } from './billing/plans';

// Shared between PaywallHost.tsx (native, RevenueCat paywall) and PaywallHost.web.tsx (web preview).

export type PaywallRequest = { id: number; offering: OfferingId; resolve: (purchased: boolean) => void };

type Listener = (request: PaywallRequest | null) => void;

let current: PaywallRequest | null = null;
let nextId = 1;
const listeners = new Set<Listener>();

function emit() {
  for (const l of listeners) l(current);
}

/** Open the paywall. Resolves true when the user has Pro after it closes. */
export function showPaywall(offering: OfferingId = 'default'): Promise<boolean> {
  if (current) return new Promise((resolve) => {
    const previous = current!;
    const chained = previous.resolve;
    previous.resolve = (v) => { chained(v); resolve(v); };
  });
  return new Promise((resolve) => {
    current = { id: nextId++, offering, resolve };
    emit();
  });
}

export function closePaywall(purchased: boolean): void {
  const request = current;
  current = null;
  emit();
  request?.resolve(purchased);
}

export function subscribePaywall(listener: Listener): () => void {
  listeners.add(listener);
  listener(current);
  return () => { listeners.delete(listener); };
}

/** Close button is shown immediately. Kept at 0 so tests can assert there is no delay. */
export const CLOSE_BUTTON_DELAY_MS = 0;
