import React from 'react';
import { View } from 'react-native';
import { AppText, InlineAlert, ResourceState, SectionHeader, StatusPill } from './UI';
import DeviceCard from './DeviceCard';
import { colors, spacing } from '../theme';
import { useServices } from '../services/ServicesProvider';
import { useDeviceControl } from '../hooks/useDeviceControl';

// Danh sách đèn kèm điều khiển, dùng chung cho Chi tiết phòng và màn Thiết bị. resource: kết quả useResource trả về danh sách thiết bị.
export function DeviceList({ devices, resource }) {
  const services = useServices();
  const demo = services.config.mode === 'demo';
  const { commands, send, recheck } = useDeviceControl(resource.refresh);
  return <View style={{ gap: spacing.md }}>
    {devices.map(device => <DeviceCard key={device.id} device={device} command={commands[device.id]} demo={demo} controlAvailable={services.devices.support.control}
      onSend={send} onRecheck={recheck} />)}
    {resource.refreshError ? <InlineAlert tone="warning" icon="alert-triangle" title="Chưa làm mới được trạng thái" message="Trạng thái đang hiển thị có thể đã cũ. Kiểm tra mạng rồi làm mới lại." /> : null}
  </View>;
}

// Khu vực "Thiết bị trong phòng". Lỗi/thiếu API thiết bị không làm hỏng phần còn lại của Chi tiết phòng.
export default function DeviceSection({ resource }) {
  const services = useServices();
  const demo = services.config.mode === 'demo';
  const { support } = services.devices;
  const devices = resource.data || [];
  return <View style={{ gap: spacing.md }}>
    <SectionHeader title="Thiết bị trong phòng" right={demo ? <StatusPill tone="warning" label="DEMO" /> : null} />
    {!support.list ? <InlineAlert tone="neutral" icon="slash" title="Chưa khả dụng" message="Danh sách thiết bị tạm thời chưa khả dụng. Vui lòng thử lại sau." />
      : <ResourceState resource={resource} empty={devices.length === 0} emptyIcon="sun" onRetry={resource.reload} skeletonRows={1}
        emptyMessage="Phòng này chưa có đèn nào được gán trong hệ thống.">
        <DeviceList devices={devices} resource={resource} />
        {support.control && !support.ack ? <AppText variant="caption" color={colors.muted}>Hệ thống chưa nhận phản hồi trạng thái từ thiết bị: lệnh được gửi đi nhưng chưa thể xác nhận đèn đã thực sự bật hoặc tắt.</AppText> : null}
      </ResourceState>}
  </View>;
}
