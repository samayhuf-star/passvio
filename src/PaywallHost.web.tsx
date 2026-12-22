import React, { useEffect, useRef, useState } from 'react';
import { Modal, View } from 'react-native';
import { useBilling } from './billing/BillingProvider';
import { closePaywall, subscribePaywall, type PaywallRequest } from './paywallBus';
import { CustomPaywall } from './screens/CustomPaywall';
import { c } from './theme';

export { showPaywall } from './paywallBus';

/** Web preview only: RevenueCat's paywall is native, so the web build shows our own paywall screen. */
export function PaywallHost() {
  const billing = useBilling();
  const [request, setRequest] = useState<PaywallRequest | null>(null);
  const closing = useRef(false);
  useEffect(() => subscribePaywall((r) => { closing.current = false; setRequest(r); }), []);
  return (
    <Modal visible={!!request} animationType="slide" onRequestClose={() => {
        if (!request || closing.current) return;
        closing.current = true;
        closePaywall(billing.isPro);
      }}>
      <View style={{ flex: 1, backgroundColor: c.white, paddingTop: 12 }}>
        {request && (
          <CustomPaywall key={request.id} offering={request.offering} onDone={(purchased) => {
            if (closing.current) return;
            closing.current = true;
            closePaywall(purchased || billing.isPro);
          }} />
        )}
      </View>
    </Modal>
  );
}
