import React, { useState } from 'react';
import { View, Text, TextInput, Pressable, ScrollView, ActivityIndicator, KeyboardAvoidingView, Platform, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSelector } from 'react-redux';
import { styles as s, colors, spacing, radius, type, elevation, layout } from '../theme';
import config from '../config/appConfig';
import Icon from './Icon';

export { default as Icon } from './Icon';

/* ───────────── Typography ───────────── */
export function AppText({ variant = 'body', color = colors.text, style, children, ...props }) {
  return <Text style={[type[variant], { color }, style]} {...props}>{children}</Text>;
}

/* ───────────── Layout ───────────── */
export function Page({ children, keyboard = false, footer, contentStyle, scrollRef }) {
  const insets = useSafeAreaInsets();
  return <KeyboardAvoidingView style={s.screen} behavior={keyboard && Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView ref={scrollRef} keyboardShouldPersistTaps="handled" contentContainerStyle={[s.content, { paddingBottom: (footer ? spacing.xxl : spacing.xxxl) + (footer ? 0 : insets.bottom) }, contentStyle]}>{children}</ScrollView>
    {footer ? <View style={[ui.footer, { paddingBottom: spacing.md + insets.bottom }]}><View style={ui.footerInner}>{footer}</View></View> : null}
  </KeyboardAvoidingView>;
}

export function ScreenHeader({ overline, title, subtitle, right }) {
  return <View style={s.between}>
    <View style={{ flex: 1, gap: spacing.xs }}>
      {overline ? <AppText variant="overline" color={colors.muted}>{overline}</AppText> : null}
      <AppText variant="h1" accessibilityRole="header">{title}</AppText>
      {subtitle ? <AppText variant="small" color={colors.textSecondary}>{subtitle}</AppText> : null}
    </View>
    {right}
  </View>;
}

export function SectionHeader({ title, actionLabel, onAction, right }) {
  return <View style={[s.between, { minHeight: 32 }]}>
    <AppText variant="h3" accessibilityRole="header">{title}</AppText>
    {right}
    {actionLabel ? <Pressable accessibilityRole="button" accessibilityLabel={actionLabel} onPress={onAction} hitSlop={8} style={({ pressed }) => [s.row, { gap: spacing.xxs, opacity: pressed ? 0.6 : 1, minHeight: 32 }]}>
      <AppText variant="label" color={colors.primary}>{actionLabel}</AppText><Icon name="chevron-right" size={16} color={colors.primary} />
    </Pressable> : null}
  </View>;
}

/* ───────────── Buttons ───────────── */
const buttonTones = {
  primary: { bg: colors.primary, pressed: colors.primaryPressed, fg: colors.onPrimary, border: colors.primary },
  secondary: { bg: colors.primarySoft, pressed: '#D3EBE5', fg: colors.onPrimarySoft, border: colors.primarySoft },
  outline: { bg: colors.surface, pressed: colors.surfaceMuted, fg: colors.ink, border: colors.borderStrong },
  ghost: { bg: 'transparent', pressed: colors.primarySoft, fg: colors.primary, border: 'transparent' },
  danger: { bg: colors.surface, pressed: colors.dangerBg, fg: colors.danger, border: '#F3C5BF' },
  inverse: { bg: colors.surface, pressed: '#DCE5EE', fg: colors.ink, border: colors.surface },
};
export function Button({ title, onPress, disabled, loading, secondary, variant, size = 'md', icon, iconRight, testID, style, accessibilityLabel }) {
  const tone = buttonTones[variant || (secondary ? 'secondary' : 'primary')];
  const height = size === 'lg' ? 52 : size === 'sm' ? 40 : 48;
  const inactive = !!disabled || !!loading;
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel || title} accessibilityState={{ disabled: inactive, busy: !!loading }} testID={testID} disabled={inactive} onPress={onPress}
    hitSlop={size === 'sm' ? 4 : 0}
    style={({ pressed }) => [ui.button, { minHeight: height, backgroundColor: pressed ? tone.pressed : tone.bg, borderColor: tone.border, paddingHorizontal: size === 'sm' ? spacing.md : spacing.xl, opacity: inactive && !loading ? 0.45 : 1 }, style]}>
    {loading ? <ActivityIndicator color={tone.fg} /> : <>
      {icon ? <Icon name={icon} size={18} color={tone.fg} /> : null}
      <Text style={[type.bodyStrong, { color: tone.fg, fontSize: size === 'sm' ? 14 : 15 }]} numberOfLines={1}>{title}</Text>
      {iconRight ? <Icon name={iconRight} size={18} color={tone.fg} /> : null}
    </>}
  </Pressable>;
}

