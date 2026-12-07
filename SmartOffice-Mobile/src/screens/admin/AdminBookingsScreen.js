import React, { useState } from 'react';
import { View } from 'react-native';
import { useDispatch } from 'react-redux';
import { Page, ScreenHeader, TextField, Chip, Card, AppText, Button, InlineAlert, ResourceState, StatusPill, Icon, bookingStatus } from '../../components/UI';
import { FormSheet, ConfirmDialog, CapNotice, useAdminAction } from '../../components/AdminUI';
import { colors, spacing, styles as s } from '../../theme';
import { useServices } from '../../services/ServicesProvider';
import { useResource } from '../../hooks/useResource';
import { validateBookingTime, validateAdminBooking } from '../../admin/validation';
import { bookingCreated } from '../../store';
import { clock, dateKey, dayLabel } from '../../utils/format';
import { officeDate } from '../../utils/validation';

const STATUS = [['all', 'Tất cả'], ['confirmed', 'Đã xác nhận'], ['completed', 'Hoàn thành'], ['cancelled', 'Đã hủy']];

export default function AdminBookingsScreen() {
  const services = useServices();
  const admin = services.admin;
  const demo = services.config.mode === 'demo';
  const listCap = admin.can('bookings', 'list');
  const createCap = admin.can('bookings', 'create'); const cancelCap = admin.can('bookings', 'cancel'); const updateCap = admin.can('bookings', 'update');
  const resource = useResource(async () => ({ bookings: listCap.ok ? await admin.bookings.list() : [], rooms: admin.can('rooms', 'list').ok ? await admin.rooms.list().catch(() => []) : [], users: admin.can('users', 'list').ok ? await admin.users.list().catch(() => []) : [] }));
  const dispatch = useDispatch();
  const [roomFilter, setRoomFilter] = useState('all');
  const [status, setStatus] = useState('all');
  const [date, setDate] = useState('');
  const [form, setForm] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const action = useAdminAction();
  const bookings = resource.data?.bookings || []; const rooms = resource.data?.rooms || []; const users = resource.data?.users || [];
  const [created, setCreated] = useState(null);
  const dateOk = /^\d{4}-\d{2}-\d{2}$/.test(date.trim());
  const shown = bookings.filter(item => (roomFilter === 'all' || item.roomId === roomFilter) && (status === 'all' || item.status === status) && (!dateOk || dateKey(item.startAt) === date.trim()));

  const closeForm = () => { setForm(null); action.reset(); };
  // Làm mới danh sách này và báo cho Dashboard (bookingVersion) để số liệu lịch đặt không bị cũ.
  const synced = async () => { dispatch(bookingCreated()); await resource.refresh(); };
  const openCreate = () => { setCreated(null); action.reset(); setForm({ mode: 'create', values: { roomId: '', userId: '', title: '', date: officeDate(), startTime: '', endTime: '', attendeeCount: '' }, errors: {} }); };
  const set = (key, value) => setForm(previous => ({ ...previous, values: { ...previous.values, [key]: value }, errors: { ...previous.errors, [key]: undefined } }));
  const fieldError = key => form?.errors?.[key];
  const submitForm = async () => {
    if (form.mode === 'create') {
      const check = validateAdminBooking(form.values, { rooms, users });
      if (Object.keys(check.errors).length) { setForm({ ...form, errors: check.errors }); return; }
      const outcome = await action.run(() => admin.bookings.create(form.values));
      if (outcome.ok) { setForm(null); setCreated(outcome.value); await synced(); }
      return;
    }
    const check = validateBookingTime(form.values);
    if (Object.keys(check.errors).length) { setForm({ ...form, errors: check.errors }); return; }
    const outcome = await action.run(() => admin.bookings.update(form.id, form.values));
    if (outcome.ok) { setForm(null); await synced(); }
  };
  const runCancel = async () => { const outcome = await action.run(() => admin.bookings.cancel(confirm.id)); if (outcome.ok) { setConfirm(null); await synced(); } };

  return <Page>
    <ScreenHeader overline="Quản trị" title="Lịch đặt phòng" subtitle={resource.data && listCap.ok ? `${shown.length}/${bookings.length} lịch` : undefined}
      right={listCap.ok ? <Button title="Thêm lịch" icon="plus" size="sm" disabled={!createCap.ok || !resource.data} onPress={openCreate} accessibilityLabel="Thêm lịch đặt phòng" /> : undefined} />
    {created ? <InlineAlert tone="success" title="Đã tạo lịch đặt" message={`${created.title || 'Cuộc họp'} · ${created.roomName || created.roomId} · ${dayLabel(created.startAt)} ${clock(created.startAt)}–${clock(created.endAt)}${created.userName ? ` · ${created.userName}` : ''}`} /> : null}
    {demo ? <StatusPill tone="warning" label="DEMO" /> : null}
    {!listCap.ok ? <CapNotice cap={listCap} title="Lịch đặt toàn hệ thống chưa khả dụng" /> : <>
      <View style={{ gap: spacing.md }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <Chip label="Mọi phòng" selected={roomFilter === 'all'} onPress={() => setRoomFilter('all')} />
          {rooms.map(room => <Chip key={room.id} label={room.name} selected={roomFilter === room.id} onPress={() => setRoomFilter(room.id)} />)}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>{STATUS.map(([key, label]) => <Chip key={key} label={label} selected={status === key} onPress={() => setStatus(key)} />)}</View>
        <TextField label="Lọc theo ngày (YYYY-MM-DD)" icon="calendar" value={date} onChangeText={setDate} placeholder="2026-12-01" autoCapitalize="none" autoCorrect={false}
          error={date && !dateOk ? 'Nhập đúng dạng YYYY-MM-DD để lọc.' : undefined} />
      </View>
      <ResourceState resource={resource} empty={shown.length === 0} onRetry={resource.reload} emptyIcon="calendar" emptyMessage={bookings.length ? 'Không có lịch khớp bộ lọc.' : 'Chưa có lịch đặt nào.'}>
        <View style={{ gap: spacing.md }}>
          {shown.map(item => <Card key={item.id} variant="flat" padding={spacing.lg} style={{ gap: spacing.sm }}>
            <View style={[s.between, { alignItems: 'flex-start' }]}><AppText variant="bodyStrong" numberOfLines={2} style={{ flex: 1 }}>{item.title || 'Cuộc họp'}</AppText><StatusPill {...bookingStatus(item.status)} /></View>
            <View style={[s.row, { gap: spacing.xs + 2 }]}><Icon name="map-pin" size={14} color={colors.muted} /><AppText variant="small" color={colors.textSecondary} numberOfLines={1} style={{ flex: 1 }}>{item.roomName || item.roomId}</AppText></View>
            <View style={[s.row, { gap: spacing.xs + 2 }]}><Icon name="clock" size={14} color={colors.muted} /><AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>{dayLabel(item.startAt)} · {clock(item.startAt)}–{clock(item.endAt)}</AppText></View>
            <View style={[s.row, { gap: spacing.xs + 2 }]}><Icon name="user" size={14} color={colors.muted} /><AppText variant="small" color={colors.textSecondary} numberOfLines={1} style={{ flex: 1 }}>{item.userName || (item.userId ? `Người dùng ${item.userId}` : 'Chưa có thông tin người đặt')}</AppText></View>
            {item.status === 'confirmed' ? <View style={[s.row, { gap: spacing.sm }]}>
              <Button title="Sửa giờ" icon="edit-2" variant="outline" size="sm" disabled={!updateCap.ok} onPress={() => setForm({ id: item.id, title: item.title, values: { date: dateKey(item.startAt), startTime: clock(item.startAt), endTime: clock(item.endAt) }, errors: {} })} accessibilityLabel={`Sửa giờ ${item.title || item.id}`} />
              <Button title="Hủy lịch" icon="x-circle" variant="danger" size="sm" disabled={!cancelCap.ok} onPress={() => setConfirm(item)} accessibilityLabel={`Hủy lịch ${item.title || item.id}`} />
            </View> : null}
          </Card>)}
        </View>
      </ResourceState>
    </>}
    {[['Thêm lịch', createCap], ['Hủy lịch', cancelCap], ['Sửa lịch', updateCap]].filter(([, cap]) => !cap.ok).map(([name, cap]) => <CapNotice key={name} cap={cap} title={`${name} chưa khả dụng`} />)}

    <FormSheet visible={!!form} title={form?.mode === 'create' ? 'Thêm lịch đặt phòng' : 'Sửa giờ lịch đặt'} subtitle={form?.mode === 'create' ? 'Đặt hộ cho một tài khoản đang hoạt động.' : form?.title} busy={action.busy} onClose={closeForm}
      footer={<><Button title="Hủy bỏ" variant="outline" disabled={action.busy} onPress={closeForm} style={{ flex: 1 }} /><Button title={form?.mode === 'create' ? 'Tạo lịch' : 'Lưu thay đổi'} loading={action.busy} onPress={submitForm} style={{ flex: 1 }} /></>}>
      {form?.mode === 'create' ? <>
        <View style={{ gap: spacing.sm }}>
          <AppText variant="label">Phòng</AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>{rooms.map(room => <Chip key={room.id} label={`${room.name} · ${room.capacity} chỗ`} selected={form.values.roomId === room.id} onPress={() => set('roomId', room.id)} />)}</View>
          {fieldError('roomId') ? <AppText variant="caption" color={colors.danger}>{fieldError('roomId')}</AppText> : null}
        </View>
        <View style={{ gap: spacing.sm }}>
          <AppText variant="label">Người đặt</AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>{users.filter(user => !user.locked).map(user => <Chip key={user.id} label={user.fullName} selected={form.values.userId === user.id} onPress={() => set('userId', user.id)} />)}</View>
          {fieldError('userId') ? <AppText variant="caption" color={colors.danger}>{fieldError('userId')}</AppText> : null}
        </View>
        <TextField label="Tên cuộc họp" value={form.values.title} onChangeText={value => set('title', value)} error={fieldError('title')} maxLength={120} />
        <TextField label="Ngày (YYYY-MM-DD)" value={form.values.date} onChangeText={value => set('date', value)} error={fieldError('date')} autoCapitalize="none" />
        <TextField label="Giờ bắt đầu (HH:mm)" value={form.values.startTime} onChangeText={value => set('startTime', value)} error={fieldError('startTime')} autoCapitalize="none" placeholder="09:00" />
        <TextField label="Giờ kết thúc (HH:mm)" value={form.values.endTime} onChangeText={value => set('endTime', value)} error={fieldError('endTime')} autoCapitalize="none" placeholder="10:00" />
        <TextField label="Số người tham gia" value={form.values.attendeeCount} onChangeText={value => set('attendeeCount', value)} error={fieldError('attendeeCount')} keyboardType="number-pad" />
        {action.error && !Object.values(form.errors || {}).some(Boolean) ? <InlineAlert tone="danger" title="Không tạo được lịch" message={action.error} /> : null}
      </> : null}
      {form && form.mode !== 'create' ? <>
        <TextField label="Ngày (YYYY-MM-DD)" value={form.values.date} onChangeText={value => set('date', value)} error={fieldError('date')} autoCapitalize="none" />
        <TextField label="Giờ bắt đầu (HH:mm)" value={form.values.startTime} onChangeText={value => set('startTime', value)} error={fieldError('startTime')} autoCapitalize="none" />
        <TextField label="Giờ kết thúc (HH:mm)" value={form.values.endTime} onChangeText={value => set('endTime', value)} error={fieldError('endTime')} autoCapitalize="none" />
        {action.error ? <InlineAlert tone="danger" title="Không lưu được" message={action.error} /> : null}
      </> : null}
    </FormSheet>
    <ConfirmDialog visible={!!confirm} busy={action.busy} error={action.error} danger title="Hủy lịch đặt?" confirmLabel="Hủy lịch" onConfirm={runCancel} onCancel={() => { setConfirm(null); action.reset(); }}
      message={confirm ? `${confirm.title || 'Cuộc họp'} · ${confirm.roomName || confirm.roomId} · ${dayLabel(confirm.startAt)} ${clock(confirm.startAt)}. Người đặt sẽ mất lịch này.` : ''} />
  </Page>;
}
