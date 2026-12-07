import React, { useState } from 'react';
import { View } from 'react-native';
import { Page, ScreenHeader, TextField, Chip, AppText, Button, InlineAlert, ResourceState, IconButton, StatusPill } from '../../components/UI';
import { FormSheet, ConfirmDialog, CapNotice, useAdminAction } from '../../components/AdminUI';
import DeviceCard from '../../components/DeviceCard';
import { colors, spacing } from '../../theme';
import { useServices } from '../../services/ServicesProvider';
import { useAutoRefresh, useResource } from '../../hooks/useResource';
import { useDeviceControl } from '../../hooks/useDeviceControl';
import { validateDevice } from '../../admin/validation';
import { groupByRoom, DEVICE_TYPES } from '../../devices/deviceModel';

const EMPTY = { code: '', name: '', roomId: '', type: 'light' };

export default function AdminDevicesScreen() {
  const services = useServices();
  const admin = services.admin;
  const demo = services.config.mode === 'demo';
  const listCap = admin.can('devices', 'list');
  const controlCap = admin.can('devices', 'control');
  const resource = useResource(async () => {
    if (!listCap.ok) return { devices: [], rooms: [] };
    const [devices, rooms] = await Promise.all([admin.devices.list(), admin.can('rooms', 'list').ok ? admin.rooms.list().catch(() => []) : []]);
    return { devices, rooms };
  });
  useAutoRefresh(resource.refresh);
  const control = useDeviceControl(resource.refresh);
  const [search, setSearch] = useState('');
  const [roomFilter, setRoomFilter] = useState('all');
  const [form, setForm] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const action = useAdminAction();
  const devices = resource.data?.devices || []; const rooms = resource.data?.rooms || [];
  const names = Object.fromEntries(rooms.map(room => [room.id, room.name]));
  const matched = devices.filter(device => `${device.name} ${device.code}`.toLowerCase().includes(search.trim().toLowerCase()));
  const shown = matched.filter(device => roomFilter === 'all' || (roomFilter === 'none' ? !device.roomId : device.roomId === roomFilter));
  const groups = [...groupByRoom(shown).entries()];

  const createCap = admin.can('devices', 'create'); const updateCap = admin.can('devices', 'update'); const assignCap = admin.can('devices', 'assign'); const removeCap = admin.can('devices', 'remove');
  const closeForm = () => { setForm(null); action.reset(); };
  const set = (key, value) => setForm(previous => ({ ...previous, values: { ...previous.values, [key]: value }, errors: { ...previous.errors, [key]: undefined } }));
  const fieldError = key => form?.errors?.[key] || action.fields?.[key];
  const submitForm = async () => {
    const takenCodes = devices.filter(device => device.id !== form.id).map(device => device.code);
    const check = validateDevice(form.values, { takenCodes });
    if (Object.keys(check.errors).length) { setForm({ ...form, errors: check.errors }); return; }
    const outcome = await action.run(() => (form.mode === 'create' ? admin.devices.create(form.values) : admin.devices.update(form.id, form.values)));
    if (outcome.ok) { setForm(null); await resource.refresh(); } else if (outcome.error?.fields) setForm({ ...form, errors: outcome.error.fields });
  };
  const runDelete = async () => { const outcome = await action.run(() => admin.devices.remove(confirm.id)); if (outcome.ok) { setConfirm(null); await resource.refresh(); } };
  const roomChips = (value, onPick, allowNone = true) => <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
    {allowNone ? <Chip label="Chưa gán" selected={!value} onPress={() => onPick('')} /> : null}
    {rooms.map(room => <Chip key={room.id} label={room.name} selected={value === room.id} onPress={() => onPick(room.id)} />)}
  </View>;

  return <Page>
    <ScreenHeader overline="Quản trị" title="Thiết bị" subtitle={resource.data && listCap.ok ? `${devices.length} thiết bị điều khiển` : undefined}
      right={createCap.ok && resource.data ? <Button title="Thêm" icon="plus" size="sm" onPress={() => setForm({ mode: 'create', values: EMPTY, errors: {} })} accessibilityLabel="Thêm thiết bị" /> : null} />
    {demo ? <StatusPill tone="warning" label="DEMO" /> : null}
    {!listCap.ok ? <CapNotice cap={listCap} title="Danh sách thiết bị chưa khả dụng" /> : <>
      {!demo ? <InlineAlert tone="info" icon="server" title="Trạng thái thiết bị" message={services.devices.support.ack ? "Trạng thái \"đang bật/tắt\" chỉ hiển thị khi chính thiết bị đã báo lại. Nếu thiết bị chưa phản hồi, ứng dụng chỉ cho biết lệnh gần nhất đã gửi." : "Trạng thái hiển thị là lệnh gần nhất đã gửi; chưa có xác nhận từ thiết bị."} /> : null}
      <View style={{ gap: spacing.md }}>
        <TextField hideLabel label="Tìm thiết bị" icon="search" value={search} onChangeText={setSearch} placeholder="Tìm theo tên hoặc mã..." autoCorrect={false} autoCapitalize="none"
          right={search ? <IconButton icon="x" label="Xóa từ khóa" onPress={() => setSearch('')} size={36} /> : null} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          <Chip label="Tất cả phòng" selected={roomFilter === 'all'} onPress={() => setRoomFilter('all')} />
          {rooms.map(room => <Chip key={room.id} label={room.name} selected={roomFilter === room.id} onPress={() => setRoomFilter(room.id)} />)}
          <Chip label="Chưa gán" selected={roomFilter === 'none'} onPress={() => setRoomFilter('none')} />
        </View>
      </View>
      <ResourceState resource={resource} empty={shown.length === 0} onRetry={resource.reload} emptyIcon="sun" emptyMessage={search || roomFilter !== 'all' ? 'Không có thiết bị khớp bộ lọc.' : 'Chưa có đèn nào trong hệ thống.'}>
        <View style={{ gap: spacing.xxl }}>
          {groups.map(([roomId, list]) => <View key={roomId || 'none'} style={{ gap: spacing.md }}>
            <AppText variant="h3">{roomId ? names[roomId] || `Phòng ${roomId}` : 'Chưa gán phòng'}</AppText>
            {list.map(device => <View key={device.id} style={{ gap: spacing.sm }}>
              <DeviceCard device={device} command={control.commands[device.id]} demo={demo} controlAvailable={controlCap.ok} onSend={control.send} onRecheck={control.recheck} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
                <Button title="Sửa" icon="edit-2" variant="outline" size="sm" disabled={!updateCap.ok} onPress={() => setForm({ mode: 'edit', id: device.id, values: { code: device.code, name: device.name, roomId: device.roomId || '', type: device.type || 'light' }, errors: {} })} accessibilityLabel={`Sửa thiết bị ${device.name}`} />
                <Button title="Gán phòng" icon="map-pin" variant="outline" size="sm" disabled={!assignCap.ok} onPress={() => setForm({ mode: 'assign', id: device.id, values: { code: device.code, name: device.name, roomId: device.roomId || '' }, errors: {} })} accessibilityLabel={`Gán phòng cho ${device.name}`} />
                <Button title="Xóa" icon="trash-2" variant="danger" size="sm" disabled={!removeCap.ok} onPress={() => setConfirm(device)} accessibilityLabel={`Xóa thiết bị ${device.name}`} />
              </View>
            </View>)}
          </View>)}
        </View>
      </ResourceState>
      {resource.refreshError ? <InlineAlert tone="warning" icon="alert-triangle" title="Chưa làm mới được trạng thái" message="Trạng thái đang hiển thị có thể đã cũ." /> : null}
      {[['Thêm thiết bị', createCap], ['Sửa thiết bị', updateCap], ['Gán phòng', assignCap], ['Xóa thiết bị', removeCap]].filter(([, cap]) => !cap.ok).map(([name, cap]) => <CapNotice key={name} cap={cap} title={`${name} chưa khả dụng`} />)}
      {controlCap.ok && controlCap.note ? <AppText variant="caption" color={colors.muted}>{controlCap.note}</AppText> : null}
    </>}

    <FormSheet visible={!!form} title={form?.mode === 'create' ? 'Thêm thiết bị' : form?.mode === 'assign' ? 'Gán phòng' : 'Sửa thiết bị'} subtitle="Đèn, điều hòa, quạt hoặc máy chiếu" busy={action.busy} onClose={closeForm}
      footer={<><Button title="Hủy bỏ" variant="outline" disabled={action.busy} onPress={closeForm} style={{ flex: 1 }} /><Button title={form?.mode === 'create' ? 'Tạo thiết bị' : 'Lưu thay đổi'} loading={action.busy} onPress={() => (form.mode === 'assign' ? action.run(() => admin.devices.assign(form.id, form.values.roomId)).then(outcome => { if (outcome.ok) { setForm(null); resource.refresh(); } }) : submitForm())} style={{ flex: 1 }} /></>}>
      {form ? <>
        {form.mode !== 'assign' ? <>
          <TextField label="Mã thiết bị" value={form.values.code} onChangeText={value => set('code', value)} error={fieldError('code')} editable={form.mode === 'create'} autoCapitalize="characters" autoCorrect={false} />
          <TextField label="Tên thiết bị" value={form.values.name} onChangeText={value => set('name', value)} error={fieldError('name')} />
          <View style={{ gap: spacing.xs + 2 }}>
            <AppText variant="label">Loại thiết bị</AppText>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
              {Object.entries(DEVICE_TYPES).map(([key, meta]) => <Chip key={key} label={meta.label} icon={meta.icon} selected={(form.values.type || 'light') === key} onPress={() => set('type', key)} />)}
            </View>
            {fieldError('type') ? <AppText variant="caption" color={colors.danger}>{fieldError('type')}</AppText> : null}
          </View>
        </> : <AppText variant="bodyStrong">{form.values.name}</AppText>}
        {form.mode !== 'edit' ? <View style={{ gap: spacing.xs + 2 }}><AppText variant="label">Phòng</AppText>{roomChips(form.values.roomId, value => set('roomId', value))}</View> : null}
        {action.error ? <InlineAlert tone="danger" title="Không lưu được" message={action.error} /> : null}
      </> : null}
    </FormSheet>

    <ConfirmDialog visible={!!confirm} busy={action.busy} error={action.error} danger title="Xóa thiết bị?" confirmLabel="Xóa" onConfirm={runDelete} onCancel={() => { setConfirm(null); action.reset(); }}
      message={confirm ? `${confirm.name} (${confirm.code}) sẽ bị xóa khỏi hệ thống. Thao tác này không thể hoàn tác.` : ''} />
  </Page>;
}
