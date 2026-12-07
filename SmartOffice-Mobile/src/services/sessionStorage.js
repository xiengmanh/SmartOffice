import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

const tokenKey = 'smartoffice.access-token';
const userKey = 'smartoffice.user';
// Web chỉ giữ trong memory, không đưa vào localStorage.
let webToken = null;
let webUser = null;
const isWeb = Platform.OS === 'web';
// `user` chỉ gồm trường hiển thị (id, fullName, email, role), không có mật khẩu/token. Backend chưa có endpoint hồ sơ nên
// phải lưu cạnh token để khôi phục phiên khi mở lại app.
export const sessionStorage = {
  read: () => isWeb ? Promise.resolve(webToken) : SecureStore.getItemAsync(tokenKey),
  write: token => isWeb ? Promise.resolve(webToken = token) : SecureStore.setItemAsync(tokenKey, token),
  readUser: async () => {
    const raw = isWeb ? webUser : await SecureStore.getItemAsync(userKey);
    try { const user = raw ? JSON.parse(raw) : null; return user && typeof user.id === 'string' && typeof user.fullName === 'string' ? user : null; } catch { return null; }
  },
  writeUser: user => { const raw = JSON.stringify({ id: user.id, fullName: user.fullName, email: user.email, role: user.role }); return isWeb ? Promise.resolve(webUser = raw) : SecureStore.setItemAsync(userKey, raw); },
  clear: async () => {
    webToken = null; webUser = null;
    if (!isWeb) await Promise.all([SecureStore.deleteItemAsync(tokenKey), SecureStore.deleteItemAsync(userKey)]);
  },
};
