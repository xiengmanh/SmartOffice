import React from 'react';
import { View, Pressable, StyleSheet } from 'react-native';
import { useSelector } from 'react-redux';
import { Page, Card, AppText, Avatar, SectionHeader, StatusPill, ResourceState, Icon, InfoTile, InlineAlert, bookingStatus } from '../components/UI';
import config from '../config/appConfig';
import { deviceStats, isControllableType, groupByRoom } from '../devices/deviceModel';
import { EnvironmentOverview } from '../components/Environment';
import { colors, spacing, radius, type, styles as s } from '../theme';
import { useServices } from '../services/ServicesProvider';
import { useAutoRefresh, useResource } from '../hooks/useResource';
import { greeting, dayLabel, clock, shortDate } from '../utils/format';

function OccupancyBar({ available, busy, unknown }) {
  const total = available + busy + unknown;
  if (!total) return <View style={[styles.bar, { backgroundColor: colors.chartUnknown }]} />;
  return <View style={styles.bar} aria-hidden>
    {[[available, colors.chartAvailable], [busy, colors.chartBusy], [unknown, colors.chartUnknown]].filter(([value]) => value > 0)
      .map(([value, color], index) => <View key={index} style={{ flex: value, backgroundColor: color }} />)}
  </View>;
}
function Legend({ color, label, value }) {
  return <View style={[s.row, { gap: spacing.sm }]}>
    <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: color }} />
    <AppText variant="small" color={colors.onInverseMuted}>{label}</AppText>
    <AppText variant="bodyStrong" color={colors.onInverse}>{value}</AppText>
  </View>;
}
function QuickAction({ icon, label, hint, onPress }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityHint={hint} onPress={onPress}
    style={({ pressed }) => [styles.action, pressed && { backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong }]}>
    <View style={styles.actionIcon}><Icon name={icon} size={20} color={colors.primary} /></View>
    <AppText variant="label" style={{ textAlign: 'center' }}>{label}</AppText>
  </Pressable>;
}

// Thiết bị IoT: tải riêng để lỗi thiết bị không làm mất phần tổng quan phòng. Không hiển thị số liệu giả ở REAL MODE.
function DeviceOverview({ navigation, roomNames }) {
  const services = useServices();
  const demo = services.config.mode === 'demo';
  const { support } = services.devices;
  const resource = useResource(() => (support.list ? services.devices.list() : Promise.resolve([])));
  useAutoRefresh(resource.refresh);
  const devices = resource.data || [];
  const stats = deviceStats(devices, { trusted: support.ack });
  const rooms = [...groupByRoom(devices.filter(item => isControllableType(item.type))).entries()].filter(([id]) => id).slice(0, 3);
  return <View style={{ gap: spacing.md }}>
    <SectionHeader title="Thiết bị IoT" actionLabel={support.list ? 'Quản lý' : undefined} onAction={() => navigation.navigate('Devices')} right={demo ? <StatusPill tone="warning" label="DEMO" /> : null} />
    {!support.list ? <InlineAlert tone="neutral" icon="slash" title="Chưa kết nối thiết bị" message="Danh sách thiết bị tạm thời chưa khả dụng. Ứng dụng không hiển thị số liệu thiết bị giả." /> :
      <ResourceState resource={resource} empty={devices.length === 0} emptyIcon="sun" onRetry={resource.reload} skeletonRows={1} emptyMessage="Chưa có thiết bị nào được đăng ký.">
        <Card variant="flat" style={{ gap: spacing.lg }}>
          <View style={[s.row, { alignItems: 'stretch', gap: spacing.sm }]}>
            <InfoTile icon="cpu" label="Tổng thiết bị" value={String(stats.total)} />
            <InfoTile icon="sun" label={stats.trusted ? 'Đèn đang bật' : 'Đèn: lệnh bật'} value={String(stats.on)} />
            <InfoTile icon="wifi-off" label="Offline" value={stats.offline === null ? 'Chưa có dữ liệu' : String(stats.offline)} />
          </View>
          <AppText variant="caption" color={colors.muted}>
            {demo ? 'Nguồn: thiết bị DEMO mô phỏng trong ứng dụng.' : '"Đèn: lệnh bật" là lệnh gần nhất đã gửi; trạng thái chỉ được xác nhận khi thiết bị phản hồi. Thiết bị offline chỉ được đếm khi thiết bị đã báo kết nối.'}
          </AppText>
          {rooms.length ? <View style={{ gap: spacing.xs }}>
            {rooms.map(([roomId, list]) => <Pressable key={roomId} accessibilityRole="button" accessibilityLabel={`Đèn phòng ${roomNames[roomId] || roomId}`} accessibilityHint="Mở chi tiết phòng để điều khiển đèn"
              onPress={() => navigation.navigate('RoomsTab', { screen: 'RoomDetail', params: { roomId } })} style={({ pressed }) => [styles.roomRow, pressed && { backgroundColor: colors.surfaceMuted }]}>
              <Icon name="sun" size={16} color={colors.primary} />
              <AppText variant="label" style={{ flex: 1 }} numberOfLines={1}>{roomNames[roomId] || `Phòng ${roomId}`}</AppText>
              <AppText variant="caption" color={colors.muted}>{list.length} đèn</AppText>
              <Icon name="chevron-right" size={16} color={colors.muted} />
            </Pressable>)}
          </View> : null}
        </Card>
      </ResourceState>}
  </View>;
}

