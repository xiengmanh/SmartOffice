import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { View, Animated, Easing, Platform, ActivityIndicator, Pressable, StyleSheet } from 'react-native';
import { useSelector } from 'react-redux';
import { Page, Card, AppText, Button, InlineAlert, StatusPill, Chip, Divider, SectionHeader, Icon } from '../components/UI';
import { useNfcCheckin } from '../hooks/useNfcCheckin';
import { clock, dayLabel } from '../utils/format';
import { colors, spacing, radius, styles as s } from '../theme';

const LOCATION_TYPE = { room: 'Phòng họp', office: 'Khu vực văn phòng' };

// Nội dung từng trạng thái. tone → màu icon theo bảng trạng thái của Design System.
function stageFor(state, demo) {
  const prefix = demo ? 'DEMO · ' : '';
  const seconds = Math.round(state.scanTimeoutMs / 1000);
  const table = {
    idle: { icon: 'radio', tone: 'brand', title: 'Đang chuẩn bị…', text: '' },
    checking: { icon: 'radio', tone: 'brand', title: 'Đang kiểm tra NFC…', text: 'Ứng dụng đang kiểm tra khả năng đọc thẻ của thiết bị.', busy: true },
    unsupported: { icon: 'slash', tone: 'danger', title: 'Thiết bị không hỗ trợ NFC', text: 'Điện thoại này không có chip NFC nên không thể check-in bằng thẻ. Hãy dùng thiết bị khác hoặc liên hệ quản trị viên.' },
    unavailable: { icon: 'alert-triangle', tone: 'warning', title: 'NFC thật chưa khả dụng', text: state.reason || 'Bản ứng dụng này không có mô-đun NFC. NFC thật cần Development Build trên điện thoại Android.' },
    disabled: { icon: 'toggle-left', tone: 'warning', title: 'NFC đang tắt', text: 'Bật NFC trong Cài đặt rồi quay lại ứng dụng. Ứng dụng sẽ tự kiểm tra lại.' },
    ready: { icon: 'radio', tone: 'brand', title: 'Sẵn sàng quét thẻ', text: 'Nhấn "Bắt đầu quét" rồi chạm mặt sau điện thoại vào thẻ tại phòng họp hoặc khu vực làm việc.' },
    scanning: { icon: 'radio', tone: 'brand', title: 'Đang chờ thẻ…', text: `Giữ mặt sau điện thoại sát thẻ và đừng di chuyển cho đến khi nhận được. Tự dừng sau ${seconds} giây.`, pulse: true },
    resolving: { icon: 'map-pin', tone: 'brand', title: 'Đang nhận diện vị trí…', text: 'Đã đọc thẻ, đang xác định vị trí tương ứng.', busy: true },
    read: { icon: 'check-circle', tone: 'brand', title: 'Đã đọc thẻ', text: 'Kiểm tra vị trí bên dưới rồi xác nhận. Thẻ chỉ cho biết vị trí; quyền check-in do hệ thống kiểm tra theo tài khoản của bạn.' },
    submitting: { icon: 'send', tone: 'brand', title: 'Đang xác nhận check-in…', text: 'Vui lòng chờ phản hồi. Không đóng màn hình hoặc bấm lại.', busy: true },
    success: { icon: 'check', tone: 'success', title: `${prefix}Check-in thành công`, text: demo ? 'Chỉ lưu trong phiên DEMO, không tạo check-in ở Backend.' : 'Hệ thống đã ghi nhận check-in của bạn.' },
    rejected: { icon: 'x-circle', tone: 'danger', title: 'Check-in bị từ chối', text: 'Hệ thống không chấp nhận check-in này.' },
    failed: { icon: 'alert-octagon', tone: 'danger', title: 'Không thực hiện được', text: 'Có lỗi xảy ra. Bạn có thể quét lại.' },
    uncertain: { icon: 'help-circle', tone: 'warning', title: 'Chưa xác định kết quả', text: 'Ứng dụng không biết check-in đã được ghi nhận hay chưa.' },
    cancelled: { icon: 'x', tone: 'neutral', title: 'Đã hủy quét', text: 'Bạn chưa check-in. Nhấn "Quét lại" khi sẵn sàng.' },
    timeout: { icon: 'clock', tone: 'warning', title: 'Hết thời gian chờ thẻ', text: 'Không nhận được thẻ nào.' },
    invalid: { icon: 'credit-card', tone: 'danger', title: 'Thẻ không hợp lệ', text: 'Thẻ này không dùng được để check-in Smart Office.' },
  };
  return table[state.status] || table.failed;
}
const toneColors = { brand: [colors.primarySoft, colors.onPrimarySoft], success: [colors.successBg, colors.success], warning: [colors.warningBg, colors.warning], danger: [colors.dangerBg, colors.danger], neutral: [colors.neutralStatusBg, colors.neutralStatus] };

