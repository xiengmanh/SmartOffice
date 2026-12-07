import React, { useState } from 'react';
import { View, StyleSheet, Pressable } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { Page, ScreenHeader, Card, AppText, StatusPill, ResourceState, SectionHeader, Divider, Button, TextField, InlineAlert, bookingStatus } from '../components/UI';
import { FormSheet, ConfirmDialog, useAdminAction } from '../components/AdminUI';
import Icon from '../components/Icon';
import { useResource } from '../hooks/useResource';
import { useServices } from '../services/ServicesProvider';
import { dayMonth, shortWeekday, clock, durationLabel, dayLabel, dateKey } from '../utils/format';
import { bookingCreated } from '../store';
import { colors, spacing, radius, styles as s } from '../theme';

function BookingItem({ item, expanded, onToggle, past, onEdit, onCancel }) {
  const date = dayMonth(item.startAt);
  const duration = durationLabel(item.startAt, item.endAt);
  // Vùng bấm (mở rộng/thu gọn) tách riêng khỏi nút Sửa/Hủy: trên web, nút lồng trong nút là HTML không hợp lệ.
  return <Card padding={spacing.lg} style={{ gap: spacing.md, opacity: past ? 0.85 : 1 }}>
    <Pressable onPress={onToggle} accessibilityRole="button" accessibilityLabel={`Chi tiết lịch ${item.title || item.id}`} accessibilityState={{ expanded }} aria-expanded={expanded} style={({ pressed }) => [{ gap: spacing.md, opacity: pressed ? 0.7 : 1 }]}>
    <View style={[s.row, { alignItems: 'flex-start', gap: spacing.lg }]}>
      <View style={[styles.date, past && { backgroundColor: colors.surfaceMuted }]}>
        <AppText variant="caption" color={past ? colors.muted : colors.onPrimarySoft} style={{ fontWeight: '700' }}>{shortWeekday(item.startAt)}</AppText>
        <AppText variant="h2" color={past ? colors.textSecondary : colors.onPrimarySoft} style={{ lineHeight: 26 }}>{date.day}</AppText>
        <AppText variant="caption" color={past ? colors.muted : colors.onPrimarySoft}>{date.month}</AppText>
      </View>
      <View style={{ flex: 1, gap: spacing.xs }}>
        <View style={[s.between, { alignItems: 'flex-start' }]}>
          <AppText variant="h3" numberOfLines={2} style={{ flex: 1 }}>{item.title || 'Cuộc họp'}</AppText>
          <Icon name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={colors.muted} style={{ marginTop: 3 }} />
        </View>
        <View style={[s.row, { gap: spacing.xs + 2 }]}><Icon name="clock" size={13} color={colors.muted} /><AppText variant="small" color={colors.textSecondary}>{clock(item.startAt)} – {clock(item.endAt)}{duration ? ` · ${duration}` : ''}</AppText></View>
        <View style={[s.row, { gap: spacing.xs + 2 }]}><Icon name="map-pin" size={13} color={colors.muted} /><AppText variant="small" color={colors.textSecondary} numberOfLines={1} style={{ flex: 1 }}>{item.roomName || item.roomId}</AppText></View>
        <View style={{ marginTop: spacing.xs }}><StatusPill {...bookingStatus(item.status)} /></View>
      </View>
    </View>
    {expanded ? <>
      <Divider />
      <View style={{ gap: spacing.sm }}>
        <Detail label="Mã lịch" value={item.id} />
        <Detail label="Ngày" value={dayLabel(item.startAt)} />
        <Detail label="Số người" value={item.attendeeCount ?? 'Chưa cung cấp'} />
      </View>
    </> : null}
    </Pressable>
    {onEdit ? <View style={[s.row, { gap: spacing.sm }]}>
      <Button title="Sửa lịch" icon="edit-2" variant="outline" size="sm" onPress={onEdit} accessibilityLabel={`Sửa lịch ${item.title || item.id}`} style={{ flex: 1 }} />
      <Button title="Hủy lịch" icon="x-circle" variant="danger" size="sm" onPress={onCancel} accessibilityLabel={`Hủy lịch ${item.title || item.id}`} style={{ flex: 1 }} />
    </View> : null}
  </Card>;
}
function Detail({ label, value }) {
  return <View style={s.between}><AppText variant="small" color={colors.textSecondary}>{label}</AppText><AppText variant="label" style={{ flexShrink: 1, textAlign: 'right' }}>{String(value)}</AppText></View>;
}

