import { useEffect, useState, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import { useStore } from 'react-redux';
import { useServices } from '../services/ServicesProvider';
import { createCheckinFlow } from '../nfc/checkinFlow';

// Tạo một flow NFC check-in cho vòng đời màn hình. Logic nằm trong flow (không trong component).
export function useNfcCheckin() {
  const services = useServices();
  const store = useStore();
  const [flow] = useState(() => createCheckinFlow({
    nfc: services.nfc,
    checkin: services.checkin,
    scanTimeoutMs: services.config.nfcScanTimeoutMs,
    isOnline: () => { const app = store.getState().app; return app.online && app.scenario !== 'offline'; },
    onUnauthorized: () => services.expire(),
  }));
  const state = useSyncExternalStore(flow.subscribe, flow.getState);

  useEffect(() => {
    flow.checkDevice();
    // Người dùng thường bật NFC trong Cài đặt rồi quay lại: kiểm tra lại khi ứng dụng active trở lại.
    const subscription = AppState.addEventListener('change', next => {
      if (next === 'active' && ['disabled', 'unavailable', 'ready'].includes(flow.getState().status)) flow.checkDevice();
    });
    return () => { subscription.remove(); flow.dispose(); };
  }, [flow]);

  return { flow, state, adapterKind: services.nfc.kind, demoControl: services.nfcDemo, demoMode: services.config.mode === 'demo', openSettings: () => services.nfc.openSettings() };
}