function PulseRings({ active }) {
  const [progress] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (!active) return undefined;
    progress.setValue(0);
    const loop = Animated.loop(Animated.timing(progress, { toValue: 1, duration: 1600, easing: Easing.out(Easing.quad), useNativeDriver: Platform.OS !== 'web' }));
    loop.start();
    return () => loop.stop();
  }, [active, progress]);
  if (!active) return null;
  return <Animated.View aria-hidden pointerEvents="none" style={[styles.ring, { opacity: progress.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }), transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, 1.9] }) }] }]} />;
}

function Stage({ state, demo }) {
  const stage = stageFor(state, demo);
  const [bg, fg] = toneColors[stage.tone];
  return <Card variant="inverse" padding={spacing.xxl} style={{ alignItems: 'center', gap: spacing.lg }}>
    <View style={styles.iconWrap}>
      <PulseRings active={!!stage.pulse} />
      <View style={[styles.iconCircle, { backgroundColor: bg }]}>{stage.busy ? <ActivityIndicator color={fg} /> : <Icon name={stage.icon} size={34} color={fg} />}</View>
    </View>
    <View style={{ alignItems: 'center', gap: spacing.sm }} accessibilityLiveRegion="polite">
      <AppText variant="h2" color={colors.onInverse} style={{ textAlign: 'center' }} accessibilityRole="header">{stage.title}</AppText>
      {stage.text ? <AppText variant="small" color={colors.onInverseMuted} style={{ textAlign: 'center', maxWidth: 320 }}>{stage.text}</AppText> : null}
    </View>
  </Card>;
}

function Row({ icon, label, value }) {
  return <View style={[s.row, { alignItems: 'flex-start' }]}>
    <Icon name={icon} size={16} color={colors.muted} style={{ marginTop: 3 }} />
    <AppText variant="small" color={colors.textSecondary} style={{ width: 88 }}>{label}</AppText>
    <AppText variant="bodyStrong" style={{ flex: 1, textAlign: 'right' }}>{value}</AppText>
  </View>;
}

function LocationCard({ state, user, demo }) {
  const { location, tag, result } = state;
  const name = result?.locationName || location?.name;
  const type = result?.locationType || location?.type || tag?.type;
  return <Card style={{ gap: spacing.md }}>
    <View style={s.between}>
      <AppText variant="overline" color={colors.muted}>{result ? 'Vị trí đã check-in' : 'Vị trí trên thẻ'}</AppText>
      <StatusPill tone="brand" icon={type === 'office' ? 'briefcase' : 'users'} label={LOCATION_TYPE[type] || 'Vị trí'} />
    </View>
    <AppText variant="h2">{name}</AppText>
    {location?.description ? <View style={[s.row, { gap: spacing.xs + 2 }]}><Icon name="map-pin" size={14} color={colors.muted} /><AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>{location.description}</AppText></View> : null}
    <Divider />
    <Row icon="hash" label="Mã vị trí" value={tag?.code || '—'} />
    <Row icon="user" label="Tài khoản" value={user?.fullName || '—'} />
    {result ? <>
      <Row icon="clock" label="Thời gian" value={`${clock(result.checkedInAt)} · ${dayLabel(result.checkedInAt, { long: false })}`} />
      <Row icon="check-circle" label="Mã check-in" value={result.id} />
      {demo ? <InlineAlert tone="warning" icon="layers" message="Đây là kết quả của dữ liệu minh họa (DEMO), không phải check-in thật." /> : null}
    </> : null}
  </Card>;
}