export default function MyBookingsScreen() {
  const services = useServices();
  const version = useSelector(state => state.app.bookingVersion);
  const resource = useResource(async () => ({ items: await services.bookings.listMine(), loadedAt: Date.now() }), version);
  const [expanded, setExpanded] = useState(null);
  const dispatch = useDispatch();
  const action = useAdminAction();
  const [form, setForm] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [notice, setNotice] = useState(null);
  const now = resource.data?.loadedAt;
  const sorted = [...(resource.data?.items || [])].sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
  // Lịch đã hủy không được tính là "sắp tới" dù giờ họp còn ở tương lai: gom riêng để người dùng không nhầm.
  const cancelled = sorted.filter(item => item.status === 'cancelled').reverse();
  const upcoming = sorted.filter(item => item.status !== 'cancelled' && Date.parse(item.endAt) >= now);
  const past = sorted.filter(item => item.status !== 'cancelled' && Date.parse(item.endAt) < now).reverse();
  const toggle = id => () => setExpanded(expanded === id ? null : id);
  const closeForm = () => { setForm(null); action.reset(); };
  const set = (key, value) => setForm(previous => ({ ...previous, values: { ...previous.values, [key]: value }, errors: { ...previous.errors, [key]: undefined } }));
  const synced = async () => { dispatch(bookingCreated()); await resource.refresh(); };
  const openEdit = item => { setNotice(null); action.reset(); setForm({ id: item.id, item, values: { title: item.title || '', date: dateKey(item.startAt), startTime: clock(item.startAt), endTime: clock(item.endAt), attendeeCount: item.attendeeCount ? String(item.attendeeCount) : '' }, errors: {} }); };
  const submitEdit = async () => {
    const { item, values } = form;
    const outcome = await action.run(() => services.bookings.update(item.id, { roomId: item.roomId, ...values, attendeeCount: values.attendeeCount.trim() }, { originalStartAt: item.startAt }));
    if (outcome.ok) { setForm(null); setNotice('Đã cập nhật lịch đặt.'); await synced(); return; }
    if (outcome.error?.fields) setForm(previous => ({ ...previous, errors: outcome.error.fields }));
    else if (outcome.error?.status === 404 || outcome.error?.code === 'BOOKING_NOT_ACTIVE') await resource.refresh();
  };
  const runCancel = async () => {
    const outcome = await action.run(() => services.bookings.cancel(confirm.id));
    if (outcome.ok) { setConfirm(null); setNotice('Đã hủy lịch đặt. Lịch được chuyển sang mục "Đã hủy".'); await synced(); return; }
    if (outcome.error?.status === 404 || outcome.error?.code === 'BOOKING_NOT_ACTIVE') await resource.refresh();
  };
  const fieldError = key => form?.errors?.[key];

  return <Page>
    <ScreenHeader overline="Lịch họp" title="Lịch của tôi"
      subtitle={`Thông tin từ ${services.config.mode === 'demo' ? 'phiên DEMO hiện tại' : 'hệ thống'}.`} />
    {notice ? <InlineAlert tone="success" title="Hoàn tất" message={notice} /> : null}
    <ResourceState resource={resource} empty={!resource.data?.items.length} onRetry={resource.reload} emptyIcon="calendar"
      emptyMessage="Bạn chưa có lịch họp nào. Vào tab Phòng để chọn phòng và đặt lịch.">
      <View style={{ gap: spacing.xxl }}>
        {[['Sắp tới', upcoming, false], ['Đã diễn ra', past, true], ['Đã hủy', cancelled, true]].filter(([, list]) => list.length).map(([title, list, isPast]) => <View key={title} style={{ gap: spacing.md }}>
          <SectionHeader title={title} right={<AppText variant="label" color={colors.muted}>{list.length} lịch</AppText>} />
          {list.map(item => <BookingItem key={item.id} item={item} past={isPast} expanded={expanded === item.id} onToggle={toggle(item.id)}
            onEdit={title === 'Sắp tới' && item.status === 'confirmed' ? () => openEdit(item) : undefined} onCancel={() => { setNotice(null); action.reset(); setConfirm(item); }} />)}
        </View>)}
      </View>
    </ResourceState>
    <FormSheet visible={!!form} title="Sửa lịch đặt" subtitle={form ? `${form.item.roomName || form.item.roomId} · chỉ sửa được tên, giờ và số người` : undefined} busy={action.busy} onClose={closeForm}
      footer={<><Button title="Hủy bỏ" variant="outline" disabled={action.busy} onPress={closeForm} style={{ flex: 1 }} /><Button title="Lưu thay đổi" loading={action.busy} onPress={submitEdit} style={{ flex: 1 }} /></>}>
      {form ? <>
        <TextField label="Tên cuộc họp" value={form.values.title} onChangeText={value => set('title', value)} error={fieldError('title')} maxLength={120} />
        <TextField label="Ngày (YYYY-MM-DD)" value={form.values.date} onChangeText={value => set('date', value)} error={fieldError('date')} autoCapitalize="none" />
        <TextField label="Giờ bắt đầu (HH:mm)" value={form.values.startTime} onChangeText={value => set('startTime', value)} error={fieldError('startTime')} autoCapitalize="none" />
        <TextField label="Giờ kết thúc (HH:mm)" value={form.values.endTime} onChangeText={value => set('endTime', value)} error={fieldError('endTime')} autoCapitalize="none" />
        <TextField label="Số người tham gia" value={form.values.attendeeCount} onChangeText={value => set('attendeeCount', value)} error={fieldError('attendeeCount')} keyboardType="number-pad" />
        {action.error && !Object.values(form.errors).some(Boolean) ? <InlineAlert tone="danger" title="Không lưu được" message={action.error} /> : null}
      </> : null}
    </FormSheet>
    <ConfirmDialog visible={!!confirm} busy={action.busy} error={action.error} danger title="Hủy lịch đặt?" confirmLabel="Hủy lịch" onConfirm={runCancel} onCancel={() => { setConfirm(null); action.reset(); }}
      message={confirm ? `${confirm.title || 'Cuộc họp'} · ${confirm.roomName || confirm.roomId} · ${dayLabel(confirm.startAt)} ${clock(confirm.startAt)}–${clock(confirm.endAt)}. Phòng sẽ được trả lại cho người khác đặt.` : ''} />
  </Page>;
}

const styles = StyleSheet.create({
  date: { width: 56, paddingVertical: spacing.sm, borderRadius: radius.md, backgroundColor: colors.primarySoft, alignItems: 'center', gap: 2 },
});