export function IconButton({ icon, label, onPress, tone = 'default', size = 40, disabled }) {
  const fg = tone === 'inverse' ? colors.onInverse : colors.ink;
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} disabled={disabled} hitSlop={(48 - size) / 2}
    style={({ pressed }) => [{ width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: pressed ? (tone === 'inverse' ? colors.inverseRaised : colors.surfaceMuted) : 'transparent', opacity: disabled ? 0.4 : 1 }]}>
    <Icon name={icon} size={20} color={fg} />
  </Pressable>;
}

/* ───────────── Inputs ───────────── */
export function TextField({ label, hint, error, icon, right, hideLabel = false, editable = true, onFocus, onBlur, style, ...props }) {
  const [focused, setFocused] = useState(false);
  const borderColor = error ? colors.danger : focused ? colors.focus : colors.borderStrong;
  return <View style={[{ gap: spacing.xs + 2 }, style]}>
    {hideLabel ? null : <AppText variant="label" color={colors.text}>{label}</AppText>}
    <View style={[ui.inputWrap, { borderColor, backgroundColor: editable ? colors.surface : colors.surfaceMuted }, focused && ui.inputFocused]}>
      {icon ? <Icon name={icon} size={18} color={focused ? colors.primary : colors.muted} /> : null}
      <TextInput accessibilityLabel={label} accessibilityHint={hint} placeholderTextColor={colors.placeholder} editable={editable}
        onFocus={event => { setFocused(true); onFocus?.(event); }} onBlur={event => { setFocused(false); onBlur?.(event); }}
        style={[ui.input, !editable && { color: colors.textSecondary }]} {...props} />
      {right}
    </View>
    {error ? <View style={[s.row, { gap: spacing.xs }]} accessibilityLiveRegion="polite"><Icon name="alert-circle" size={14} color={colors.danger} /><AppText variant="caption" color={colors.danger} style={{ flex: 1 }}>{error}</AppText></View>
      : hint ? <AppText variant="caption" color={colors.muted}>{hint}</AppText> : null}
  </View>;
}
// Tên cũ, giữ để không phá import.
export const Field = TextField;

