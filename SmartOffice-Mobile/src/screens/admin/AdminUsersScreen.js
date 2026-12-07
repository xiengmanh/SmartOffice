import React, { useState } from 'react';
import { View } from 'react-native';
import { Page, ScreenHeader, TextField, Chip, Card, AppText, Avatar, Button, InlineAlert, ResourceState, IconButton, StatusPill, Icon, Divider } from '../../components/UI';
import { FormSheet, ConfirmDialog, CapNotice, RoleBadge, useAdminAction } from '../../components/AdminUI';
import { colors, spacing, styles as s } from '../../theme';
import { useServices } from '../../services/ServicesProvider';
import { useResource } from '../../hooks/useResource';
import { validateUser } from '../../admin/validation';

const FILTERS = [['all', 'Tất cả'], ['admin', 'Quản trị viên'], ['employee', 'Nhân viên']];
const EMPTY = { fullName: '', email: '', role: 'employee', password: '' };
const created = value => (value ? new Date(value).toLocaleDateString('vi-VN') : '—');

function Row({ icon, label, value }) {
  return <View style={[s.row, { minHeight: 40 }]}><Icon name={icon} size={16} color={colors.muted} /><View style={{ flex: 1 }}><AppText variant="caption" color={colors.muted}>{label}</AppText><AppText variant="bodyStrong" numberOfLines={2}>{value}</AppText></View></View>;
}

