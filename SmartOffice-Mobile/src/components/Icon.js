import React from 'react';
import Feather from '@expo/vector-icons/Feather';
import { colors } from '../theme';

// Một bộ icon duy nhất (Feather, nét mảnh) cho toàn app. Icon chỉ mang tính minh họa:
// luôn ẩn khỏi trình đọc màn hình, nghĩa phải nằm trong chữ hoặc accessibilityLabel.
export default function Icon({ name, size = 20, color = colors.textSecondary, style }) {
  return <Feather name={name} size={size} color={color} style={style} aria-hidden accessibilityElementsHidden importantForAccessibility="no-hide-descendants" />;
}

// Tiện ích phổ biến của phòng họp → icon. Không khớp thì dùng dấu check trung tính.
const amenityIcons = [[/4k|màn hình|tv|display/i, 'monitor'], [/whiteboard|bảng/i, 'edit-3'], [/video|call|camera/i, 'video'], [/chiếu|projector/i, 'airplay'], [/wi-?fi|internet/i, 'wifi'], [/loa|audio|mic/i, 'mic']];
export function amenityIcon(label) {
  return amenityIcons.find(([pattern]) => pattern.test(label))?.[1] || 'check';
}
