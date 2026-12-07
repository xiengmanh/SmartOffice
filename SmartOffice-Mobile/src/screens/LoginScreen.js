import React, { useRef, useState } from 'react';
import { View, ScrollView, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { TextField, Button, InlineAlert, AppText, BrandMark, IconButton, Icon, Chip } from '../components/UI';
import { colors, spacing, radius, layout, styles as s } from '../theme';
import { useServices } from '../services/ServicesProvider';
import { validateLogin } from '../utils/validation';

const features = [['grid', 'Phòng họp'], ['calendar', 'Đặt lịch'], ['cpu', 'IoT · Lab 3']];

export default function LoginScreen() {
  const services = useServices();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [fieldError, setFieldError] = useState({ email: null, password: null });
  const [error, setError] = useState(null);
  const busy = useRef(false);
  const passwordRef = useRef(null);
  const online = useSelector(state => state.app.online);
  const notice = useSelector(state => state.auth.notice);
  const demo = services.config.mode === 'demo';

  async function submit() {
    const validation = validateLogin(email, password);
    if (validation) {
      // validateLogin kiểm tra email trước; nếu email hợp lệ thì lỗi thuộc về mật khẩu.
      setFieldError(validateLogin(email, 'x') ? { email: validation, password: null } : { email: null, password: validation });
      setError(null);
      return;
    }
    if (busy.current || !online) return;
    busy.current = true; setLoading(true); setError(null); setFieldError({ email: null, password: null });
    try { await services.login({ email: email.trim(), password }); }
    catch (err) { setError(err.message); }
    finally { busy.current = false; setLoading(false); }
  }

  return <KeyboardAvoidingView style={s.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, backgroundColor: colors.surface }}>
      <View style={styles.hero}>
        <View style={styles.inner}>
          <View style={[s.row, { gap: spacing.md }]}>
            <BrandMark size={44} inverse />
            <View><AppText variant="h3" color={colors.onInverse} style={{ fontWeight: '700' }}>Smart Office</AppText><AppText variant="caption" color={colors.onInverseMuted}>Văn phòng thông minh</AppText></View>
          </View>
          <AppText variant="display" color={colors.onInverse} accessibilityRole="header" style={{ marginTop: spacing.xxxl }}>Không gian làm việc,{'\n'}trong tầm tay bạn.</AppText>
          <AppText variant="body" color={colors.onInverseMuted} style={{ marginTop: spacing.md }}>Tìm phòng họp, đặt lịch và theo dõi văn phòng thông minh từ một ứng dụng.</AppText>
          <View style={[s.row, { marginTop: spacing.xxl, gap: spacing.sm, flexWrap: 'wrap' }]}>
            {features.map(([icon, label]) => <View key={label} style={styles.feature}><Icon name={icon} size={14} color={colors.chartAvailable} /><AppText variant="caption" color={colors.onInverse} style={{ fontWeight: '600' }}>{label}</AppText></View>)}
          </View>
        </View>
      </View>

      <View style={[styles.sheet, { paddingBottom: spacing.xxxl + insets.bottom }]}>
        <View style={[styles.inner, { gap: spacing.xl }]}>
          <View style={{ gap: spacing.xs }}>
            <AppText variant="h2" accessibilityRole="header">Đăng nhập</AppText>
            <AppText variant="small" color={colors.textSecondary}>Dùng tài khoản văn phòng do quản trị viên cấp.</AppText>
          </View>
          <TextField label="Email" icon="mail" value={email} error={fieldError.email}
            onChangeText={value => { setEmail(value); if (fieldError.email) setFieldError(prev => ({ ...prev, email: null })); }}
            autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" placeholder="ban@congty.com"
            returnKeyType="next" onSubmitEditing={() => passwordRef.current?.focus()} submitBehavior="submit" />
          <TextField ref={passwordRef} label="Mật khẩu" icon="lock" value={password} error={fieldError.password}
            onChangeText={value => { setPassword(value); if (fieldError.password) setFieldError(prev => ({ ...prev, password: null })); }}
            secureTextEntry={!visible} autoCapitalize="none" autoCorrect={false} autoComplete="current-password" textContentType="password" placeholder="Nhập mật khẩu"
            returnKeyType="go" onSubmitEditing={submit}
            right={<IconButton icon={visible ? 'eye-off' : 'eye'} label={visible ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'} onPress={() => setVisible(!visible)} size={36} />} />
          {notice && !error ? <InlineAlert tone={notice.tone === 'success' ? 'success' : 'warning'} title={notice.tone === 'success' ? 'Hoàn tất' : 'Phiên đăng nhập kết thúc'} message={notice.message} /> : null}
          {error ? <InlineAlert tone="danger" title="Không thể đăng nhập" message={error} /> : null}
          {!online ? <InlineAlert tone="warning" icon="wifi-off" title="Đang mất kết nối" message="Kết nối mạng để đăng nhập." /> : null}
          <Button title="Đăng nhập" size="lg" iconRight="arrow-right" loading={loading} disabled={!online} onPress={submit} />
          {/* Chọn tài khoản DEMO chỉ có ở DEMO MODE: REAL MODE không bao giờ cho tự chọn vai trò, vai trò do Backend quyết định. */}
          {demo ? <View style={{ gap: spacing.sm }}>
            <AppText variant="label">Tài khoản DEMO</AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              <Chip label="Nhân viên (DEMO)" selected={email === 'demo@example.com'} onPress={() => { setEmail('demo@example.com'); setPassword('demo-input'); setError(null); }} />
              <Chip label="Quản trị viên (DEMO)" selected={email === 'admin.demo@example.com'} onPress={() => { setEmail('admin.demo@example.com'); setPassword('demo-input'); setError(null); }} />
            </View>
          </View> : null}
          {demo ? <InlineAlert tone="info" icon="layers" title="Chế độ DEMO" message="Nhập email đúng định dạng và mật khẩu bất kỳ. Không dùng tài khoản thật — phiên DEMO chỉ tồn tại trong bộ nhớ." /> : null}
          <AppText variant="caption" color={colors.muted} style={{ textAlign: 'center' }}>Smart Office · Lab 2</AppText>
        </View>
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.inverse, paddingHorizontal: layout.gutter, paddingTop: spacing.xxxl, paddingBottom: spacing.huge + spacing.xxl },
  inner: { width: '100%', maxWidth: 480, alignSelf: 'center' },
  feature: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2, paddingHorizontal: spacing.md, paddingVertical: spacing.xs + 2, borderRadius: radius.pill, backgroundColor: 'rgba(255,255,255,0.08)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  sheet: { flex: 1, backgroundColor: colors.surface, marginTop: -spacing.xxl, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, paddingHorizontal: layout.gutter, paddingTop: spacing.xxl },
});
