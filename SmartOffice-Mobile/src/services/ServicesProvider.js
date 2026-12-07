import React, { createContext, useContext, useEffect, useState } from 'react';
import { useDispatch, useStore } from 'react-redux';
import NetInfo from '@react-native-community/netinfo';
import config from '../config/appConfig';
import { createApiClient, AppError } from './apiClient';
import { createMockAdapter } from './mockAdapter';
import { createRealAdapter } from './realAdapter';
import createAuthService from './authService';
import createRoomService from './roomService';
import createBookingService from './bookingService';
import createCheckinService from './checkinService';
import createDeviceService from './deviceService';
import { createDemoNfcControl } from '../nfc/demoControl';
import { createMockNfcAdapter } from '../nfc/mockNfcAdapter';
import { createNativeNfcAdapter } from '../nfc/nativeNfcAdapter';
import { chooseNfcKind } from '../nfc/select';
import { isNativeNfcRuntime } from '../nfc/runtime';
import { Platform, AppState } from 'react-native';
import { sessionStorage } from './sessionStorage';
import { signedIn, signedOut, networkChanged, linkChanged } from '../store';
import { createConnectivity } from './connectivity';
import { validatePasswordChange } from '../utils/validation';
import { isTokenExpired } from '../utils/jwt';
import createAdminService from './adminService';
import { resolveRole } from '../auth/roles';

