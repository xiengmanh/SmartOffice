import React from 'react';
import { View, ActivityIndicator } from 'react-native';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import Login from '../screens/LoginScreen';
import Dashboard from '../screens/DashboardScreen';
import Rooms from '../screens/RoomsScreen';
import Detail from '../screens/RoomDetailScreen';
import Booking from '../screens/BookingScreen';
import MyBookings from '../screens/MyBookingsScreen';
import Profile from '../screens/ProfileScreen';
import NfcCheckin from '../screens/NfcCheckinScreen';
import Devices from '../screens/DevicesScreen';
import AdminStack from './AdminNavigator';
import config from '../config/appConfig';
import { ModeBanner, BrandMark, AppText, Icon } from '../components/UI';
import { colors, spacing, type } from '../theme';
const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

const stackOptions = {
  headerStyle: { backgroundColor: colors.bg }, headerTintColor: colors.ink, headerShadowVisible: false,
  headerTitleStyle: { fontSize: 17, fontWeight: '700', color: colors.ink }, headerBackButtonDisplayMode: 'minimal',
  contentStyle: { backgroundColor: colors.bg },
};
function RoomsStack() {
  return <Stack.Navigator screenOptions={stackOptions}>
    <Stack.Screen name="RoomsList" component={Rooms} options={{ headerShown: false }} />
    <Stack.Screen name="RoomDetail" component={Detail} options={{ title: 'Chi tiết phòng' }} />
    <Stack.Screen name="Booking" component={Booking} options={{ title: 'Đặt phòng' }} />
  </Stack.Navigator>;
}

function TabIcon({ name, color, focused }) {
  return <View style={{ width: 56, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? colors.primarySoft : 'transparent' }}>
    <Icon name={name} size={21} color={color} />
  </View>;
}
function MainTabs() {
  const insets = useSafeAreaInsets();
  const tabs = [['HomeTab', 'Trang chủ', 'home', Dashboard], ['RoomsTab', 'Phòng', 'grid', RoomsStack], ['BookingsTab', 'Lịch', 'calendar', MyBookings], ['ProfileTab', 'Hồ sơ', 'user', Profile]];
  return <Tab.Navigator screenOptions={{
    headerShown: false, tabBarActiveTintColor: colors.onPrimarySoft, tabBarInactiveTintColor: colors.muted,
    tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 68 + insets.bottom, paddingTop: spacing.sm },
    tabBarLabelStyle: { ...type.caption, fontWeight: '600', marginTop: 2 },
  }}>
    {tabs.map(([name, title, icon, component]) => <Tab.Screen name={name} key={name} component={component} options={{ title, tabBarIcon: ({ color, focused }) => <TabIcon name={icon} color={color} focused={focused} /> }} />)}
  </Tab.Navigator>;
}

export default function AppNavigator() {
  const status = useSelector(state => state.auth.status);
  const appRole = useSelector(state => state.auth.user?.appRole);
  const userId = useSelector(state => state.auth.user?.id);
  if (status === 'booting') return <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.lg, backgroundColor: colors.bg }} accessibilityLiveRegion="polite">
    <BrandMark size={56} /><ActivityIndicator color={colors.primary} /><AppText variant="small" color={colors.textSecondary}>Đang kiểm tra phiên...</AppText>
  </View>;
  return <View style={{ flex: 1 }}><ModeBanner /><NavigationContainer theme={{ ...DefaultTheme, colors: { ...DefaultTheme.colors, background: colors.bg, primary: colors.primary, text: colors.ink, card: colors.surface, border: colors.border } }}>
    {/* key theo vai trò + tài khoản: đổi tài khoản/vai trò luôn dựng lại cây điều hướng, không giữ route của phiên trước. */}
    <Stack.Navigator key={`${appRole || 'guest'}:${userId || ''}`} screenOptions={{ headerShown: false }}>{status === 'authenticated' && appRole === 'admin' ? <Stack.Group>
      <Stack.Screen name="Admin">{() => <AdminStack stackOptions={stackOptions} />}</Stack.Screen>
    </Stack.Group> : status === 'authenticated' && appRole === 'employee' ? <Stack.Group>
      <Stack.Screen name="Main" component={MainTabs} />
      <Stack.Screen name="Devices" component={Devices} options={{ ...stackOptions, headerShown: true, title: 'Thiết bị trong văn phòng' }} />
      {/* NFC đã ra khỏi phạm vi sản phẩm: màn hình chỉ được đăng ký khi bật cờ EXPO_PUBLIC_FEATURE_NFC (mặc định tắt). */}
      {config.features.nfcCheckin ? <Stack.Screen name="NfcCheckin" component={NfcCheckin} options={{ ...stackOptions, headerShown: true, title: 'Check-in NFC (thử nghiệm)' }} /> : null}
    </Stack.Group> : <Stack.Screen name="Login" component={Login} />}</Stack.Navigator>
  </NavigationContainer></View>;
}