const DEVICE_LABELS = [['ready', 'Sẵn sàng'], ['disabled', 'NFC tắt'], ['unsupported', 'Không hỗ trợ NFC']];
const TAG_LABELS = [['room-aurora', 'Phòng Aurora'], ['room-nexus', 'Phòng Nexus'], ['office', 'Khu làm việc chung'], ['unknown-location', 'Vị trí lạ'], ['invalid', 'Thẻ không hợp lệ'], ['none', 'Không có thẻ']];
const SERVER_LABELS = [['success', 'Thành công'], ['rejected', 'Bị từ chối'], ['error', 'Lỗi dịch vụ']];
const labelOf = (list, key) => list.find(([id]) => id === key)?.[1] || key;

function DemoPanel({ control, flow, status }) {
  const sim = useSyncExternalStore(control.subscribe, control.get);
  const [open, setOpen] = useState(false);
  const change = patch => {
    control.set(patch);
    if (patch.device && !['scanning', 'resolving', 'submitting'].includes(status)) flow.reset();
  };
  const group = (title, list, key) => <View style={{ gap: spacing.sm }}>
    <AppText variant="label" color={colors.textSecondary}>{title}</AppText>
    <View style={[s.row, { flexWrap: 'wrap', gap: spacing.sm }]}>{list.map(([id, label]) => <Chip key={id} label={label} selected={sim[key] === id} onPress={() => change({ [key]: id })} />)}</View>
  </View>;
  return <Card variant="flat" padding={0} style={{ overflow: 'hidden', gap: 0 }}>
    <Pressable accessibilityRole="button" accessibilityLabel="Mô phỏng NFC DEMO" accessibilityState={{ expanded: open }} aria-expanded={open} onPress={() => setOpen(value => !value)}
      style={({ pressed }) => [s.row, { padding: spacing.lg, minHeight: 64, backgroundColor: pressed ? colors.surfaceMuted : 'transparent' }]}>
      <View style={styles.toolIcon}><Icon name="sliders" size={16} color={colors.warning} /></View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="bodyStrong">Mô phỏng NFC</AppText>
        <AppText variant="caption" color={colors.warning} style={{ fontWeight: '700' }}>DEMO · {labelOf(DEVICE_LABELS, sim.device)} · {labelOf(TAG_LABELS, sim.tag)} · {labelOf(SERVER_LABELS, sim.server)}</AppText>
      </View>
      <Icon name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
    </Pressable>
    {open ? <View style={{ gap: spacing.lg, padding: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border }}>
      <AppText variant="small" color={colors.textSecondary}>Chọn tình huống rồi quét. Đây là dữ liệu giả lập: ứng dụng không đọc thẻ NFC thật trong chế độ này.</AppText>
      {group('Thiết bị', DEVICE_LABELS, 'device')}
      {group('Thẻ được đưa tới', TAG_LABELS, 'tag')}
      {group('Phản hồi máy chủ khi check-in', SERVER_LABELS, 'server')}
    </View> : null}
  </Card>;
}

