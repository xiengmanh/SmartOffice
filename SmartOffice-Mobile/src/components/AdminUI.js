import React, { useCallback, useEffect, useRef, useState } from 'react';
import { View, Modal, ScrollView, Pressable, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText, Button, Icon, InlineAlert, StatusPill } from './UI';
import { colors, spacing, radius, elevation, styles as s } from '../theme';
import { useServices } from '../services/ServicesProvider';

// Hộp thoại dạng sheet cho form quản trị. Đóng bằng nút Đóng; không tự đóng khi đang gửi.
export function FormSheet({ visible, title, subtitle, onClose, busy, children, footer }) {
  const insets = useSafeAreaInsets();
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={() => { if (!busy) onClose(); }} accessibilityViewIsModal>
    <View style={styles.backdrop}>
      <Pressable style={StyleSheet.absoluteFill} onPress={() => { if (!busy) onClose(); }} accessibilityLabel="Đóng hộp thoại" accessibilityRole="button" />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.sheetWrap} pointerEvents="box-none">
        <View style={[styles.sheet, { paddingBottom: spacing.lg + insets.bottom }]}>
          <View style={[s.between, { alignItems: 'flex-start' }]}>
            <View style={{ flex: 1, gap: spacing.xxs }}>
              <AppText variant="h2" accessibilityRole="header">{title}</AppText>
              {subtitle ? <AppText variant="small" color={colors.textSecondary}>{subtitle}</AppText> : null}
            </View>
            <Button title="Đóng" variant="ghost" size="sm" disabled={busy} onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 1 }} contentContainerStyle={{ gap: spacing.lg, paddingVertical: spacing.sm }}>{children}</ScrollView>
          {footer ? <View style={[s.row, { gap: spacing.md }]}>{footer}</View> : null}
        </View>
      </KeyboardAvoidingView>
    </View>
  </Modal>;
}

// Xác nhận trước thao tác ảnh hưởng dữ liệu.
export function ConfirmDialog({ visible, title, message, confirmLabel = 'Xác nhận', danger, busy, error, onConfirm, onCancel }) {
  return <FormSheet visible={visible} title={title} busy={busy} onClose={onCancel}
    footer={<>
      <Button title="Hủy bỏ" variant="outline" disabled={busy} onPress={onCancel} style={{ flex: 1 }} />
      <Button title={confirmLabel} variant={danger ? 'danger' : 'primary'} loading={busy} onPress={onConfirm} style={{ flex: 1 }} accessibilityLabel={confirmLabel} />
    </>}>
    <AppText variant="body">{message}</AppText>
    {error ? <InlineAlert tone="danger" title="Không thực hiện được" message={error} /> : null}
  </FormSheet>;
}

// Thao tác chưa khả dụng: nêu rõ lý do (không giả lập thành công).
export function CapNotice({ cap, title = 'Chưa khả dụng' }) {
  if (!cap || cap.ok) return null;
  return <InlineAlert tone="neutral" icon="slash" title={title} message={cap.reason} />;
}

// Nút thao tác bị khóa theo năng lực: hiển thị lý do ngay dưới nút.
export function GatedButton({ cap, title, icon, variant, onPress, size = 'sm', style, accessibilityLabel }) {
  return <View style={[{ gap: spacing.xs }, style]}>
    <Button title={title} icon={icon} variant={variant} size={size} disabled={!cap.ok} onPress={onPress} accessibilityLabel={accessibilityLabel || title} />
  </View>;
}

// Thông điệp lỗi hiển thị cho người dùng từ AppError của thao tác quản trị (không bao giờ chứa mật khẩu/token).
export function adminErrorMessage(error) {
  if (!error) return null;
  if (error.code === 'FORBIDDEN_ROLE' || error.status === 403) return error.message || 'Bạn không có quyền thực hiện thao tác này.';
  if (error.code === 'TIMEOUT' || error.code === 'NETWORK') return `${error.message} Hãy làm mới danh sách để kiểm tra kết quả trước khi thử lại.`;
  return error.message || 'Đã xảy ra lỗi.';
}

// Chạy một thao tác ghi: khóa đồng bộ chống bấm đúp, trạng thái busy/error, 401 → hết phiên. Không tự retry.
export function useAdminAction() {
  const services = useServices();
  const lock = useRef(false);
  const mounted = useRef(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [fields, setFields] = useState({});
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const run = useCallback(async fn => {
    if (lock.current) return { ok: false, duplicate: true };
    lock.current = true; setBusy(true); setError(null); setFields({});
    try { const value = await fn(); return { ok: true, value }; } catch (err) {
      if (err.status === 401) services.expire();
      if (mounted.current) { setError(adminErrorMessage(err)); setFields(err.fields || {}); }
      return { ok: false, error: err };
    } finally { lock.current = false; if (mounted.current) setBusy(false); }
  }, [services]);
  const reset = useCallback(() => { setError(null); setFields({}); }, []);
  return { run, busy, error, fields, reset };
}

export function RoleBadge({ role }) {
  return role === 'admin' ? <StatusPill tone="brand" icon="shield" label="Quản trị viên" /> : <StatusPill tone="neutral" icon="user" label="Nhân viên" />;
}

// Thẻ số liệu cho tổng quan. section.state: ok | error | unavailable.
export function StatCard({ icon, label, value, caption, section, testID }) {
  const unavailable = section?.state === 'unavailable'; const failed = section?.state === 'error';
  return <View style={styles.stat} testID={testID} accessible accessibilityLabel={`${label}: ${unavailable ? 'chưa khả dụng' : failed ? 'lỗi tải' : value}`}>
    <View style={[s.between]}><Icon name={icon} size={18} color={colors.primary} />{unavailable ? <Icon name="slash" size={14} color={colors.muted} /> : null}</View>
    <AppText variant="caption" color={colors.muted}>{label}</AppText>
    <AppText variant={unavailable || failed ? 'label' : 'h2'} numberOfLines={2}>{unavailable ? 'Chưa khả dụng' : failed ? 'Lỗi tải' : value}</AppText>
    {caption ? <AppText variant="caption" color={colors.textSecondary}>{caption}</AppText> : null}
  </View>;
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(11,31,51,0.55)', justifyContent: 'flex-end' },
  sheetWrap: { width: '100%', maxWidth: 640, alignSelf: 'center', maxHeight: '92%', flexShrink: 1 },
  sheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.xl, gap: spacing.lg, flexShrink: 1, minHeight: 0, ...elevation.raised },
  stat: { flexGrow: 1, flexBasis: '45%', minWidth: 140, gap: spacing.xs, padding: spacing.lg, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
});
