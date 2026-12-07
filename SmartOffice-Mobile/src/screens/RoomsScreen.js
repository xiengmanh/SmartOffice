import React, { useState } from 'react';
import { View } from 'react-native';
import { Page, ScreenHeader, TextField, Chip, ResourceState, IconButton, AppText } from '../components/UI';
import RoomCard from '../components/RoomCard';
import { useServices } from '../services/ServicesProvider';
import { useResource } from '../hooks/useResource';
import { colors, spacing } from '../theme';

const FILTERS = [['all', 'Tất cả'], ['available', 'Đang trống'], ['busy', 'Đang dùng']];

export default function RoomsScreen({ navigation, route }) {
  const services = useServices();
  const resource = useResource(() => services.rooms.list());
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const canSearch = services.config.mode === 'demo' || services.config.contract.capabilities.clientRoomSearch;
  // Bộ lọc gửi từ Dashboard (kèm nonce `at`) được áp một lần cho mỗi lần điều hướng.
  const request = route.params?.filter ? `${route.params.filter}:${route.params.at ?? ''}` : null;
  const [appliedRequest, setAppliedRequest] = useState(null);
  if (canSearch && request && request !== appliedRequest) { setAppliedRequest(request); setFilter(route.params.filter); }

  const loaded = resource.data || [];
  const matched = loaded.filter(room => !canSearch || room.name.toLowerCase().includes(search.trim().toLowerCase()));
  const rooms = matched.filter(room => filter === 'all' || room.status === filter);
  const count = key => key === 'all' ? matched.length : matched.filter(room => room.status === key).length;

  return <Page>
    <ScreenHeader overline="Không gian làm việc" title="Phòng họp"
      subtitle={resource.data ? `${loaded.length} phòng` : 'Chọn không gian phù hợp với nhóm của bạn.'} />
    {canSearch ? <View style={{ gap: spacing.md }}>
      <TextField hideLabel label="Tìm phòng trong danh sách đã tải" icon="search" value={search} onChangeText={setSearch} placeholder="Tìm theo tên phòng..." autoCorrect={false} returnKeyType="search"
        right={search ? <IconButton icon="x" label="Xóa từ khóa" onPress={() => setSearch('')} size={36} /> : null} />
      {/* Wrap thay vì cuộn ngang: mọi bộ lọc luôn thấy được, kể cả khi cỡ chữ hệ thống lớn hoặc màn 360px. */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {FILTERS.map(([key, label]) => <Chip key={key} label={label} selected={filter === key} onPress={() => setFilter(key)} count={resource.data ? count(key) : undefined} />)}
      </View>
    </View> : null}
    <ResourceState resource={resource} empty={rooms.length === 0} onRetry={resource.reload} emptyIcon={search ? 'search' : 'inbox'}
      emptyMessage={search || filter !== 'all' ? 'Không có phòng khớp từ khóa hoặc bộ lọc hiện tại. Thử từ khóa khác hoặc chọn "Tất cả".' : undefined}>
      <View style={{ gap: spacing.md }}>
        {rooms.map(room => <RoomCard key={room.id} room={room} onPress={() => navigation.navigate('RoomDetail', { roomId: room.id })} />)}
        <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center', marginTop: spacing.xs }}>Trạng thái là tình trạng hiện tại, không bảo đảm phòng trống ở giờ bạn muốn đặt.</AppText>
      </View>
    </ResourceState>
  </Page>;
}
