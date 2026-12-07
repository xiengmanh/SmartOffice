import { Platform, NativeModules, TurboModuleRegistry } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';

// Runtime hiện tại có mô-đun NFC native không? KHÔNG require thư viện NFC ở đây (nạp thiếu mô-đun sẽ ném lỗi).
// Expo Go (StoreClient), web và iOS đều trả false: NFC thật chỉ được hỗ trợ trong Development Build trên Android.
export function isNativeNfcRuntime() {
  if (Platform.OS !== 'android') return false;
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return false;
  try { return Boolean(TurboModuleRegistry.get('NfcManager') || NativeModules?.NfcManager); } catch { return false; }
}
