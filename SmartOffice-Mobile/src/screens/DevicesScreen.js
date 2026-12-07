import React from 'react';
import { View, Pressable } from 'react-native';
import { Page, ScreenHeader, AppText, InlineAlert, ResourceState, StatusPill, Icon } from '../components/UI';
import { DeviceList } from '../components/DeviceSection';
import { colors, spacing, styles as s } from '../theme';
import { useServices } from '../services/ServicesProvider';
import { useAutoRefresh, useResource } from '../hooks/useResource';
import { groupByRoom } from '../devices/deviceModel';

// Tất cả đèn trong văn phòng, nhóm theo phòng. Dùng cùng DeviceCard/luồng lệnh với Chi tiết phòng.
export default function DevicesScreen({ navigation }) {
  const services = useServices();
  const demo = services.config.mode === 'demo';
  const { support } = services.devices;
  // Phòng chỉ để lấy tên; thiếu danh sách phòng không được chặn việc xem đèn.
  const resource = useResource(async () => {
    if (!support.list) return { lights: [], names: {} };
    const [lights, rooms] = await Promise.all([services.devices.lights(), services.rooms.list().catch(() => [])]);
    return { lights, names: Object.fromEntries(rooms.map(room => [room.id, room.name])) };
  });
  useAutoRefresh(resource.refresh);
  const lights = resource.data?.lights || [];
  const groups = [...groupByRoom(lights).entries()];
  const listResource = { ...resource, refresh: async () => resource.refresh() };

  return <Page>
    <ScreenHeader overline="Quản lý thiết bị" title="Đèn trong văn phòng" subtitle={resource.data ? `${lights.length} đèn · nhóm theo phòng` : 'Bật hoặc tắt đèn theo từng phòng.'}
      right={demo ? <StatusPill tone="warning" label="DEMO" /> : null} />
    {!support.list ? <InlineAlert tone="neutral" icon="slash" title="Chưa khả dụng" message="Danh sách thiết bị tạm thời chưa khả dụng. Vui lòng thử lại sau." /> :
      <ResourceState resource={resource} empty={lights.length === 0} emptyIcon="sun" onRetry={resource.reload} emptyMessage="Chưa có đèn nào trong hệ thống.">
        <View style={{ gap: spacing.xxl }}>
          {groups.map(([roomId, devices]) => <View key={roomId || 'none'} style={{ gap: spacing.md }}>
            <Pressable accessibilityRole={roomId ? 'button' : undefined} accessibilityLabel={roomId ? `Mở phòng ${resource.data.names[roomId] || roomId}` : 'Đèn chưa gán phòng'} disabled={!roomId}
              onPress={() => navigation.navigate('Main', { screen: 'RoomsTab', params: { screen: 'RoomDetail', params: { roomId } } })} style={[s.row, { minHeight: 32 }]}>
              <Icon name="map-pin" size={15} color={colors.muted} />
              <AppText variant="h3" style={{ flex: 1 }} numberOfLines={1}>{roomId ? resource.data.names[roomId] || `Phòng ${roomId}` : 'Chưa gán phòng'}</AppText>
              {roomId ? <Icon name="chevron-right" size={16} color={colors.muted} /> : null}
            </Pressable>
            <DeviceList devices={devices} resource={listResource} />
          </View>)}
        </View>
      </ResourceState>}
  </Page>;
}