export default function NfcCheckinScreen({ navigation }) {
  const { flow, state, adapterKind, demoControl, demoMode, openSettings } = useNfcCheckin();
  const user = useSelector(auth => auth.auth.user);
  const status = state.status;
  const showLocation = ['read', 'submitting', 'success'].includes(status) && (state.location || state.result);
  const done = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('Main'));

  const rescan = <Button key="rescan" title="Quét lại" variant="outline" icon="refresh-cw" onPress={() => flow.startScan()} style={{ flex: 1 }} />;
  const footers = {
    ready: [<Button key="start" title="Bắt đầu quét" size="lg" icon="radio" onPress={() => flow.startScan()} style={{ flex: 1 }} />],
    scanning: [<Button key="cancel" title="Hủy quét" size="lg" variant="outline" icon="x" onPress={() => flow.cancel()} style={{ flex: 1 }} />],
    resolving: [<Button key="cancel" title="Hủy" size="lg" variant="outline" icon="x" onPress={() => flow.cancel()} style={{ flex: 1 }} />],
    read: [rescan, <Button key="confirm" title="Xác nhận check-in" size="lg" icon="check-circle" onPress={() => flow.confirm()} style={{ flex: 2 }} />],
    submitting: [<Button key="confirm" title="Xác nhận check-in" size="lg" loading onPress={() => {}} style={{ flex: 1 }} />],
    success: [<Button key="again" title="Check-in khác" variant="outline" size="lg" onPress={() => flow.startScan()} style={{ flex: 3 }} />, <Button key="done" title="Xong" size="lg" icon="check" onPress={done} style={{ flex: 2 }} />],
    disabled: [<Button key="check" title="Kiểm tra lại" variant="outline" size="lg" onPress={() => flow.checkDevice()} style={{ flex: 2 }} />, <Button key="settings" title="Mở cài đặt NFC" size="lg" icon="settings" onPress={async () => { if (await openSettings()) flow.checkDevice(); }} style={{ flex: 3 }} />],
    unsupported: [<Button key="back" title="Quay lại" size="lg" variant="outline" icon="arrow-left" onPress={done} style={{ flex: 1 }} />],
    unavailable: [<Button key="back" title="Quay lại" size="lg" variant="outline" icon="arrow-left" onPress={done} style={{ flex: 1 }} />],
  };
  const retry = ['cancelled', 'timeout', 'invalid', 'failed', 'rejected', 'uncertain'].includes(status);
  const footer = (footers[status] || (retry ? [rescan] : null));

  const alertTone = { rejected: 'danger', failed: 'danger', invalid: 'danger', timeout: 'warning', uncertain: 'warning', cancelled: 'info' }[status];
  const showNotice = (alertTone && state.error) || (status === 'read' && state.error);

  return <Page footer={footer} contentStyle={{ paddingTop: spacing.lg, gap: spacing.xl }}>
    {adapterKind === 'mock'
      ? <InlineAlert tone="warning" icon="layers" title="Chế độ DEMO · thẻ NFC giả lập" message="Ứng dụng không đọc thẻ NFC thật. Dữ liệu thẻ và kết quả check-in đều là minh họa." />
      : demoMode ? <InlineAlert tone="info" icon="radio" title="Đọc thẻ NFC thật · check-in DEMO" message="Thẻ được đọc từ điện thoại, nhưng kết quả check-in chỉ lưu trong phiên DEMO và không gửi Backend." /> : null}

    <Stage state={state} demo={demoMode} />

    {showNotice ? <InlineAlert tone={alertTone || 'warning'} title={status === 'read' ? 'Chưa thể gửi check-in' : undefined} message={state.error} /> : null}
    {showLocation ? <LocationCard state={state} user={user} demo={demoMode} /> : null}

    {status === 'ready' ? <View style={{ gap: spacing.md }}>
      <SectionHeader title="Cách check-in" />
      {[['smartphone', 'Mở khóa điện thoại và nhấn "Bắt đầu quét".'], ['radio', 'Chạm mặt sau điện thoại (gần camera) vào thẻ NFC.'], ['check-circle', 'Kiểm tra vị trí hiển thị rồi xác nhận check-in.']].map(([icon, text], index) => <View key={text} style={[s.row, { alignItems: 'flex-start' }]}>
        <View style={styles.step}><AppText variant="label" color={colors.onPrimarySoft}>{index + 1}</AppText></View>
        <AppText variant="small" color={colors.textSecondary} style={{ flex: 1, paddingTop: 5 }}>{text}</AppText>
        <Icon name={icon} size={16} color={colors.muted} style={{ marginTop: 6 }} />
      </View>)}
    </View> : null}

    <InlineAlert tone="neutral" icon="shield" message="Thẻ chỉ cho biết vị trí. Ứng dụng không dùng mã thẻ để mở cửa hay cấp quyền; mọi check-in cần tài khoản đã đăng nhập và do hệ thống xác minh." />
    {demoControl ? <DemoPanel control={demoControl} flow={flow} status={status} /> : null}
  </Page>;
}

const styles = StyleSheet.create({
  iconWrap: { width: 96, height: 96, alignItems: 'center', justifyContent: 'center' },
  iconCircle: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute', width: 80, height: 80, borderRadius: 40, borderWidth: 2, borderColor: colors.chartAvailable },
  toolIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.warningBg, alignItems: 'center', justifyContent: 'center' },
  step: { width: 28, height: 28, borderRadius: radius.pill, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
});
