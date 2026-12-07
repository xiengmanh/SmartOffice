import React from 'react';
import { View } from 'react-native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import AdminDashboard from '../screens/admin/AdminDashboardScreen';
import AdminUsers from '../screens/admin/AdminUsersScreen';
import AdminRooms from '../screens/admin/AdminRoomsScreen';
import AdminDevices from '../screens/admin/AdminDevicesScreen';
import AdminBookings from '../screens/admin/AdminBookingsScreen';
import Profile from '../screens/ProfileScreen';
import { Icon } from '../components/UI';
import { colors, spacing, type } from '../theme';
import { isAdmin } from '../auth/roles';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function TabIcon({ name, color, focused }) {
  return <View style={{ width: 52, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: focused ? colors.primarySoft : 'transparent' }}><Icon name={name} size={20} color={color} /></View>;
}
// Lớp bảo vệ giao diện thứ hai: dù navigator này chỉ được dựng cho Admin, mọi màn hình quản trị vẫn tự kiểm tra vai trò.
// Phân quyền thật do Backend thực thi; đây chỉ để Employee không bao giờ nhìn thấy giao diện quản trị.
function guarded(Component) {
  return function Guarded(props) { return useSelector(state => isAdmin(state.auth.user)) ? <Component {...props} /> : null; };
}
const tabs = [
  ['AdminHomeTab', 'Tổng quan', 'activity', guarded(AdminDashboard)],
  ['AdminUsersTab', 'Tài khoản', 'users', guarded(AdminUsers)],
  ['AdminRoomsTab', 'Phòng', 'layout', guarded(AdminRooms)],
  ['AdminDevicesTab', 'Thiết bị', 'sun', guarded(AdminDevices)],
  ['AdminBookingsTab', 'Lịch đặt', 'calendar', guarded(AdminBookings)],
];
function AdminTabs() {
  const insets = useSafeAreaInsets();
  return <Tab.Navigator screenOptions={{
    headerShown: false, tabBarActiveTintColor: colors.onPrimarySoft, tabBarInactiveTintColor: colors.muted,
    tabBarStyle: { backgroundColor: colors.surface, borderTopColor: colors.border, height: 68 + insets.bottom, paddingTop: spacing.sm },
    tabBarLabelStyle: { ...type.caption, fontWeight: '600', marginTop: 2 },
  }}>
    {tabs.map(([name, title, icon, component]) => <Tab.Screen name={name} key={name} component={component} options={{ title, tabBarIcon: ({ color, focused }) => <TabIcon name={icon} color={color} focused={focused} /> }} />)}
  </Tab.Navigator>;
}
export default function AdminStack({ stackOptions }) {
  return <Stack.Navigator screenOptions={{ headerShown: false }}>
    <Stack.Screen name="AdminMain" component={AdminTabs} />
    <Stack.Screen name="AdminProfile" component={guarded(Profile)} options={{ ...stackOptions, headerShown: true, title: 'Hồ sơ quản trị' }} />
  </Stack.Navigator>;
}
