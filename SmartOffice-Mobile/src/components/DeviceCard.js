import React from 'react';
import { View, StyleSheet } from 'react-native';
import { useSelector } from 'react-redux';
import { Card, AppText, Button, StatusPill, InlineAlert, Chip, IconButton } from './UI';
import Icon from './Icon';
import { colors, spacing, radius, styles as s } from '../theme';
import { deviceView } from '../devices/deviceView';
import { describeOutcome } from '../devices/commandOutcome';
import { typeMeta, AC_RANGE, FAN_SPEEDS, fanSpeedLabel } from '../devices/deviceModel';
import { clock } from '../utils/format';

// Một thiết bị (đèn / điều hòa / quạt / máy chiếu): tên, loại, trạng thái, kết nối, thời điểm cập nhật và điều khiển.
// Hiển thị chỉ dựa trên dữ liệu nguồn + kết quả lệnh đã xác thực; không "lạc quan" theo thao tác bấm.
// Cài đặt hiển thị: giá trị THIẾT BỊ đã báo; nếu chỉ là cài đặt của lệnh gần nhất thì ghi rõ "chưa xác nhận".
export default function DeviceCard({ device, command, onSend, onRecheck, controlAvailable, demo }) {
  const online = useSelector(state => state.app.online && state.app.scenario !== 'offline');
  const view = deviceView(device, command, { controlAvailable, online });
  const meta = typeMeta(device.type || 'light');
  const result = command?.result;
  const outcome = result ? describeOutcome(result, { demo }) : null;
  // Tô sáng "đang bật" chỉ khi thiết bị đã báo và kết nối được xác minh (giống mô hình 3D).
  const on = device.power === 'on' && device.powerSource === 'device' && device.connectivity === 'online';
  const settings = device.settings || {};
  const confirmedSettings = device.settingsSource === 'device';
  // Gửi cài đặt mới mà giữ nguyên bật/tắt hiện tại (chưa rõ → bật).
  const keepPower = device.power === 'off' ? 'off' : 'on';
  const temperature = Number.isInteger(settings.temperature) ? settings.temperature : AC_RANGE.fallback;
  const setTemp = value => onSend(device, keepPower, { temperature: Math.min(AC_RANGE.max, Math.max(AC_RANGE.min, value)) });
  const pending = command?.settings;

  return <Card variant="flat" padding={spacing.lg} style={{ gap: spacing.md }}>
    <View style={[s.row, { alignItems: 'flex-start' }]}>
      <View style={[styles.icon, on && { backgroundColor: colors.warningBg }]} aria-hidden>
        <Icon name={meta.icon} size={22} color={on ? colors.warning : colors.muted} />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: spacing.xxs }}>
        <AppText variant="bodyStrong" numberOfLines={2}>{device.name}</AppText>
        <AppText variant="caption" color={colors.muted} numberOfLines={1}>{meta.label} · {device.code}</AppText>
      </View>
      {demo ? <StatusPill tone="warning" label="DEMO" /> : null}
    </View>

    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
      <StatusPill {...view.power} />
      <StatusPill {...view.connection} />
    </View>

    {device.type === 'ac' ? <View style={styles.setting}>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="caption" color={colors.muted}>Nhiệt độ cài đặt{confirmedSettings ? '' : ' · chưa xác nhận'}</AppText>
        <AppText variant="h2" accessibilityLabel={`Nhiệt độ cài đặt ${device.name}: ${temperature} độ C`}>{temperature}°C</AppText>
        {pending?.temperature ? <AppText variant="caption" color={colors.info}>Đang gửi {pending.temperature}°C…</AppText> : null}
      </View>
      <IconButton icon="minus" label={`Giảm nhiệt độ ${device.name}`} disabled={view.settingsLocked || temperature <= AC_RANGE.min} onPress={() => setTemp(temperature - 1)} />
      <IconButton icon="plus" label={`Tăng nhiệt độ ${device.name}`} disabled={view.settingsLocked || temperature >= AC_RANGE.max} onPress={() => setTemp(temperature + 1)} />
    </View> : null}

    {device.type === 'fan' ? <View style={{ gap: spacing.xs }}>
      <AppText variant="caption" color={colors.muted}>Tốc độ: {settings.speed ? fanSpeedLabel(settings.speed) : 'chưa rõ'}{settings.speed && !confirmedSettings ? ' · chưa xác nhận' : ''}</AppText>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
        {FAN_SPEEDS.map(([key, label]) => <Chip key={key} label={label} selected={settings.speed === key} disabled={view.settingsLocked}
          onPress={() => onSend(device, 'on', { speed: key })} />)}
      </View>
    </View> : null}

    <AppText variant="caption" color={colors.muted}>
      {device.updatedAt ? `Cập nhật gần nhất: ${clock(device.updatedAt)}` : 'Chưa có phản hồi từ thiết bị.'}
    </AppText>

    {outcome ? <InlineAlert tone={outcome.tone} icon={outcome.icon} title={outcome.title} message={outcome.message} /> : null}
    {view.blocked ? <AppText variant="small" color={colors.textSecondary}>{view.blocked}</AppText> : null}

    {view.busy ? <Button title={command.phase === 'waiting' ? 'Đang chờ thiết bị…' : 'Đang gửi lệnh…'} loading disabled onPress={() => {}} accessibilityLabel={`Đang xử lý lệnh cho ${device.name}`} /> : null}
    {!view.busy && view.refreshOnly ? <Button title="Làm mới trạng thái" variant="outline" icon="refresh-cw" onPress={() => onRecheck(device.id)} accessibilityLabel={`Làm mới trạng thái ${device.name}`} /> : null}
    {!view.busy && view.actions.length ? <View style={[s.row, { gap: spacing.sm }]}>
      {view.actions.map(action => <Button key={action.desired} title={demo ? action.title : `Gửi lệnh ${action.desired === 'on' ? 'bật' : 'tắt'}`} icon="power" variant={action.desired === 'on' ? 'primary' : 'outline'}
        accessibilityLabel={`${action.title} ${device.name}`} onPress={() => onSend(device, action.desired)} style={{ flex: 1 }} />)}
    </View> : null}
  </Card>;
}

const styles = StyleSheet.create({
  icon: { width: 48, height: 48, borderRadius: radius.md, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  setting: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
});