export default function AdminUsersScreen() {
  const services = useServices();
  const admin = services.admin;
  const demo = services.config.mode === 'demo';
  const listCap = admin.can('users', 'list');
  const resource = useResource(() => (listCap.ok ? admin.users.list() : Promise.resolve([])));
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const [selected, setSelected] = useState(null);
  const [form, setForm] = useState(null); // { mode:'create'|'edit', id, values, errors }
  const [confirm, setConfirm] = useState(null); // { kind:'lock'|'unlock'|'delete', user }
  const action = useAdminAction();
  const users = resource.data || [];
  const matched = users.filter(user => `${user.fullName} ${user.email}`.toLowerCase().includes(search.trim().toLowerCase()));
  const shown = matched.filter(user => filter === 'all' || user.role === filter);
  const count = key => key === 'all' ? matched.length : matched.filter(user => user.role === key).length;

  const closeForm = () => { setForm(null); action.reset(); };
  const submitForm = async () => {
    const takenEmails = users.filter(user => user.id !== form.id).map(user => user.email);
    const check = validateUser(form.values, { takenEmails, requirePassword: form.mode === 'create' && admin.needsPassword });
    if (check.errors && Object.keys(check.errors).length) { setForm({ ...form, errors: check.errors }); return; }
    const outcome = await action.run(() => (form.mode === 'create' ? admin.users.create(form.values) : admin.users.update(form.id, { ...form.values, currentRole: form.currentRole })));
    if (outcome.ok) { setForm(null); setSelected(null); await resource.refresh(); }
    else if (outcome.error?.fields) setForm({ ...form, errors: outcome.error.fields });
  };
  const runConfirm = async () => {
    const { kind, user } = confirm;
    const outcome = await action.run(() => (kind === 'delete' ? admin.users.remove(user.id) : admin.users.setLocked(user.id, kind === 'lock')));
    if (outcome.ok) { setConfirm(null); setSelected(null); await resource.refresh(); }
  };
  const set = (key, value) => setForm(previous => ({ ...previous, values: { ...previous.values, [key]: value }, errors: { ...previous.errors, [key]: undefined } }));
  const fieldError = key => form?.errors?.[key] || action.fields?.[key];

  const createCap = admin.can('users', 'create'); const updateCap = admin.can('users', 'update');
  const lockCap = admin.can('users', 'lock'); const removeCap = admin.can('users', 'remove');

  return <Page>
    <ScreenHeader overline="Quản trị" title="Tài khoản" subtitle={resource.data && listCap.ok ? `${users.length} tài khoản` : undefined}
      right={createCap.ok && resource.data ? <Button title="Thêm" icon="plus" size="sm" onPress={() => setForm({ mode: 'create', values: EMPTY, errors: {} })} accessibilityLabel="Thêm người dùng" /> : null} />
    {demo ? <StatusPill tone="warning" label="DEMO" /> : null}
    {!listCap.ok ? <CapNotice cap={listCap} title="Danh sách người dùng chưa khả dụng" /> : <>
      <View style={{ gap: spacing.md }}>
        <TextField hideLabel label="Tìm người dùng" icon="search" value={search} onChangeText={setSearch} placeholder="Tìm theo tên hoặc email..." autoCorrect={false} autoCapitalize="none"
          right={search ? <IconButton icon="x" label="Xóa từ khóa" onPress={() => setSearch('')} size={36} /> : null} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
          {FILTERS.map(([key, label]) => <Chip key={key} label={label} selected={filter === key} onPress={() => setFilter(key)} count={resource.data ? count(key) : undefined} />)}
        </View>
      </View>
      <ResourceState resource={resource} empty={shown.length === 0} onRetry={resource.reload} emptyIcon="users" emptyMessage={search || filter !== 'all' ? 'Không có người dùng khớp từ khóa hoặc bộ lọc.' : 'Chưa có người dùng nào.'}>
        <View style={{ gap: spacing.md }}>
          {shown.map(user => <Card key={user.id} onPress={() => { action.reset(); setSelected(user); }} accessibilityLabel={`Xem người dùng ${user.fullName}`} padding={spacing.lg} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
            <Avatar name={user.fullName} size={44} />
            <View style={{ flex: 1, minWidth: 0, gap: spacing.xs }}>
              <AppText variant="bodyStrong" numberOfLines={1}>{user.fullName}</AppText>
              <AppText variant="small" color={colors.textSecondary} numberOfLines={1}>{user.email}</AppText>
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs }}><RoleBadge role={user.role} />{user.locked ? <StatusPill tone="danger" icon="lock" label="Đã khóa" /> : null}</View>
            </View>
            <Icon name="chevron-right" size={18} color={colors.muted} />
          </Card>)}
        </View>
      </ResourceState>
    </>}
    {!createCap.ok ? <CapNotice cap={createCap} title="Thêm người dùng chưa khả dụng" /> : null}

    <FormSheet visible={!!selected && !form && !confirm} title={selected?.fullName || ''} subtitle="Thông tin tài khoản" onClose={() => setSelected(null)}>
      {selected ? <>
        <View style={s.row}><Avatar name={selected.fullName} size={56} tone="inverse" /><View style={{ flex: 1, gap: spacing.xs }}><RoleBadge role={selected.role} />{selected.locked ? <StatusPill tone="danger" icon="lock" label="Đã khóa" /> : <StatusPill tone="success" icon="check-circle" label="Đang hoạt động" />}</View></View>
        <Divider />
        <Row icon="mail" label="Email" value={selected.email} />
        <Row icon="calendar" label="Ngày tạo" value={created(selected.createdAt)} />
        <Row icon="hash" label="Mã người dùng" value={String(selected.id)} />
        <Divider />
        <View style={{ gap: spacing.sm }}>
          <Button title="Chỉnh sửa" icon="edit-2" variant="outline" disabled={!updateCap.ok} onPress={() => setForm({ mode: 'edit', id: selected.id, currentRole: selected.role, values: { fullName: selected.fullName, email: selected.email, role: selected.role }, errors: {} })} accessibilityLabel={`Chỉnh sửa ${selected.fullName}`} />
          <Button title={selected.locked ? 'Mở khóa' : 'Khóa tài khoản'} icon={selected.locked ? 'unlock' : 'lock'} variant="outline" disabled={!lockCap.ok} onPress={() => setConfirm({ kind: selected.locked ? 'unlock' : 'lock', user: selected })} accessibilityLabel={`${selected.locked ? 'Mở khóa' : 'Khóa'} ${selected.fullName}`} />
          <Button title="Xóa tài khoản" icon="trash-2" variant="danger" disabled={!removeCap.ok} onPress={() => setConfirm({ kind: 'delete', user: selected })} accessibilityLabel={`Xóa ${selected.fullName}`} />
          {[['Chỉnh sửa', updateCap], ['Khóa/mở khóa', lockCap], ['Xóa', removeCap]].filter(([, cap]) => !cap.ok).map(([name, cap]) => <AppText key={name} variant="caption" color={colors.muted}>{name}: chưa khả dụng. {cap.reason}</AppText>)}
        </View>
        {demo ? <AppText variant="caption" color={colors.warning}>DEMO: dữ liệu minh họa, không tạo hay thay đổi thông tin đăng nhập thật. Không có mật khẩu nào được hiển thị hoặc lưu.</AppText> : null}
      </> : null}
    </FormSheet>

    <FormSheet visible={!!form} title={form?.mode === 'create' ? 'Thêm người dùng' : 'Chỉnh sửa người dùng'} busy={action.busy} onClose={closeForm}
      footer={<><Button title="Hủy bỏ" variant="outline" disabled={action.busy} onPress={closeForm} style={{ flex: 1 }} /><Button title={form?.mode === 'create' ? 'Tạo người dùng' : 'Lưu thay đổi'} loading={action.busy} onPress={submitForm} style={{ flex: 1 }} /></>}>
      {form ? <>
        <TextField label="Họ và tên" value={form.values.fullName} onChangeText={value => set('fullName', value)} error={fieldError('fullName')} />
        <TextField label="Email" value={form.values.email} onChangeText={value => set('email', value)} error={fieldError('email')} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" />
        <View style={{ gap: spacing.xs + 2 }}>
          <AppText variant="label">Vai trò</AppText>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm }}>
            {FILTERS.slice(1).map(([key, label]) => <Chip key={key} label={label} selected={form.values.role === key} onPress={() => set('role', key)} />)}
          </View>
          {fieldError('role') ? <AppText variant="caption" color={colors.danger}>{fieldError('role')}</AppText> : null}
        </View>
        {form.mode === 'create' && admin.needsPassword ? <TextField label="Mật khẩu ban đầu" value={form.values.password} onChangeText={value => set('password', value)} error={fieldError('password')} secureTextEntry autoCapitalize="none" autoCorrect={false} hint="Ít nhất 8 ký tự. Người dùng nên đổi mật khẩu sau lần đăng nhập đầu." /> : null}
        {form.mode === 'create' && !admin.needsPassword ? <AppText variant="caption" color={colors.muted}>Mật khẩu không được nhập hay hiển thị trong ứng dụng.</AppText> : null}
        {action.error ? <InlineAlert tone="danger" title="Không lưu được" message={action.error} /> : null}
      </> : null}
    </FormSheet>

    <ConfirmDialog visible={!!confirm} busy={action.busy} error={action.error} danger={confirm?.kind !== 'unlock'}
      title={confirm?.kind === 'delete' ? 'Xóa tài khoản?' : confirm?.kind === 'lock' ? 'Khóa tài khoản?' : 'Mở khóa tài khoản?'}
      message={confirm ? `${confirm.user.fullName} (${confirm.user.email}). ${confirm.kind === 'delete' ? 'Thao tác này không thể hoàn tác.' : confirm.kind === 'lock' ? 'Người dùng sẽ không đăng nhập được.' : 'Người dùng có thể đăng nhập lại.'}` : ''}
      confirmLabel={confirm?.kind === 'delete' ? 'Xóa' : confirm?.kind === 'lock' ? 'Khóa' : 'Mở khóa'} onConfirm={runConfirm} onCancel={() => { setConfirm(null); action.reset(); }} />
  </Page>;
}
