import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Page, Button, Card, AppText, StatusPill, InfoTile, InlineAlert, SectionHeader, ResourceState, roomStatus } from '../components/UI';
import Icon, { amenityIcon } from '../components/Icon';
import { RoomNumber } from '../components/RoomCard';
import DeviceSection from '../components/DeviceSection';
import { RoomEnvironment } from '../components/Environment';
import { useServices } from '../services/ServicesProvider';
import { useAutoRefresh, useResource } from '../hooks/useResource';
import { colors, spacing, radius, styles as s } from '../theme';

export default function RoomDetailScreen({ route, navigation }) {
  const services = useServices();
  const resource = useResource(() => services.rooms.detail(route.params.roomId), route.params.roomId);
  const room = resource.data;
  // Thiết bị tải riêng: lỗi hoặc thiếu API thiết bị không làm hỏng thông tin phòng/đặt phòng.
  const devices = useResource(() => (services.devices.support.list ? services.devices.listByRoom(route.params.roomId) : Promise.resolve([])), route.params.roomId);
  useAutoRefresh(devices.refresh);
  const amenities = room?.amenities || [];
  const footer = room ? <Button title="Đặt phòng này" size="lg" icon="calendar" onPress={() => navigation.navigate('Booking', { roomId: room.id })} style={{ flex: 1 }} /> : null;

  return <Page footer={footer} contentStyle={{ paddingTop: spacing.sm }}><ResourceState resource={resource} onRetry={resource.reload} skeletonRows={1}>{room && <>
    <Card variant="inverse" padding={spacing.xl} style={{ gap: spacing.lg }}>
      <View style={[s.row, { gap: spacing.lg }]}>
        <RoomNumber number={room.number} size={64} inverse />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <AppText variant="h1" color={colors.onInverse} accessibilityRole="header" numberOfLines={2}>{room.name}</AppText>
          <View style={[s.row, { gap: spacing.xs + 2 }]}><Icon name="map-pin" size={14} color={colors.onInverseMuted} /><AppText variant="small" color={colors.onInverseMuted} style={{ flex: 1 }}>{room.location || 'Vị trí chưa được cung cấp'}</AppText></View>
        </View>
      </View>
      <StatusPill {...roomStatus(room.status)} />
    </Card>

    <View style={[s.row, { alignItems: 'stretch', gap: spacing.sm }]}>
      <InfoTile icon="users" label="Sức chứa" value={`${room.capacity} người`} />
      <InfoTile icon="layers" label="Tiện ích" value={amenities.length ? `${amenities.length} mục` : 'Chưa có'} />
      <InfoTile icon="hash" label="Mã phòng" value={room.number || '—'} />
    </View>

    <View style={{ gap: spacing.md }}>
      <SectionHeader title="Môi trường phòng" />
      <RoomEnvironment roomId={room.id} />
    </View>

    <DeviceSection resource={devices} />

    <View style={{ gap: spacing.sm }}>
      <SectionHeader title="Giới thiệu" />
      <AppText variant="body" color={room.description ? colors.text : colors.muted}>{room.description || 'Phòng chưa có mô tả.'}</AppText>
    </View>

    <View style={{ gap: spacing.md }}>
      <SectionHeader title="Tiện ích" />
      {amenities.length ? <View style={styles.grid}>
        {amenities.map(item => <View key={item} style={styles.amenity}>
          <View style={styles.amenityIcon}><Icon name={amenityIcon(item)} size={16} color={colors.primary} /></View>
          <AppText variant="label" style={{ flex: 1 }} numberOfLines={2}>{item}</AppText>
        </View>)}
      </View> : <AppText variant="small" color={colors.muted}>Chưa có thông tin tiện ích.</AppText>}
    </View>

    <View style={{ gap: spacing.md }}>
      <SectionHeader title="Lịch khả dụng" />
      <InlineAlert tone="info" icon="calendar" title="Chưa có dữ liệu lịch trống" message="Trạng thái phòng hiện tại không bảo đảm phòng trống trong khoảng giờ bạn chọn; hệ thống sẽ kiểm tra trùng lịch khi bạn gửi yêu cầu đặt phòng." />
    </View>
  </>}</ResourceState></Page>;
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  amenity: { flexGrow: 1, flexBasis: '45%', flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 2, padding: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  amenityIcon: { width: 32, height: 32, borderRadius: radius.sm, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
});