// Ô trông như TextField nhưng bấm để mở hộp chọn (ngày/giờ). Giá trị hiển thị là chữ thân thiện, không phải ô nhập.
export function PickerField({ label, icon, value, error, hint, disabled, onPress, style }) {
  const borderColor = error ? colors.danger : colors.borderStrong;
  return <View style={[{ gap: spacing.xs + 2 }, style]}>
    <AppText variant="label" color={colors.text}>{label}</AppText>
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${value}`} accessibilityHint="Mở hộp chọn" accessibilityState={{ disabled: !!disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [ui.inputWrap, { borderColor, backgroundColor: disabled ? colors.surfaceMuted : pressed ? '#F8FAFB' : colors.surface }]}>
      {icon ? <Icon name={icon} size={18} color={colors.muted} /> : null}
      <Text numberOfLines={1} style={[type.body, { flex: 1, fontSize: 16, minHeight: layout.touch, textAlignVertical: 'center', lineHeight: layout.touch, color: disabled ? colors.textSecondary : colors.text }]}>{value}</Text>
      <Icon name="chevron-down" size={18} color={colors.muted} />
    </Pressable>
    {error ? <View style={[s.row, { gap: spacing.xs }]} accessibilityLiveRegion="polite"><Icon name="alert-circle" size={14} color={colors.danger} /><AppText variant="caption" color={colors.danger} style={{ flex: 1 }}>{error}</AppText></View>
      : hint ? <AppText variant="caption" color={colors.muted}>{hint}</AppText> : null}
  </View>;
}

export function Chip({ label, selected, onPress, count, icon, disabled }) {
  // Native: accessibilityState.selected (TalkBack). Web: aria-pressed cho nút bật/tắt.
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected: !!selected, disabled: !!disabled }} {...(Platform.OS === 'web' ? { 'aria-pressed': !!selected } : null)} onPress={onPress} disabled={disabled}
    style={({ pressed }) => [ui.chip, selected ? ui.chipSelected : pressed && { backgroundColor: colors.surfaceMuted }, disabled && { opacity: 0.45 }]}>
    {selected ? <Icon name="check" size={14} color={colors.onInverse} /> : icon ? <Icon name={icon} size={14} color={colors.textSecondary} /> : null}
    <AppText variant="label" color={selected ? colors.onInverse : colors.textSecondary}>{label}</AppText>
    {count !== undefined ? <View style={[ui.chipCount, selected && { backgroundColor: 'rgba(255,255,255,0.18)' }]}><AppText variant="caption" style={{ fontWeight: '700' }} color={selected ? colors.onInverse : colors.textSecondary}>{count}</AppText></View> : null}
  </Pressable>;
}

/* ───────────── Surfaces ───────────── */
const cardVariants = {
  default: { backgroundColor: colors.surface, borderColor: colors.border, ...elevation.card },
  flat: { backgroundColor: colors.surface, borderColor: colors.border },
  muted: { backgroundColor: colors.surfaceMuted, borderColor: colors.surfaceMuted },
  inverse: { backgroundColor: colors.inverse, borderColor: colors.inverse },
};
export function Card({ variant = 'default', padding = spacing.xl, onPress, style, children, ...props }) {
  const base = [ui.card, cardVariants[variant], { padding }, style];
  if (!onPress) return <View style={base} {...props}>{children}</View>;
  return <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [...base, pressed && { backgroundColor: variant === 'inverse' ? colors.inverseRaised : '#F8FAFB', borderColor: colors.borderStrong }]} {...props}>{children}</Pressable>;
}

export function Divider({ style }) { return <View style={[s.divider, style]} />; }

/* ───────────── Status ───────────── */
const tones = {
  success: { fg: colors.success, bg: colors.successBg }, warning: { fg: colors.warning, bg: colors.warningBg },
  danger: { fg: colors.danger, bg: colors.dangerBg }, info: { fg: colors.info, bg: colors.infoBg },
  neutral: { fg: colors.neutralStatus, bg: colors.neutralStatusBg }, brand: { fg: colors.onPrimarySoft, bg: colors.primarySoft },
};
export function StatusPill({ tone = 'neutral', icon, label }) {
  const t = tones[tone];
  return <View style={[ui.pill, { backgroundColor: t.bg }]} accessible accessibilityLabel={label}>
    {icon ? <Icon name={icon} size={13} color={t.fg} /> : <View style={[ui.dot, { backgroundColor: t.fg }]} />}
    <AppText variant="caption" color={t.fg} style={{ fontWeight: '700' }}>{label}</AppText>
  </View>;
}
// Trạng thái phòng là trạng thái hiện tại do nguồn dữ liệu cung cấp, không phải lịch trống.
export function roomStatus(status) {
  if (status === 'available') return { tone: 'success', icon: 'check-circle', label: 'Đang trống' };
  if (status === 'busy') return { tone: 'warning', icon: 'clock', label: 'Đang sử dụng' };
  return { tone: 'neutral', icon: 'help-circle', label: 'Chưa rõ trạng thái' };
}
export function bookingStatus(status) {
  if (status === 'confirmed') return { tone: 'success', icon: 'check-circle', label: 'Đã xác nhận' };
  if (status === 'pending') return { tone: 'warning', icon: 'clock', label: 'Chờ xác nhận' };
  if (status === 'completed') return { tone: 'neutral', icon: 'check', label: 'Đã hoàn thành' };
  if (status === 'cancelled' || status === 'rejected') return { tone: 'danger', icon: 'x-circle', label: status === 'cancelled' ? 'Đã hủy' : 'Bị từ chối' };
  return { tone: 'neutral', icon: 'info', label: String(status || 'Chưa rõ') };
}
export function Badge({ children, warning = false, tone }) {
  return <StatusPill tone={tone || (warning ? 'warning' : 'brand')} label={children} />;
}

const alertIcons = { info: 'info', success: 'check-circle', warning: 'alert-triangle', danger: 'alert-octagon', brand: 'info', neutral: 'info' };
export function InlineAlert({ tone = 'info', title, message, icon, children, action }) {
  if (!title && !message && !children) return null;
  const t = tones[tone];
  return <View accessibilityLiveRegion="polite" style={[ui.alert, { backgroundColor: t.bg }]}>
    <Icon name={icon || alertIcons[tone]} size={18} color={t.fg} style={{ marginTop: 2 }} />
    <View style={{ flex: 1, gap: spacing.xxs }}>
      {title ? <AppText variant="bodyStrong" color={t.fg}>{title}</AppText> : null}
      {message ? <AppText variant="small" color={title ? colors.text : t.fg}>{message}</AppText> : null}
      {children}
      {action}
    </View>
  </View>;
}
// Tên cũ: Notice({ text, error }).
export function Notice({ text, error = false, tone }) { return <InlineAlert tone={tone || (error ? 'danger' : 'info')} message={text} />; }

/* ───────────── Identity ───────────── */
export function Avatar({ name, size = 40, tone = 'brand' }) {
  const initials = (name || '?').trim().split(/\s+/).map(part => part[0]).slice(-2).join('').toUpperCase();
  const inverse = tone === 'inverse';
  return <View aria-hidden style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: inverse ? colors.primary : colors.primarySoft, alignItems: 'center', justifyContent: 'center' }}>
    <Text style={{ color: inverse ? colors.onPrimary : colors.onPrimarySoft, fontWeight: '700', fontSize: size * 0.4 }}>{initials}</Text>
  </View>;
}

// Logo: mặt bằng văn phòng 2×2, một ô được "đặt" (teal) — dấu ấn thương hiệu của app.
export function BrandMark({ size = 40, inverse = false }) {
  const gap = Math.max(2, Math.round(size * 0.08));
  const tile = Math.floor((size * 0.62 - gap) / 2);
  const base = inverse ? 'rgba(255,255,255,0.9)' : colors.onInverse;
  const cell = (color, faded) => <View style={{ width: tile, height: tile, borderRadius: Math.round(tile * 0.3), backgroundColor: color, opacity: faded ? 0.45 : 1 }} />;
  return <View aria-hidden style={{ width: size, height: size, borderRadius: size * 0.28, backgroundColor: inverse ? 'rgba(255,255,255,0.08)' : colors.inverse, borderWidth: inverse ? 1 : 0, borderColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center', gap }}>
    <View style={{ flexDirection: 'row', gap }}>{cell(colors.chartAvailable)}{cell(base)}</View>
    <View style={{ flexDirection: 'row', gap }}>{cell(base)}{cell(base, true)}</View>
  </View>;
}

/* ───────────── Mode & data states ───────────── */
// Trạng thái kết nối Backend (REAL). Chỉ nói về máy chủ Backend; trạng thái thiết bị/MQTT hiển thị riêng ở màn Thiết bị.
const LINK = {
  connecting: { icon: 'loader', label: 'Đang kết nối', tone: 'info' },
  connected: { icon: 'server', label: 'Đã kết nối Backend', tone: 'info' },
  lost: { icon: 'wifi-off', label: 'Mất kết nối', tone: 'danger' },
  retrying: { icon: 'refresh-cw', label: 'Đang thử kết nối lại', tone: 'warning' },
  unavailable: { icon: 'alert-triangle', label: 'Dịch vụ không khả dụng', tone: 'danger' },
};
export function ModeBanner() {
  const online = useSelector(state => state.app.online);
  const scenario = useSelector(state => state.app.scenario);
  const link = useSelector(state => state.app.link);
  const demo = config.mode === 'demo';
  const offline = !online || scenario === 'offline';
  const state = LINK[link] || LINK.connecting;
  const bg = state.tone === 'danger' ? colors.dangerBg : state.tone === 'warning' ? colors.warningBg : colors.primarySoft;
  const fg = state.tone === 'danger' ? colors.danger : state.tone === 'warning' ? colors.warning : colors.onPrimarySoft;
  return <View>
    <View style={[ui.banner, { backgroundColor: demo ? colors.warningBg : bg }]} accessibilityRole="text" accessibilityLiveRegion="polite" testID="connection-banner">
      <Icon name={demo ? 'layers' : state.icon} size={14} color={demo ? colors.warning : fg} />
      <AppText variant="caption" color={demo ? colors.warning : fg} style={{ fontWeight: '700', flex: 1 }} numberOfLines={1}>
        {demo ? 'DEMO · Dữ liệu minh họa · Không kết nối Backend' : state.label}
      </AppText>
    </View>
    {offline ? <View style={[ui.banner, { backgroundColor: colors.dangerBg }]} accessibilityLiveRegion="polite">
      <Icon name="wifi-off" size={14} color={colors.danger} />
      <AppText variant="caption" color={colors.danger} style={{ fontWeight: '700', flex: 1 }}>Thiết bị không có mạng{scenario === 'offline' ? ' (mô phỏng)' : ''} · Thao tác ghi bị tạm khóa</AppText>
    </View> : null}
  </View>;
}

export function Skeleton({ height = 16, width = '100%', style }) {
  return <View style={[{ height, width, borderRadius: radius.sm, backgroundColor: colors.surfaceMuted }, style]} />;
}

export function StateView({ icon, title, message, actionLabel, onAction, tone = 'neutral' }) {
  const t = tones[tone];
  return <Card variant="flat" style={{ alignItems: 'center', paddingVertical: spacing.xxxl, gap: spacing.md }}>
    <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: t.bg, alignItems: 'center', justifyContent: 'center' }}><Icon name={icon} size={24} color={t.fg} /></View>
    <AppText variant="h3" style={{ textAlign: 'center' }}>{title}</AppText>
    {message ? <AppText variant="small" color={colors.textSecondary} style={{ textAlign: 'center', maxWidth: 320 }}>{message}</AppText> : null}
    {actionLabel ? <Button title={actionLabel} variant="outline" size="sm" icon="refresh-cw" onPress={onAction} style={{ marginTop: spacing.xs }} /> : null}
  </Card>;
}

export function LoadingState({ rows = 2 }) {
  return <View style={{ gap: spacing.md }} accessible accessibilityLabel="Đang tải dữ liệu..." accessibilityLiveRegion="polite">
    {Array.from({ length: rows }, (_, index) => <Card key={index} variant="flat" style={{ gap: spacing.md }}>
      <View style={s.between}><Skeleton width={52} height={52} style={{ borderRadius: radius.md }} /><Skeleton width={96} height={24} style={{ borderRadius: radius.pill }} /></View>
      <Skeleton width="60%" height={18} /><Skeleton width="85%" height={14} />
    </Card>)}
    <View style={[s.row, { justifyContent: 'center', gap: spacing.sm }]}><ActivityIndicator size="small" color={colors.primary} /><AppText variant="caption" color={colors.muted}>Đang tải dữ liệu...</AppText></View>
  </View>;
}

export function ResourceState({ resource, empty, emptyMessage, emptyIcon = 'inbox', onRetry, skeletonRows, children }) {
  if (resource.loading) return <LoadingState rows={skeletonRows} />;
  if (resource.error) {
    const network = ['NETWORK', 'TIMEOUT'].includes(resource.error.code);
    return <StateView tone="danger" icon={network ? 'wifi-off' : 'alert-triangle'} title={network ? 'Không kết nối được dịch vụ' : 'Không tải được dữ liệu'} message={resource.error.message} actionLabel="Thử tải lại" onAction={onRetry} />;
  }
  if (empty) return <StateView icon={emptyIcon} title="Chưa có dữ liệu" message={emptyMessage || 'Không có kết quả phù hợp. Bạn có thể tải lại hoặc thay đổi bộ lọc.'} actionLabel="Tải lại dữ liệu" onAction={onRetry} />;
  return children;
}

export function InfoTile({ icon, label, value, style }) {
  return <View style={[ui.infoTile, style]}>
    <Icon name={icon} size={18} color={colors.primary} />
    <AppText variant="caption" color={colors.muted}>{label}</AppText>
    <AppText variant="bodyStrong" numberOfLines={2}>{value}</AppText>
  </View>;
}

const ui = StyleSheet.create({
  button: { borderRadius: radius.md, borderWidth: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.sm },
  inputWrap: { minHeight: layout.touch + 4, borderWidth: 1.5, borderRadius: radius.md, flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.md + 2, gap: spacing.sm + 2 },
  inputFocused: { boxShadow: '0px 0px 0px 3px rgba(15, 118, 110, 0.14)' },
  input: { flex: 1, minHeight: layout.touch, paddingVertical: spacing.md, fontSize: 16, color: colors.text, ...(Platform.OS === 'web' ? { outlineStyle: 'none' } : null) },
  chip: { minHeight: 40, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface, paddingHorizontal: spacing.md, flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 2 },
  chipSelected: { backgroundColor: colors.inverse, borderColor: colors.inverse },
  chipCount: { minWidth: 22, paddingHorizontal: 6, height: 20, borderRadius: 10, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  card: { borderRadius: radius.lg, borderWidth: 1, gap: spacing.md },
  pill: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs + 1, alignSelf: 'flex-start', paddingHorizontal: spacing.sm + 2, paddingVertical: spacing.xs, borderRadius: radius.pill },
  dot: { width: 6, height: 6, borderRadius: 3 },
  alert: { flexDirection: 'row', gap: spacing.md, padding: spacing.lg - 2, borderRadius: radius.md },
  banner: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: layout.gutter, paddingVertical: spacing.sm },
  footer: { backgroundColor: colors.surface, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: spacing.md, paddingHorizontal: layout.gutter, ...elevation.bar },
  footerInner: { width: '100%', maxWidth: layout.maxWidth - layout.gutter * 2, alignSelf: 'center', flexDirection: 'row', gap: spacing.md, alignItems: 'center' },
  infoTile: { flex: 1, minWidth: 0, gap: spacing.xs, padding: spacing.md + 2, borderRadius: radius.md, backgroundColor: colors.surfaceMuted },
});
