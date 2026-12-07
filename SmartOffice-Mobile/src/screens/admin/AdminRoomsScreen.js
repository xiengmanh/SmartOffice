import React, { useState } from 'react';
import { View } from 'react-native';
import { Page, ScreenHeader, TextField, Chip, Card, AppText, Button, InlineAlert, ResourceState, IconButton, StatusPill, Icon, Divider, roomStatus } from '../../components/UI';
import { FormSheet, ConfirmDialog, CapNotice, useAdminAction } from '../../components/AdminUI';
import { colors, spacing, styles as s } from '../../theme';
import { useServices } from '../../services/ServicesProvider';
import { useResource } from '../../hooks/useResource';
import { validateRoom } from '../../admin/validation';
import { deviceViewLabel } from './labels';

const FILTERS = [['all', 'Tất cả'], ['available', 'Đang trống'], ['busy', 'Đang dùng']];
const STATUS_OPTIONS = [['available', 'Đang trống'], ['busy', 'Đang dùng']];
const EMPTY = { name: '', capacity: '8', status: 'available' };

export default function AdminRoomsScreen() {
  const services = useServices();
  const admin = services.admin;
  const demo = services.config.mode === 'demo';
  const listCap = admin.can('rooms', 'list');
  const deviceCap = admin.can('devices', 'list');
  const resource = useResource(async () => ({ rooms: listCap.ok ? await admin.rooms.list() : [], devices: deviceCap.ok ? await admin.devices.list().catch(() => []) : [] }));
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const action = useAdminAction();
  const rooms = resource.data?.rooms || [];
  const devicesOf = room => (resource.data?.devices || []).filter(device => device.roomId === room.id);
  const matched = rooms.filter(room => room.name.toLowerCase().includes(search.trim().toLowerCase()));
  const shown = matched.filter(room => filter === 'all' || room.status === filter);
  const count = key => key === 'all' ? matched.length : matched.filter(room => room.status === key).length;

  const createCap = admin.can('rooms', 'create'); const updateCap = admin.can('rooms', 'update'); const removeCap = admin.can('rooms', 'remove');
  const closeForm = () => { setForm(null); action.reset(); };
  const set = (key, value) => setForm(previous => ({ ...previous, values: { ...previous.values, [key]: value }, errors: { ...previous.errors, [key]: undefined } }));
  const fieldError = key => form?.errors?.[key] || action.fields?.[key];
  const submitForm = async () => {
    const check = validateRoom(form.values);
    if (Object.keys(check.errors).length) { setForm({ ...form, errors: check.errors }); return; }
    const outcome = await action.run(() => (form.mode === 'create' ? admin.rooms.create(form.values) : admin.rooms.update(form.id, form.values)));
    if (outcome.ok) { setForm(null); setSelected(null); await resource.refresh(); }
    else if (outcome.error?.fields) setForm({ ...form, errors: outcome.error.fields });
  };
  const runDelete = async () => {
    const outcome = await action.run(() => admin.rooms.remove(confirm.id));
    if (outcome.ok) { setConfirm(null); setSelected(null); await resource.refresh(); }
  };

  return <Page>
    <ScreenHeader overline="Quản trị" title="Phòng" subtitle={resource.data && listCap.ok ? `${rooms.length} phòng` : undefined}
      right={createCap.ok && resource.data ? <Button title="Thêm" icon="plus" size="sm" onPress={() => setForm({ mode: 'create', values: EMPTY, errors: {} })} accessibilityLabel="Thêm phòng" /> : null} />
    {demo ? <StatusPill tone="warning" label="DEMO" /> : null}
    {!listCap.ok ? <CapNotice cap={listCap} title="Danh sách phòng chưa khả dụng" /> : <>
      <View style={{ gap: spacing.md }}>
        <TextField hideLabel label="Tìm phòng" icon="search" value={search} onChangeText={setSearch} placeholder="Tìm theo tên phòng..." autoCorrect={false}
          right={search ? <IconButton icon="x" label="Xóa từ khóa" onPress={() => setSearch('')} size={36} /> : null} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {FILTERS.map(([key, label]) => <Chip key={key} label={label} selected={filter === key} onPress={() => setFilter(key)} count={resource.data ? count(key) : undefined} />)}
        </View>
      </View>
      <ResourceState resource={resource} empty={shown.length === 0} onRetry={resource.reload} emptyIcon="layout" emptyMessage={search || filter !== 'all' ? 'Không có phòng khớp từ khóa hoặc bộ lọc.' : 'Chưa có phòng nào.'}>
        <View style={{ gap: spacing.md }}>
          {shown.map(room => <Card key={room.id} onPress={() => { action.reset(); setSelected(room); }} accessibilityLabel={`Quản lý phòng ${room.name}`} padding={spacing.lg} style={{ gap: spacing.sm }}>
            <View style={[s.between, { alignItems: 'flex-start' }]}><AppText variant="h3" numberOfLines={1} style={{ flex: 1 }}>{room.name}</AppText><StatusPill {...roomStatus(room.status)} /></View>
            <View style={[s.row, { gap: spacing.lg, flexWrap: 'wrap' }]}>
              <View style={[s.row, { gap: spacing.xs + 2 }]}><Icon name="users" size={15} color={colors.textSecondary} /><AppText variant="label" color={colors.textSecondary}>{room.capacity} người</AppText></View>
              {deviceCap.ok ? <View style={[s.row, { gap: spacing.xs + 2 }]}><Icon name="sun" size={15} color={colors.textSecondary} /><AppText variant="label" color={colors.textSecondary}>{devicesOf(room).length} đèn</AppText></View> : null}
            </View>
          </Card>)}
        </View>
      </ResourceState>
    </>}
    {!createCap.ok ? <CapNotice cap={createCap} title="Thêm phòng chưa khả dụng" /> : null}
    {!updateCap.ok && listCap.ok ? <CapNotice cap={updateCap} title="Sửa và xóa phòng chưa khả dụng" /> : null}

    <FormSheet visible={!!selected && !form && !confirm} title={selected?.name || ''} subtitle="Thông tin phòng" onClose={() => setSelected(null)}>
      {selected ? <>
        <StatusPill {...roomStatus(selected.status)} />
        <View style={[s.row, { gap: spacing.xl }]}><View><AppText variant="caption" color={colors.muted}>Sức chứa</AppText><AppText variant="bodyStrong">{selected.capacity} người</AppText></View><View><AppText variant="caption" color={colors.muted}>Mã phòng</AppText><AppText variant="bodyStrong">{String(selected.id)}</AppText></View></View>
        <Divider />
        <View style={{ gap: spacing.sm }}>
          <AppText variant="label">Thiết bị thuộc phòng</AppText>
          {!deviceCap.ok ? <AppText variant="caption" color={colors.muted}>Chưa khả dụng. {deviceCap.reason}</AppText>
            : devicesOf(selected).length ? devicesOf(selected).map(device => <View key={device.id} style={[s.between, { minHeight: 36 }]}><AppText variant="small" numberOfLines={1} style={{ flex: 1 }}>{device.name}</AppText><AppText variant="caption" color={colors.muted}>{deviceViewLabel(device)}</AppText></View>)
              : <AppText variant="caption" color={colors.muted}>Phòng chưa có đèn nào.</AppText>}
        </View>
        <Divider />
        <View style={{ gap: spacing.sm }}>
          <Button title="Chỉnh sửa phòng" icon="edit-2" variant="outline" disabled={!updateCap.ok} onPress={() => setForm({ mode: 'edit', id: selected.id, values: { name: selected.name, capacity: String(selected.capacity), status: selected.status === 'busy' ? 'busy' : 'available' }, errors: {} })} accessibilityLabel={`Chỉnh sửa phòng ${selected.name}`} />
          <Button title="Xóa phòng" icon="trash-2" variant="danger" disabled={!removeCap.ok} onPress={() => setConfirm(selected)} accessibilityLabel={`Xóa phòng ${selected.name}`} />
          {[['Chỉnh sửa', updateCap], ['Xóa', removeCap]].filter(([, cap]) => !cap.ok).map(([name, cap]) => <AppText key={name} variant="caption" color={colors.muted}>{name}: chưa khả dụng. {cap.reason}</AppText>)}
        </View>
      </> : null}
    </FormSheet>

    <FormSheet visible={!!form} title={form?.mode === 'create' ? 'Thêm phòng' : 'Chỉnh sửa phòng'} busy={action.busy} onClose={closeForm}
      footer={<><Button title="Hủy bỏ" variant="outline" disabled={action.busy} onPress={closeForm} style={{ flex: 1 }} /><Button title={form?.mode === 'create' ? 'Tạo phòng' : 'Lưu thay đổi'} loading={action.busy} onPress={submitForm} style={{ flex: 1 }} /></>}>
      {form ? <>
        <TextField label="Tên phòng" value={form.values.name} onChangeText={value => set('name', value)} error={fieldError('name')} />
        <TextField label="Sức chứa (người)" value={form.values.capacity} onChangeText={value => set('capacity', value)} error={fieldError('capacity')} keyboardType="number-pad" />
        <View style={{ gap: spacing.xs + 2 }}>
          <AppText variant="label">Trạng thái</AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>{STATUS_OPTIONS.map(([key, label]) => <Chip key={key} label={label} selected={form.values.status === key} onPress={() => set('status', key)} />)}</View>
        </View>
        {action.error ? <InlineAlert tone="danger" title="Không lưu được" message={action.error} /> : null}
      </> : null}
    </FormSheet>

    <ConfirmDialog visible={!!confirm} busy={action.busy} error={action.error} danger title="Xóa phòng?" confirmLabel="Xóa" onConfirm={runDelete} onCancel={() => { setConfirm(null); action.reset(); }}
      message={confirm ? `"${confirm.name}" sẽ bị xóa. Thao tác này không thể hoàn tác.` : ''} />
  </Page>;
}
