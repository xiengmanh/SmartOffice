import React, { useEffect, useRef, useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { useDispatch, useSelector } from 'react-redux';
import { Page, TextField, Button, InlineAlert, ResourceState, Card, AppText, Chip, IconButton, StatusPill, SectionHeader, Divider, bookingStatus } from '../components/UI';
import Icon from '../components/Icon';
import { RoomNumber } from '../components/RoomCard';
import ScheduleField from '../components/ScheduleField';
import { useServices } from '../services/ServicesProvider';
import { useResource } from '../hooks/useResource';
import { validateBooking, officeDate, parseOfficeDateTime } from '../utils/validation';
import { dayLabel, clock, durationLabel, addMinutes, defaultSlot } from '../utils/format';
import { bookingCreated } from '../store';
import { colors, spacing, radius, styles as s } from '../theme';

const DURATIONS = [[30, '30 phút'], [60, '1 giờ'], [90, '1,5 giờ'], [120, '2 giờ']];

function SummaryRow({ icon, label, value, muted }) {
  return <View style={[s.row, { alignItems: 'flex-start' }]}>
    <Icon name={icon} size={16} color={colors.muted} style={{ marginTop: 3 }} />
    <AppText variant="small" color={colors.textSecondary} style={{ width: 84 }}>{label}</AppText>
    <AppText variant="bodyStrong" color={muted ? colors.muted : colors.text} style={{ flex: 1, textAlign: 'right' }}>{value}</AppText>
  </View>;
}

const GROUP_OF = { title: 'info', attendeeCount: 'info', date: 'time', startTime: 'time', endTime: 'time' };

function describeError(error) {
  if (!error) return null;
  if (error.status === 409 || error.code === 'BOOKING_CONFLICT') return { tone: 'danger', icon: 'calendar', title: 'Khung giờ đã có lịch', message: `${error.message} Hãy chọn khoảng thời gian khác.` };
  if (error.uncertain) return { tone: 'warning', icon: 'help-circle', title: 'Chưa xác định kết quả', message: error.message };
  return { tone: 'danger', title: 'Không gửi được yêu cầu', message: error.message };
}

export default function BookingScreen({ route, navigation }) {
  const services = useServices();
  const resource = useResource(() => services.rooms.detail(route.params.roomId), route.params.roomId);
  // Khung giờ gợi ý luôn nằm sau thời điểm mở form, để lần đặt mặc định không rơi vào quá khứ.
  const [form, setForm] = useState(() => ({ roomId: route.params.roomId, ...defaultSlot(), title: '', attendeeCount: '2' }));
  const [quickDates] = useState(() => ({ today: officeDate(), tomorrow: officeDate(new Date(Date.now() + 86400000)) }));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(null);
  const [fieldErrors, setFieldErrors] = useState({});
  const scrollRef = useRef(null);
  const groupY = useRef({});
  const [result, setResult] = useState(null);
  const [uncertain, setUncertain] = useState(false);
  const lock = useRef(false);
  const mounted = useRef(true);
  const dispatch = useDispatch();
  const online = useSelector(state => state.app.online);
  const scenario = useSelector(state => state.app.scenario);
  const demo = services.config.mode === 'demo';
  const storesDetails = demo || services.config.contract.capabilities.bookingDetails;
  const offline = !online || scenario === 'offline';
  const editable = !pending && !uncertain;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const update = field => value => {
    setForm(previous => ({ ...previous, [field]: value }));
    // Lỗi trùng lịch chỉ đúng với khung giờ vừa gửi: đổi ngày/giờ thì bỏ banner cũ.
    if (field === 'date' || field === 'startTime' || field === 'endTime') setError(previous => (previous && (previous.status === 409 || previous.code === 'BOOKING_CONFLICT') ? null : previous));
    // Sửa trường nào thì bỏ lỗi của trường đó; đổi ngày cũng làm lỗi "giờ bắt đầu đã qua" hết hiệu lực.
    setFieldErrors(previous => {
      if (!previous[field] && !(field === 'date' && previous.startTime)) return previous;
      const next = { ...previous }; delete next[field]; if (field === 'date') delete next.startTime; return next;
    });
  };

  async function submit() {
    if (lock.current || result || uncertain || offline) return;
    const validation = validateBooking(form, resource.data?.capacity);
    if (validation.error) {
      setFieldErrors(validation.errors); setError(null);
      const y = groupY.current[GROUP_OF[validation.field]];
      if (y !== undefined) scrollRef.current?.scrollTo({ y: Math.max(0, y - spacing.md), animated: true });
      return;
    }
    lock.current = true; setPending(true); setError(null); setFieldErrors({});
    try {
      const booking = await services.bookings.create(validation.data);
      if (!mounted.current) return;
      setResult(booking); dispatch(bookingCreated());
    } catch (err) {
      if (!mounted.current) return;
      if (err.status === 401) services.expire();
      const isUncertain = ['TIMEOUT', 'NETWORK', 'SCHEMA'].includes(err.code) || err.status >= 500;
      setError({ message: err.message, code: err.code, status: err.status, uncertain: isUncertain });
      if (isUncertain) setUncertain(true);
    } finally { lock.current = false; if (mounted.current) setPending(false); }
  }
  function viewBookings() { navigation.popToTop(); navigation.getParent()?.navigate('BookingsTab'); }

  const room = resource.data;
  const startAt = parseOfficeDateTime(form.date, form.startTime);
  const endAt = parseOfficeDateTime(form.date, form.endTime);
  const duration = startAt && endAt ? durationLabel(startAt, endAt) : null;
  const count = Number(form.attendeeCount);
  const validCount = /^\d+$/.test(form.attendeeCount) && count >= 1;
  const overCapacity = validCount && Number.isFinite(room?.capacity) && count > room.capacity;
  const setCount = next => update('attendeeCount')(String(Math.max(1, Math.min(next, room?.capacity || next))));
  const errorCount = Object.keys(fieldErrors).length;
  const alert = errorCount ? { tone: 'danger', title: 'Kiểm tra lại thông tin', message: `Có ${errorCount} mục chưa hợp lệ. Xem các ô được đánh dấu màu đỏ.` } : describeError(error);

  return <Page keyboard scrollRef={scrollRef} contentStyle={{ paddingTop: spacing.lg }}><ResourceState resource={resource} onRetry={resource.reload} skeletonRows={1}>{room && <>
    <Card variant="flat" padding={spacing.lg} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
      <RoomNumber number={room.number} size={48} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="overline" color={colors.muted}>Phòng đã chọn</AppText>
        <AppText variant="h3" numberOfLines={1}>{room.name}</AppText>
        <AppText variant="caption" color={colors.textSecondary} numberOfLines={2}>{room.location || 'Vị trí chưa có'} · Tối đa {room.capacity} người</AppText>
      </View>
    </Card>

    {result ? <Card style={{ gap: spacing.lg }}>
      <View style={{ alignItems: 'center', gap: spacing.md, paddingTop: spacing.sm }}>
        <View style={[styles.resultIcon, { backgroundColor: result.status === 'confirmed' ? colors.successBg : colors.warningBg }]}>
          <Icon name={result.status === 'confirmed' ? 'check' : 'clock'} size={30} color={result.status === 'confirmed' ? colors.success : colors.warning} />
        </View>
        <AppText variant="h2" style={{ textAlign: 'center' }} accessibilityRole="header" accessibilityLiveRegion="polite">{demo ? 'DEMO · ' : ''}{result.status === 'confirmed' ? 'Đặt phòng thành công' : 'Yêu cầu đã được ghi nhận'}</AppText>
        <AppText variant="small" color={colors.textSecondary} style={{ textAlign: 'center' }}>Kết quả dưới đây lấy từ phản hồi {demo ? 'dữ liệu minh họa (DEMO)' : 'của hệ thống'}.</AppText>
      </View>
      <Divider />
      <View style={{ gap: spacing.md }}>
        <SummaryRow icon="hash" label="Mã lịch" value={result.id} />
        <SummaryRow icon="home" label="Phòng" value={result.roomName || room.name} />
        <SummaryRow icon="calendar" label="Ngày" value={dayLabel(result.startAt)} />
        <SummaryRow icon="clock" label="Thời gian" value={`${clock(result.startAt)} – ${clock(result.endAt)}`} />
        <View style={s.row}>
          <Icon name="activity" size={16} color={colors.muted} />
          <AppText variant="small" color={colors.textSecondary} style={{ flex: 1 }}>Trạng thái</AppText>
          <StatusPill {...bookingStatus(result.status)} />
        </View>
      </View>
      {demo ? <InlineAlert tone="warning" icon="layers" message="Chỉ lưu trong phiên DEMO, không tạo lịch ở Backend." /> : null}
      <Button title="Xem lịch vừa đặt" size="lg" iconRight="arrow-right" onPress={viewBookings} />
    </Card> : <>
      {offline ? <InlineAlert tone="warning" icon="wifi-off" title="Đang mất kết nối" message="Không thể gửi yêu cầu đặt phòng khi mất kết nối. Dữ liệu bạn nhập vẫn được giữ." /> : null}

      <View style={{ gap: spacing.lg }} onLayout={event => { groupY.current.info = event.nativeEvent.layout.y; }}>
        <SectionHeader title="Thông tin cuộc họp" />
        <TextField label="Tên cuộc họp" icon="edit-3" value={form.title} onChangeText={update('title')} editable={editable} error={fieldErrors.title} hint={storesDetails ? undefined : 'Tên cuộc họp chỉ dùng để bạn nhớ khi đặt.'} placeholder="Ví dụ: Họp kế hoạch tuần" maxLength={120} />
        <TextField label="Số người tham gia" icon="users" value={form.attendeeCount} onChangeText={update('attendeeCount')} keyboardType="number-pad" editable={editable} maxLength={4}
          hint={storesDetails ? `Sức chứa tối đa ${room.capacity} người` : `Sức chứa tối đa ${room.capacity} người.`} error={fieldErrors.attendeeCount || (overCapacity ? `Phòng có tối đa ${room.capacity} người.` : null)}
          right={<View style={[s.row, { gap: spacing.xxs }]}>
            <IconButton icon="minus" label="Giảm số người" size={36} disabled={!editable || !validCount || count <= 1} onPress={() => setCount(count - 1)} />
            <IconButton icon="plus" label="Tăng số người" size={36} disabled={!editable || (validCount && count >= room.capacity)} onPress={() => setCount(validCount ? count + 1 : 1)} />
          </View>} />
      </View>

      <View style={{ gap: spacing.lg }} onLayout={event => { groupY.current.time = event.nativeEvent.layout.y; }}>
        <SectionHeader title="Thời gian" />
        <View style={{ gap: spacing.sm }}>
          <ScheduleField kind="date" label="Ngày họp" icon="calendar" value={form.date} onChange={update('date')} disabled={!editable} error={fieldErrors.date} minDate={quickDates.today} />
          <View style={[s.row, { gap: spacing.sm, flexWrap: 'wrap' }]}>
            {[['Hôm nay', quickDates.today], ['Ngày mai', quickDates.tomorrow]].map(([label, value]) => <Chip key={label} label={label} icon="calendar" selected={form.date === value} disabled={!editable} onPress={() => update('date')(value)} />)}
          </View>
        </View>
        <View style={[s.row, { alignItems: 'flex-start' }]}>
          <ScheduleField style={{ flex: 1 }} kind="time" label="Giờ bắt đầu" icon="clock" value={form.startTime} onChange={update('startTime')} disabled={!editable} error={fieldErrors.startTime} />
          <ScheduleField style={{ flex: 1 }} kind="time" label="Giờ kết thúc" icon="clock" value={form.endTime} onChange={update('endTime')} disabled={!editable} error={fieldErrors.endTime} />
        </View>
        <View style={{ gap: spacing.sm }}>
          <AppText variant="label" color={colors.textSecondary}>Thời lượng nhanh</AppText>
          <View style={[s.row, { gap: spacing.sm, flexWrap: 'wrap' }]}>
            {DURATIONS.map(([minutes, label]) => {
              const end = addMinutes(form.startTime, minutes);
              return <Chip key={minutes} label={label} selected={!!end && end === form.endTime} disabled={!editable || !end} onPress={() => end && update('endTime')(end)} />;
            })}
          </View>
        </View>
      </View>

      <Card variant="muted" style={{ gap: spacing.md }}>
        <AppText variant="overline" color={colors.muted}>Tóm tắt yêu cầu</AppText>
        <SummaryRow icon="home" label="Phòng" value={room.name} />
        <SummaryRow icon="calendar" label="Ngày" value={startAt ? dayLabel(startAt) : 'Chưa hợp lệ'} muted={!startAt} />
        <SummaryRow icon="clock" label="Thời gian" value={startAt && endAt ? `${form.startTime} – ${form.endTime}` : 'Chưa hợp lệ'} muted={!startAt || !endAt} />
        <SummaryRow icon="watch" label="Thời lượng" value={duration || 'Chưa hợp lệ'} muted={!duration} />
        <SummaryRow icon="users" label="Số người" value={validCount ? `${count} / ${room.capacity} người` : 'Chưa hợp lệ'} muted={!validCount || overCapacity} />
        <Divider />
        <View style={[s.row, { gap: spacing.sm, alignItems: 'flex-start' }]}>
          <Icon name="globe" size={14} color={colors.muted} style={{ marginTop: 1 }} />
          <AppText variant="caption" color={colors.muted} style={{ flex: 1 }}>Múi giờ Việt Nam (UTC+07:00). Hệ thống quyết định cuối cùng về trùng lịch và quy tắc đặt phòng.</AppText>
        </View>
      </Card>

      {alert ? <InlineAlert tone={alert.tone} icon={alert.icon} title={alert.title} message={alert.message} /> : null}
      <View style={{ gap: spacing.md }}>
        <Button title="Xác nhận đặt phòng" size="lg" icon="check" onPress={submit} loading={pending} disabled={uncertain || offline} />
        {uncertain ? <Button title="Kiểm tra Lịch của tôi" variant="outline" icon="calendar" onPress={viewBookings} /> : null}
      </View>
    </>}
  </>}</ResourceState></Page>;
}

const styles = StyleSheet.create({
  resultIcon: { width: 64, height: 64, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
});