export default function DashboardScreen({ navigation }) {
  const user = useSelector(state => state.auth.user);
  const version = useSelector(state => state.app.bookingVersion);
  const services = useServices();
  const demo = services.config.mode === 'demo';
  const resource = useResource(async () => ({ rooms: await services.rooms.list(), bookings: await services.bookings.listMine(), loadedAt: Date.now() }), version);
  const data = resource.data;
  const canCount = demo || services.config.contract.capabilities.completeRoomsList;
  const upcoming = data?.bookings.filter(item => item.status !== 'cancelled' && Date.parse(item.startAt) > data.loadedAt).sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt))[0];
  const counts = data && canCount ? { total: data.rooms.length, available: data.rooms.filter(room => room.status === 'available').length, busy: data.rooms.filter(room => room.status === 'busy').length } : null;
  if (counts) counts.unknown = counts.total - counts.available - counts.busy;
  const roomNames = Object.fromEntries((data?.rooms || []).map(room => [room.id, room.name]));
  const firstName = user?.fullName?.trim().split(/\s+/).pop() || 'bạn';
  const openRooms = filter => navigation.navigate('RoomsTab', { screen: 'RoomsList', params: { filter, at: Date.now() } });

  return <Page>
    <View style={s.between}>
      <View style={{ flex: 1, gap: spacing.xs }}>
        <AppText variant="overline" color={colors.muted}>{dayLabel(new Date())}</AppText>
        <AppText variant="h1" accessibilityRole="header">{greeting()}, {firstName}</AppText>
      </View>
      <Pressable accessibilityRole="button" accessibilityLabel="Mở hồ sơ" onPress={() => navigation.navigate('ProfileTab')} hitSlop={4}><Avatar name={user?.fullName} size={44} /></Pressable>
    </View>

    <ResourceState resource={resource} onRetry={resource.reload} skeletonRows={1}>
      <Card variant="inverse" padding={spacing.xl} style={{ gap: spacing.lg }}>
        <View style={s.between}>
          <AppText variant="overline" color={colors.onInverseMuted}>Tổng quan phòng họp</AppText>
          <Icon name="grid" size={16} color={colors.onInverseMuted} />
        </View>
        <View style={[s.row, { alignItems: 'flex-end', gap: spacing.sm }]}>
          <AppText style={[type.metric, { fontSize: 44, lineHeight: 48 }]} color={colors.onInverse}>{counts ? counts.available : '—'}</AppText>
          <AppText variant="body" color={colors.onInverseMuted} style={{ marginBottom: 6, flex: 1 }}>{counts ? `/ ${counts.total} phòng đang trống` : 'Chưa có số liệu tổng hợp'}</AppText>
        </View>
        {counts ? <>
          <OccupancyBar available={counts.available} busy={counts.busy} unknown={counts.unknown} />
          <View style={[s.row, { gap: spacing.xl, flexWrap: 'wrap' }]}>
            <Legend color={colors.chartAvailable} label="Đang trống" value={counts.available} />
            <Legend color={colors.chartBusy} label="Đang sử dụng" value={counts.busy} />
            {counts.unknown > 0 ? <Legend color={colors.chartUnknown} label="Chưa rõ" value={counts.unknown} /> : null}
          </View>
        </> : null}
        <View style={styles.source}>
          <Icon name="info" size={14} color={colors.onInverseMuted} style={{ marginTop: 1 }} />
          <AppText variant="caption" color={colors.onInverseMuted} style={{ flex: 1 }}>
            {demo ? 'Nguồn: bộ phòng DEMO đầy đủ trong ứng dụng.' : canCount ? 'Số liệu theo danh sách phòng hiện có.' : 'Chưa có số liệu tổng hợp đáng tin cậy.'} Trạng thái hiện tại không bảo đảm lịch trống ở giờ đặt.
          </AppText>
        </View>
      </Card>

      <View style={{ gap: spacing.md }}>
        <SectionHeader title="Lịch họp sắp tới" actionLabel="Xem tất cả" onAction={() => navigation.navigate('BookingsTab')} />
        {upcoming ? <Card onPress={() => navigation.navigate('BookingsTab')} accessibilityLabel={`Cuộc họp sắp tới: ${upcoming.title || 'Cuộc họp'}`} padding={spacing.lg} style={{ flexDirection: 'row', gap: spacing.lg, alignItems: 'center' }}>
          <View style={styles.timeBlock}>
            <AppText variant="h3" color={colors.onPrimarySoft} style={{ fontWeight: '700' }}>{clock(upcoming.startAt)}</AppText>
            <AppText variant="caption" color={colors.onPrimarySoft}>{shortDate(upcoming.startAt)}</AppText>
          </View>
          <View style={{ flex: 1, minWidth: 0, gap: spacing.xs }}>
            <AppText variant="bodyStrong" numberOfLines={2}>{upcoming.title || 'Cuộc họp'}</AppText>
            <View style={[s.row, { gap: spacing.xs + 2 }]}><Icon name="map-pin" size={13} color={colors.muted} /><AppText variant="small" color={colors.textSecondary} numberOfLines={1} style={{ flex: 1 }}>{upcoming.roomName || upcoming.roomId} · {clock(upcoming.startAt)} – {clock(upcoming.endAt)}</AppText></View>
            <View style={{ marginTop: spacing.xxs }}><StatusPill {...bookingStatus(upcoming.status)} /></View>
          </View>
          <Icon name="chevron-right" size={18} color={colors.muted} />
        </Card> : <Card variant="flat" style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
          <View style={[styles.timeBlock, { backgroundColor: colors.surfaceMuted }]}><Icon name="calendar" size={22} color={colors.muted} /></View>
          <View style={{ flex: 1, gap: spacing.xs }}>
            <AppText variant="bodyStrong">Chưa có cuộc họp sắp tới</AppText>
            <AppText variant="small" color={colors.textSecondary}>Không có lịch sắp tới trong dữ liệu đã tải.</AppText>
          </View>
        </Card>}
      </View>
    </ResourceState>

    <DeviceOverview navigation={navigation} roomNames={roomNames} />

    {/* NFC check-in đã ra khỏi phạm vi sản phẩm: lối vào chỉ hiện khi bật cờ thử nghiệm EXPO_PUBLIC_FEATURE_NFC (mặc định tắt). */}
    {config.features.nfcCheckin ? <Card onPress={() => navigation.navigate('NfcCheckin')} accessibilityLabel="Check-in bằng NFC (thử nghiệm)" padding={spacing.lg} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.lg }}>
      <View style={styles.nfcIcon}><Icon name="radio" size={22} color={colors.onPrimarySoft} /></View>
      <View style={{ flex: 1, gap: spacing.xxs }}>
        <AppText variant="bodyStrong">Check-in bằng NFC (thử nghiệm)</AppText>
        <AppText variant="small" color={colors.textSecondary}>Tính năng đã ngoài phạm vi sản phẩm hiện tại.</AppText>
      </View>
      <Icon name="chevron-right" size={18} color={colors.muted} />
    </Card> : null}

    <View style={{ gap: spacing.md }}>
      <SectionHeader title="Thao tác nhanh" />
      <View style={[s.row, { alignItems: 'stretch' }]}>
        <QuickAction icon="search" label="Tìm phòng" hint="Mở danh sách phòng họp" onPress={() => openRooms('all')} />
        <QuickAction icon="check-circle" label="Phòng trống" hint="Lọc phòng đang trống" onPress={() => openRooms('available')} />
        <QuickAction icon="sun" label="Đèn" hint="Mở màn quản lý thiết bị" onPress={() => navigation.navigate('Devices')} />
        <QuickAction icon="calendar" label="Lịch của tôi" hint="Mở lịch đã đặt" onPress={() => navigation.navigate('BookingsTab')} />
      </View>
    </View>

    <View style={{ gap: spacing.md }}>
      <SectionHeader title="Môi trường văn phòng" />
      <EnvironmentOverview />
    </View>
  </Page>;
}

const styles = StyleSheet.create({
  bar: { height: 10, borderRadius: 5, overflow: 'hidden', flexDirection: 'row', gap: 3 },
  source: { flexDirection: 'row', gap: spacing.sm, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)' },
  nfcIcon: { width: 48, height: 48, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  timeBlock: { width: 64, minHeight: 64, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: spacing.sm },
  action: { flex: 1, alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.lg, paddingHorizontal: spacing.sm, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border, minHeight: 96 },
  roomRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 44, paddingHorizontal: spacing.sm, borderRadius: radius.md },
  actionIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
});
