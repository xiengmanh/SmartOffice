import React from 'react';
import { Platform } from 'react-native';
import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { TextField, PickerField } from './UI';
import { friendlyDate } from '../utils/format';
import { openNativePicker } from '../utils/picker';

// Ngày/giờ trong form Booking.
//  - Android: bấm ô → hộp thoại chọn ngày/giờ chuẩn của hệ thống (có thể gõ giờ chính xác bằng bàn phím trong hộp thoại).
//    Dữ liệu vẫn là chuỗi 'YYYY-MM-DD' / 'HH:mm' nên payload và validation không đổi.
//  - Web / iOS: giữ ô nhập chính xác YYYY-MM-DD / HH:mm (DateTimePickerAndroid chỉ có trên Android), kèm ngày thân thiện bên dưới.
// kind: 'date' | 'time'. `label` là nhãn ngắn; nhãn dạng nhập tay được thêm tự động khi cần.
export default function ScheduleField({ kind, label, value, onChange, error, disabled, icon, minDate, style }) {
  const isDate = kind === 'date';
  if (Platform.OS === 'android') {
    return <PickerField label={label} icon={icon} error={error} disabled={disabled} style={style}
      value={isDate ? (friendlyDate(value) || 'Chọn ngày') : (/^\d{2}:\d{2}$/.test(value) ? value : 'Chọn giờ')}
      onPress={() => openNativePicker(DateTimePickerAndroid.open, { mode: kind, ...(isDate ? { date: value } : { time: value }), minDate, onPick: onChange })} />;
  }
  return <TextField label={isDate ? `${label} (YYYY-MM-DD)` : `${label} (HH:mm)`} icon={icon} value={value} onChangeText={onChange} editable={!disabled} error={error} style={style}
    placeholder={isDate ? 'YYYY-MM-DD' : 'HH:mm'} maxLength={isDate ? 10 : 5} hint={isDate ? (friendlyDate(value) || 'Nhập đúng dạng YYYY-MM-DD') : undefined} />;
}
