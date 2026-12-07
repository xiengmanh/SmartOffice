import React, { useRef, useState } from 'react';
import { View } from 'react-native';
import { Card, AppText, Button, TextField, InlineAlert, IconButton } from './UI';
import { colors, spacing } from '../theme';
import { useServices } from '../services/ServicesProvider';

// Đổi mật khẩu cho mọi vai trò. Mật khẩu chỉ nằm trong state của form này: không ghi log, không lưu, không hiện trong thông báo lỗi.
// Thành công → services.account.changePassword kết thúc phiên cục bộ; màn đăng nhập hiển thị thông báo thành công.
const EMPTY = { currentPassword: '', newPassword: '', confirmPassword: '' };

export default function ChangePasswordCard() {
  const services = useServices();
  const demo = services.config.mode === 'demo';
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const lock = useRef(false);
  const newRef = useRef(null); const confirmRef = useRef(null);

  const set = key => value => { setValues(previous => ({ ...previous, [key]: value })); setErrors(previous => ({ ...previous, [key]: undefined })); setError(null); };
  const close = () => { setOpen(false); setValues(EMPTY); setErrors({}); setError(null); setVisible(false); };
  async function submit() {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(null); setErrors({});
    try { await services.account.changePassword(values); }
    catch (err) {
      if (err.fields) setErrors(err.fields);
      // Backend: 400 WRONG_PASSWORD → gắn vào ô mật khẩu hiện tại; lỗi khác hiển thị chung.
      else if (err.code === 'WRONG_PASSWORD') setErrors({ currentPassword: err.message });
      else setError(err.message || 'Không đổi được mật khẩu. Vui lòng thử lại.');
    } finally { lock.current = false; setBusy(false); }
  }
  const eye = <IconButton icon={visible ? 'eye-off' : 'eye'} label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onPress={() => setVisible(!visible)} size={36} />;
  const field = { secureTextEntry: !visible, autoCapitalize: 'none', autoCorrect: false, right: eye, editable: !busy };

  if (!open) return <Button title="Đổi mật khẩu" icon="key" variant="outline" onPress={() => setOpen(true)} accessibilityLabel="Đổi mật khẩu" />;
  return <Card style={{ gap: spacing.lg }}>
    <View style={{ gap: spacing.xs }}>
      <AppText variant="h3" accessibilityRole="header">Đổi mật khẩu</AppText>
      <AppText variant="small" color={colors.textSecondary}>{demo ? 'DEMO: không có mật khẩu thật; thao tác chỉ mô phỏng.' : 'Sau khi đổi, bạn cần đăng nhập lại bằng mật khẩu mới.'}</AppText>
    </View>
    <TextField label="Mật khẩu hiện tại" icon="lock" value={values.currentPassword} onChangeText={set('currentPassword')} error={errors.currentPassword}
      autoComplete="current-password" textContentType="password" returnKeyType="next" onSubmitEditing={() => newRef.current?.focus()} submitBehavior="submit" {...field} />
    <TextField ref={newRef} label="Mật khẩu mới" icon="lock" hint="Từ 8 đến 72 ký tự, khác mật khẩu hiện tại." value={values.newPassword} onChangeText={set('newPassword')} error={errors.newPassword}
      autoComplete="new-password" textContentType="newPassword" returnKeyType="next" onSubmitEditing={() => confirmRef.current?.focus()} submitBehavior="submit" {...field} />
    <TextField ref={confirmRef} label="Nhập lại mật khẩu mới" icon="lock" value={values.confirmPassword} onChangeText={set('confirmPassword')} error={errors.confirmPassword}
      autoComplete="new-password" textContentType="newPassword" returnKeyType="go" onSubmitEditing={submit} {...field} />
    {error ? <InlineAlert tone="danger" title="Không đổi được mật khẩu" message={error} /> : null}
    <View style={{ flexDirection: 'row', gap: spacing.md }}>
      <Button title="Hủy bỏ" variant="outline" disabled={busy} onPress={close} style={{ flex: 1 }} />
      <Button title="Đổi mật khẩu" loading={busy} onPress={submit} style={{ flex: 1 }} accessibilityLabel="Xác nhận đổi mật khẩu" />
    </View>
  </Card>;
}
