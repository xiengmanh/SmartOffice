import React, { useEffect, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { Card, AppText, StatusPill, InfoTile, Chip, ResourceState, Icon } from './UI';
import { colors, spacing, radius, styles as s } from '../theme';
import { useServices } from '../services/ServicesProvider';
import { useResource } from '../hooks/useResource';
import { clock } from '../utils/format';

// Môi trường phòng: nhiệt độ/độ ẩm ĐO bởi cảm biến DHT22 (không phải nhiệt độ cài đặt của điều hòa).
// Chỉ hiển thị số do cảm biến gửi; dữ liệu quá cũ được đánh dấu "dữ liệu cũ", không bao giờ tự sinh số.
const REFRESH_MS = 10000;

// Tải lại im lặng định kỳ khi màn hình đang mở (cảm biến gửi mỗi 5 giây).
function usePolling(resource, ms = REFRESH_MS) {
  const { refresh } = resource;
  useEffect(() => { const timer = setInterval(() => { refresh(); }, ms); return () => clearInterval(timer); }, [refresh, ms]);
}

function Freshness({ item }) {
  return item.stale
    ? <StatusPill tone="warning" icon="alert-triangle" label={`Dữ liệu cũ · ${clock(item.recordedAt)}`} />
    : <StatusPill tone="success" icon="activity" label={`Cập nhật ${clock(item.recordedAt)}`} />;
}

/** Dashboard (Admin/Employee): môi trường của các phòng có cảm biến. roomNames: { [roomId]: tên }. */
export function EnvironmentOverview() {
  const services = useServices();
  // Tên phòng lấy kèm (lỗi tải phòng không chặn số đo).
  const resource = useResource(async () => {
    const [items, rooms] = await Promise.all([services.devices.environment(), services.rooms.list().catch(() => [])]);
    return { items, names: Object.fromEntries(rooms.map(room => [room.id, room.name])) };
  });
  usePolling(resource);
  const items = resource.data?.items || [];
  const roomNames = resource.data?.names || {};
  return <Card variant="flat" style={{ gap: spacing.md }}>
    <ResourceState resource={resource} skeletonRows={1} onRetry={resource.reload} empty={items.length === 0} emptyIcon="thermometer"
      emptyMessage="Chưa có cảm biến nào gửi dữ liệu. Ứng dụng không hiển thị số liệu giả.">
      <View style={{ gap: spacing.md }}>
        {items.map(item => <View key={item.roomId} style={{ gap: spacing.sm }} accessibilityLabel={`Môi trường ${roomNames[item.roomId] || `phòng ${item.roomId}`}: ${item.temperature} độ C, độ ẩm ${item.humidity} phần trăm${item.stale ? ', dữ liệu cũ' : ''}`}>
          <View style={s.between}>
            <AppText variant="label" style={{ flex: 1 }} numberOfLines={1}>{roomNames[item.roomId] || `Phòng ${item.roomId}`}</AppText>
            <Freshness item={item} />
          </View>
          <View style={[s.row, { alignItems: 'stretch', gap: spacing.sm, opacity: item.stale ? 0.55 : 1 }]}>
            <InfoTile icon="thermometer" label="Nhiệt độ phòng (đo)" value={`${item.temperature.toFixed(1)} °C`} />
            <InfoTile icon="droplet" label="Độ ẩm" value={`${item.humidity.toFixed(0)} %`} />
          </View>
        </View>)}
        <AppText variant="caption" color={colors.muted}>Số đo từ cảm biến DHT22 trong phòng, khác với nhiệt độ cài đặt của điều hòa.</AppText>
      </View>
    </ResourceState>
  </Card>;
}

// Biểu đồ cột nhẹ (View thuần, không thêm thư viện): mỗi cột là giá trị trung bình của một khoảng thời gian.
function MiniChart({ points, field, unit, color, decimals = 1 }) {
  if (!points.length) return <AppText variant="caption" color={colors.muted}>Chưa có lịch sử trong khoảng thời gian này.</AppText>;
  const values = points.map(p => p[field]);
  const min = Math.min(...values); const max = Math.max(...values);
  const span = max - min || 1;
  return <View style={{ gap: spacing.xs }}>
    <View style={s.between}>
      <AppText variant="caption" color={colors.muted}>Thấp nhất {min.toFixed(decimals)}{unit}</AppText>
      <AppText variant="caption" color={colors.muted}>Cao nhất {max.toFixed(decimals)}{unit}</AppText>
    </View>
    <View style={styles.chart} accessibilityLabel={`Biểu đồ ${field === 'temperature' ? 'nhiệt độ' : 'độ ẩm'}: ${points.length} mốc, từ ${min.toFixed(decimals)} đến ${max.toFixed(decimals)}${unit}`}>
      {points.map(p => <View key={p.at} style={{ flex: 1, height: `${18 + ((p[field] - min) / span) * 82}%`, backgroundColor: color, borderRadius: 2, opacity: 0.85 }} />)}
    </View>
    <View style={s.between}>
      <AppText variant="caption" color={colors.muted}>{clock(points[0].at)}</AppText>
      <AppText variant="caption" color={colors.muted}>{clock(points[points.length - 1].at)}</AppText>
    </View>
  </View>;
}

/** Chi tiết phòng: giá trị mới nhất + lịch sử (6 giờ / 24 giờ). */
export function RoomEnvironment({ roomId }) {
  const services = useServices();
  const [hours, setHours] = useState(6);
  const resource = useResource(() => services.devices.roomEnvironment(roomId, hours), `${roomId}:${hours}`);
  usePolling(resource, 15000);
  const data = resource.data;
  const latest = data?.latest;
  return <Card variant="flat" style={{ gap: spacing.md }}>
    <ResourceState resource={resource} skeletonRows={1} onRetry={resource.reload}>
      {!data || (!latest && !data.points.length) ? <View style={[s.row, { gap: spacing.sm }]}>
        <Icon name="wifi-off" size={16} color={colors.muted} />
        <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>Phòng này chưa có cảm biến gửi dữ liệu. Không hiển thị số liệu giả.</AppText>
      </View> : <View style={{ gap: spacing.md }}>
        {latest ? <View style={{ gap: spacing.sm }}>
          <Freshness item={latest} />
          <View style={[s.row, { alignItems: 'stretch', gap: spacing.sm, opacity: latest.stale ? 0.55 : 1 }]}>
            <InfoTile icon="thermometer" label="Nhiệt độ phòng (đo)" value={`${latest.temperature.toFixed(1)} °C`} />
            <InfoTile icon="droplet" label="Độ ẩm" value={`${latest.humidity.toFixed(0)} %`} />
          </View>
          {latest.stale ? <AppText variant="caption" color={colors.warning}>Cảm biến chưa gửi số liệu mới; đây là giá trị đo lần cuối.</AppText> : null}
        </View> : <AppText variant="small" color={colors.textSecondary}>Chưa có số đo hiện tại.</AppText>}
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {[[6, '6 giờ'], [24, '24 giờ']].map(([h, label]) => <Chip key={h} label={label} selected={hours === h} onPress={() => setHours(h)} />)}
        </View>
        <AppText variant="label">Nhiệt độ (°C)</AppText>
        <MiniChart points={data.points} field="temperature" unit="°C" color={colors.warning} />
        <AppText variant="label">Độ ẩm (%)</AppText>
        <MiniChart points={data.points} field="humidity" unit="%" color={colors.info} decimals={0} />
        {data.bucketMinutes ? <AppText variant="caption" color={colors.muted}>Mỗi cột là trung bình {data.bucketMinutes} phút. Lịch sử lưu tối đa 7 ngày.</AppText> : null}
      </View>}
    </ResourceState>
  </Card>;
}

const styles = StyleSheet.create({
  chart: { height: 72, flexDirection: 'row', alignItems: 'flex-end', gap: 2, padding: spacing.xs, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted },
});
