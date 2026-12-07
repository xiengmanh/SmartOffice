import React, { useState } from 'react';
import { View, Pressable } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { Page, ScreenHeader, Card, AppText, Avatar, Button, InlineAlert, Chip, StatusPill, Divider } from '../components/UI';
import Icon from '../components/Icon';
import { colors, spacing, styles as s } from '../theme';
import { useServices } from '../services/ServicesProvider';
import { scenarioChanged } from '../store';
import { roleLabel } from '../utils/labels';
import { GROUPS } from '../admin/capabilities';
import ChangePasswordCard from '../components/ChangePasswordCard';

const GROUP_LABEL = { users: 'Người dùng', rooms: 'Phòng', devices: 'Thiết bị', bookings: 'Lịch đặt' };

const SCENARIOS = [['normal', 'Bình thường'], ['empty', 'Dữ liệu trống'], ['error', 'Lỗi dịch vụ'], ['offline', 'Mất mạng'], ['conflict', 'Trùng lịch'], ['timeout', 'Timeout đặt phòng'], ['unauthorized', 'Hết phiên'],
  ['device-offline', 'Đèn: thiết bị offline'], ['device-rejected', 'Đèn: Backend từ chối'], ['device-timeout', 'Đèn: gửi lệnh timeout'], ['device-noack', 'Đèn: không có xác nhận'], ['device-invalid', 'Đèn: phản hồi sai'],
  ['forbidden', 'Admin: bị từ chối (403)'], ['admin-validation', 'Admin: lỗi validation (422)']];

function InfoRow({ icon, label, value }) {
  return <View style={[s.row, { minHeight: 48 }]}>
    <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={16} color={colors.textSecondary} /></View>
    <View style={{ flex: 1 }}>
      <AppText variant="caption" color={colors.muted}>{label}</AppText>
      <AppText variant="bodyStrong" numberOfLines={2}>{value}</AppText>
    </View>
  </View>;
}

export default function ProfileScreen() {
  const user = useSelector(state => state.auth.user);
  const scenario = useSelector(state => state.app.scenario);
  const services = useServices();
  const dispatch = useDispatch();
  const [error, setError] = useState(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const demo = services.config.mode === 'demo';

  return <Page>
    <ScreenHeader overline="Tài khoản" title="Hồ sơ của bạn" />
    <Card style={{ gap: spacing.lg }}>
      <View style={[s.row, { gap: spacing.lg }]}>
        <Avatar name={user?.fullName} size={60} tone="inverse" />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <AppText variant="h2" numberOfLines={1}>{user?.fullName}</AppText>
          <StatusPill tone="brand" icon="briefcase" label={roleLabel(user?.role) ? `Vai trò: ${roleLabel(user.role)}` : 'Vai trò chưa được cung cấp'} />
        </View>
      </View>
      <Divider />
      <View style={{ gap: spacing.xs }}>
        <InfoRow icon="mail" label="Email" value={user?.email || 'Email chưa được cung cấp'} />
        <InfoRow icon={demo ? 'layers' : 'server'} label="Nguồn dữ liệu" value={demo ? 'DEMO · Dữ liệu minh họa trong ứng dụng' : 'Hệ thống Smart Office'} />
      </View>
    </Card>

    <InlineAlert tone="info" icon="shield" title="Phiên đăng nhập"
      message={demo ? 'Phiên DEMO trong bộ nhớ. Không có tài khoản hay mã truy cập thật được tạo.' : 'Phiên đăng nhập được hệ thống kiểm tra. Đăng xuất sẽ xóa mã truy cập trên thiết bị này.'} />

    {user?.appRole === 'admin' && (demo || Object.keys(GROUPS).some(group => GROUPS[group].some(op => !services.admin.can(group, op).ok))) ? <Card variant="flat" style={{ gap: spacing.md }}>
      <AppText variant="h3">Trạng thái quản trị</AppText>
      <AppText variant="caption" color={colors.muted}>Giao diện quản trị chỉ hiển thị cho tài khoản ADMIN; phân quyền thật do hệ thống thực thi. {demo ? 'DEMO: mọi thao tác dùng dữ liệu mô phỏng.' : 'Thao tác bị khóa sẽ được ghi rõ bên dưới.'}</AppText>
      {Object.keys(GROUPS).map(group => {
        const blocked = GROUPS[group].filter(op => !services.admin.can(group, op).ok);
        return <View key={group} style={{ gap: spacing.xxs }}>
          <AppText variant="label">{GROUP_LABEL[group]}: {GROUPS[group].length - blocked.length}/{GROUPS[group].length} thao tác khả dụng</AppText>
          {blocked.length ? <AppText variant="caption" color={colors.muted}>Chưa khả dụng: {blocked.join(', ')}. {services.admin.can(group, blocked[0]).reason}</AppText> : null}
        </View>;
      })}
    </Card> : null}

    <ChangePasswordCard />
    {error ? <InlineAlert tone="danger" message={error} /> : null}
    <Button title="Đăng xuất" variant="danger" icon="log-out" onPress={() => services.logout().catch(() => setError('Không xóa được phiên lưu trên thiết bị; thử lại.'))} />
    {demo ? <Card variant="flat" padding={0} style={{ overflow: 'hidden', gap: 0 }}>
      <Pressable accessibilityRole="button" accessibilityLabel="Công cụ kiểm thử DEMO" accessibilityState={{ expanded: toolsOpen }} aria-expanded={toolsOpen} onPress={() => setToolsOpen(open => !open)}
        style={({ pressed }) => [s.row, { padding: spacing.lg, minHeight: 64, backgroundColor: pressed ? colors.surfaceMuted : 'transparent' }]}>
        <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: colors.warningBg, alignItems: 'center', justifyContent: 'center' }}><Icon name="sliders" size={16} color={colors.warning} /></View>
        <View style={{ flex: 1, gap: 2 }}>
          <AppText variant="bodyStrong">Công cụ kiểm thử</AppText>
          <AppText variant="caption" color={scenario === 'normal' ? colors.muted : colors.warning} style={scenario === 'normal' ? undefined : { fontWeight: '700' }}>
            {scenario === 'normal' ? 'Chỉ DEMO · mô phỏng lỗi mạng, trùng lịch, hết phiên...' : `Đang mô phỏng: ${SCENARIOS.find(([key]) => key === scenario)?.[1] || scenario}`}
          </AppText>
        </View>
        <Icon name={toolsOpen ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} />
      </Pressable>
      {toolsOpen ? <View style={{ gap: spacing.md, padding: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border }}>
        <AppText variant="small" color={colors.textSecondary}>Chọn tình huống rồi mở lại tab Phòng, Lịch hoặc màn Thiết bị để kiểm tra trạng thái giao diện (các tình huống bắt đầu bằng Đèn áp dụng khi bấm Bật hoặc Tắt đèn). Các lỗi này chỉ thuộc dữ liệu minh họa DEMO, không phản ánh Backend.</AppText>
        <View style={[s.row, { flexWrap: 'wrap', gap: spacing.sm }]}>
          {SCENARIOS.map(([key, label]) => <Chip key={key} label={label} selected={scenario === key} onPress={() => dispatch(scenarioChanged(key))} />)}
        </View>
      </View> : null}
    </Card> : null}
    <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>Smart Office · Mobile App · Lab 2</AppText>
  </Page>;
}