const Context = createContext(null);
function createServices(dispatch, store) {
    let lastVerify = 0;
    let services;
    let token = null;
    let generation = 0;
    const SESSION_ENDED = { tone: 'warning', message: 'Phiên đăng nhập đã hết hạn hoặc không còn hiệu lực. Vui lòng đăng nhập lại.' };
    // Chỉ giải thích "vì sao bị đăng xuất" khi người dùng đang ở trong phiên; mở app lần đầu chưa có phiên thì không có gì để giải thích.
    const expire = notice => { const had = store.getState().auth.status === 'authenticated'; generation++; token = null; sessionStorage.clear().catch(() => {}); dispatch(signedOut(had ? (notice?.message ? notice : SESSION_ENDED) : undefined)); };
    // Theo dõi kết nối Backend (REAL). DEMO không có Backend nên không có gì để theo dõi và không bao giờ đổi chế độ.
    const connectivity = config.mode === 'demo' ? null : createConnectivity({ baseUrl: config.baseUrl, onChange: phase => dispatch(linkChanged(phase)) });
    const nfcControl = createDemoNfcControl();
    const adapter = config.mode === 'demo' ? createMockAdapter({ getScenario: () => store.getState().app.scenario, nfcControl })
      : createRealAdapter(createApiClient({ config, getToken: () => token, onUnauthorized: () => expire(), onReachable: () => connectivity?.reportReachable(), onNetworkFailure: () => connectivity?.reportFailure() }), config.contract, { getUserId: () => store.getState().auth.user?.id ?? null });
    const auth = createAuthService(adapter);
    // NFC: tính năng thử nghiệm, TẮT mặc định (config.features.nfcCheckin). Khi tắt không dựng adapter NFC nào.
    // Khi bật: thẻ giả chỉ khi app DEMO; NFC thật chỉ trong Development Build Android. Không nạp thư viện NFC ở đây.
    const nfcOn = config.features.nfcCheckin;
    const nfcKind = nfcOn ? chooseNfcKind({ nfcMode: config.nfcMode, appMode: config.mode, nativeAvailable: isNativeNfcRuntime() }) : null;
    const nfc = !nfcOn ? null : nfcKind === 'mock' ? createMockNfcAdapter({ control: nfcControl }) : createNativeNfcAdapter({ platform: Platform.OS });
    services = {
      config, auth, connectivity, rooms: createRoomService(adapter), bookings: createBookingService(adapter),
      devices: createDeviceService(adapter, { ackTimeoutMs: config.deviceAckTimeoutMs }),
      // Quản trị: kiểm tra vai trò ở tầng service (lớp bảo vệ giao diện). Backend mới là nơi thực thi phân quyền thật.
      admin: createAdminService(adapter, { getRole: () => store.getState().auth.user?.appRole ?? null, getUserId: () => store.getState().auth.user?.id ?? null }),
      nfc, nfcDemo: nfcKind === 'mock' ? nfcControl : null, checkin: createCheckinService(adapter),
      async login(input) {
        const current = ++generation;
        const result = await auth.login(input);
        if (current !== generation) return;
        // Vai trò lấy từ phản hồi Backend và đối chiếu với claim JWT; sai/thiếu → từ chối TRƯỚC khi lưu phiên.
        const appRole = resolveRole(result.user, result.accessToken, { demo: config.mode === 'demo' });
        if (config.mode !== 'demo') { await sessionStorage.write(result.accessToken); await sessionStorage.writeUser(result.user); }
        if (current !== generation) return;
        token = result.accessToken;
        dispatch(signedIn({ ...result.user, appRole }));
      },
      // Đổi mật khẩu: Backend KHÔNG thu hồi JWT cũ, nên Mobile chủ động kết thúc phiên cục bộ và bắt đăng nhập lại bằng mật khẩu mới.
      account: {
        async changePassword(form) {
          const check = validatePasswordChange(form);
          if (check.errors) { const error = new AppError('VALIDATION', check.error, 0); error.fields = check.errors; throw error; }
          await adapter.changePassword({ currentPassword: form.currentPassword, newPassword: form.newPassword });
          await services.logout({ tone: 'success', message: 'Đã đổi mật khẩu. Vui lòng đăng nhập lại bằng mật khẩu mới.' });
        },
      },
      // Đối chiếu phiên với Backend (khi quay lại ứng dụng hoặc sau lỗi 403): tài khoản bị khóa → 401 (client tự đăng xuất); vai trò đổi → đăng nhập lại.
      async verifySession() {
        if (config.mode === 'demo' || !token || store.getState().auth.status !== 'authenticated') return;
        const now = Date.now(); if (now - lastVerify < 10000) return; lastVerify = now;
        const current = generation;
        try {
          const fresh = await auth.profile();
          if (current !== generation) return;
          const role = resolveRole(fresh, token, { demo: false });
          if (role !== store.getState().auth.user?.appRole) await services.logout({ tone: 'warning', message: 'Quyền của tài khoản đã thay đổi. Vui lòng đăng nhập lại.' });
        } catch (error) {
          if (current !== generation) return;
          if (error.code === 'ROLE_MISMATCH' || error.code === 'ROLE_INVALID') await services.logout({ tone: 'warning', message: 'Quyền của tài khoản đã thay đổi. Vui lòng đăng nhập lại.' });
        }
      },
      async logout(notice) { generation++; token = null; dispatch(signedOut(notice?.message ? notice : undefined)); adapter.reset?.(); nfcControl.reset(); await sessionStorage.clear(); },
      async restore(isActive) {
        const current = generation;
        if (config.mode === 'demo') { if (isActive()) dispatch(signedOut()); return; }
        token = await sessionStorage.read();
        // Hết hạn JWT → bắt đăng nhập lại ngay (không chờ 401 ở request đầu). Không xác minh chữ ký: việc đó của server.
        if (token && isTokenExpired(token)) { token = null; await sessionStorage.clear().catch(() => {}); if (isActive()) dispatch(signedOut(SESSION_ENDED)); return; }
        if (!token) { await sessionStorage.clear().catch(() => {}); if (isActive()) dispatch(signedOut()); return; }
        // Backend chưa có endpoint hồ sơ: khôi phục từ user đã lưu cùng token; có endpoint (contract.paths.profile) thì hỏi server.
        const user = config.contract.paths.profile ? await auth.profile() : await sessionStorage.readUser();
        if (!user) { token = null; await sessionStorage.clear().catch(() => {}); if (isActive()) dispatch(signedOut()); return; }
        // Người dùng lưu trên máy không phải bằng chứng: vai trò phải khớp claim trong token, nếu không bắt đăng nhập lại.
        let appRole = null;
        try { appRole = resolveRole(user, token, { demo: false }); } catch { token = null; await sessionStorage.clear().catch(() => {}); if (isActive()) dispatch(signedOut()); return; }
        if (isActive() && current === generation) dispatch(signedIn({ ...user, appRole }));
      },
      expire,
    };
    return services;
}
export function ServicesProvider({ children }) {
  const dispatch = useDispatch();
  const store = useStore();
  const [services] = useState(() => createServices(dispatch, store));
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        await services.restore(() => active);
      } catch (error) {
        const offline = error?.code === 'NETWORK' || error?.code === 'TIMEOUT';
        if (active) services.expire(offline ? { tone: 'warning', message: 'Chưa kết nối được hệ thống để khôi phục phiên. Vui lòng đăng nhập lại khi có kết nối.' } : undefined);
      }
    })();
    services.connectivity?.start();
    const appState = AppState.addEventListener('change', next => { if (next === 'active') { services.connectivity?.check(); services.verifySession(); } });
    const unsubscribe = NetInfo.addEventListener(state => dispatch(networkChanged(state.isConnected !== false && state.isInternetReachable !== false)));
    return () => { active = false; unsubscribe(); appState.remove(); services.connectivity?.stop(); };
  }, [dispatch, services]);
  return <Context.Provider value={services}>{children}</Context.Provider>;
}
export const useServices = () => useContext(Context);
