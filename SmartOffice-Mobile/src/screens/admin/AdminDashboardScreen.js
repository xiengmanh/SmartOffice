import React from 'react';
import { View, Pressable } from 'react-native';
import { useSelector } from 'react-redux';
import { Page, Card, AppText, Avatar, SectionHeader, StatusPill, ResourceState, Icon } from '../../components/UI';
import { StatCard } from '../../components/AdminUI';
import { EnvironmentOverview } from '../../components/Environment';
import { colors, spacing, styles as s } from '../../theme';
import { useServices } from '../../services/ServicesProvider';
import { useResource } from '../../hooks/useResource';

const CONNECTION = {
  connected: { tone: 'success', icon: 'check-circle', label: 'Đã kết nối' },
  degraded: { tone: 'warning', icon: 'alert-triangle', label: 'Kết nối một phần' },
  offline: { tone: 'danger', icon: 'wifi-off', label: 'Mất kết nối' },
  unknown: { tone: 'neutral', icon: 'help-circle', label: 'Chưa có dữ liệu' },
};
const SECTION_LABEL = { rooms: 'Phòng', devices: 'Thiết bị', users: 'Người dùng', bookings: 'Lịch đặt' };
const STATE_PILL = { ok: { tone: 'success', label: 'Đã tải' }, error: { tone: 'danger', label: 'Lỗi' }, unavailable: { tone: 'neutral', label: 'Chưa khả dụng' } };

function Shortcut({ icon, label, onPress }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`Mở ${label}`} onPress={onPress}
    style={({ pressed }) => [{ flexGrow: 1, flexBasis: '45%', minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.lg, borderRadius: 12, backgroundColor: pressed ? colors.surfaceMuted : colors.surface, borderWidth: 1, borderColor: colors.border }]}>
    <Icon name={icon} size={18} color={colors.primary} /><AppText variant="label" style={{ flex: 1 }} numberOfLines={1}>{label}</AppText><Icon name="chevron-right" size={16} color={colors.muted} />
  </Pressable>;
}

export default function AdminDashboardScreen({ navigation }) {
  const services = useServices();
  const user = useSelector(state => state.auth.user);
  const demo = services.config.mode === 'demo';
  const version = useSelector(state => state.app.bookingVersion); // đổi khi lịch đặt thay đổi → số liệu được tải lại
  const resource = useResource(() => services.admin.overview(), version);
  const data = resource.data;
  const connection = CONNECTION[data?.connection || 'unknown'];

  return <Page>
    <View style={s.between}>
      <View style={{ flex: 1, gap: spacing.xs }}>
        <AppText variant="overline" color={colors.muted}>Quản trị</AppText>
        <AppText variant="h1" accessibilityRole="header">Tổng quan hệ thống</AppText>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Mở hồ sơ quản trị viên" onPress={() => navigation.navigate('AdminProfile')} hitSlop={4}><Avatar name={user?.fullName} size={44} /></Pressable>
    </View>

    <ResourceState resource={resource} onRetry={resource.reload} skeletonRows={2}>{data && <>
      <Card variant="inverse" padding={spacing.xl} style={{ gap: spacing.lg }}>
        <View style={s.between}>
          <AppText variant="overline" color={colors.onInverseMuted}>Trạng thái kết nối hệ thống</AppText>
          {demo ? <StatusPill tone="warning" label="DEMO" /> : null}
        </View>
        <StatusPill {...connection} />
        <View style={{ gap: spacing.sm }}>
          {Object.keys(SECTION_LABEL).map(key => <View key={key} style={s.between}>
            <AppText variant="small" color={colors.onInverseMuted}>{SECTION_LABEL[key]}</AppText>
            <StatusPill {...STATE_PILL[data[key].state]} />
          </View>)}
        </View>
        <AppText variant="caption" color={colors.onInverseMuted}>
          {demo ? 'Nguồn: dữ liệu DEMO trong ứng dụng, không kết nối Backend.' : 'Số liệu lấy trực tiếp từ hệ thống. Nếu một mục chưa tải được, xem Hồ sơ → Trạng thái quản trị.'}
        </AppText>
      </Card>

      <View style={{ gap: spacing.md }}>
        <SectionHeader title="Số liệu" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
          <StatCard icon="users" label="Người dùng" section={data.users} value={String(data.users.total ?? 0)} caption={data.users.state === 'ok' ? `${data.users.admins} quản trị · ${data.users.locked} bị khóa` : undefined} testID="stat-users" />
          <StatCard icon="layout" label="Phòng" section={data.rooms} value={String(data.rooms.total ?? 0)} caption={data.rooms.state === 'ok' ? `${data.rooms.available} trống · ${data.rooms.busy} đang dùng${data.rooms.unknown ? ` · ${data.rooms.unknown} chưa rõ` : ''}` : undefined} testID="stat-rooms" />
          <StatCard icon="cpu" label="Thiết bị" section={data.devices} value={String(data.devices.total ?? 0)} caption={data.devices.state === 'ok' ? (data.devices.trusted ? `${data.devices.on} thiết bị bật · ${data.devices.offline} offline` : `${data.devices.on} thiết bị có lệnh bật · offline: chưa có dữ liệu`) : undefined} testID="stat-devices" />
          <StatCard icon="calendar" label="Lịch đặt" section={data.bookings} value={String(data.bookings.total ?? 0)} caption={data.bookings.state === 'ok' ? `${data.bookings.upcoming} sắp tới` : undefined} testID="stat-bookings" />
        </View>
        {!demo && data.devices.state === 'ok' ? <AppText variant="caption" color={colors.muted}>Chỉ đếm thiết bị đang bật khi chính thiết bị đã báo và kết nối được xác minh gần đây; thiết bị chưa rõ kết nối không được tính là đang bật.</AppText> : null}
      </View>

      <View style={{ gap: spacing.md }}>
        <SectionHeader title="Môi trường phòng" />
        <EnvironmentOverview />
      </View>

      <View style={{ gap: spacing.md }}>
        <SectionHeader title="Truy cập nhanh" />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.md }}>
          <Shortcut icon="users" label="Người dùng" onPress={() => navigation.navigate('AdminUsersTab')} />
          <Shortcut icon="layout" label="Phòng" onPress={() => navigation.navigate('AdminRoomsTab')} />
          <Shortcut icon="sun" label="Thiết bị" onPress={() => navigation.navigate('AdminDevicesTab')} />
          <Shortcut icon="calendar" label="Lịch đặt" onPress={() => navigation.navigate('AdminBookingsTab')} />
        </View>
      </View>
    </>}</ResourceState>
  </Page>;
}
