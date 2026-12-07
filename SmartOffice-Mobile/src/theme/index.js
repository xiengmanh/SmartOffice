// Smart Office design tokens. Mọi màn hình chỉ lấy màu/khoảng cách/kiểu chữ từ đây.
// Contrast đã kiểm tra theo WCAG 2.1 (xem docs/architecture/UI_DESIGN_SYSTEM.md).
import { StyleSheet } from 'react-native';

export const palette = {
  navy900: '#0B1F33', navy800: '#132C46', navy700: '#1E3A5F', navy300: '#A9B8CC',
  teal700: '#0F766E', teal800: '#115E59', teal900: '#0B5D56', teal100: '#E3F3EF', teal300: '#7DD3C7',
  amber300: '#F5B451', slate600: '#475569', slate500: '#5A6A7E',
  white: '#FFFFFF',
};

export const colors = {
  // Nền & bề mặt
  bg: '#F4F6F8', surface: '#FFFFFF', surfaceMuted: '#EEF2F5', inverse: palette.navy900, inverseRaised: palette.navy800,
  border: '#E2E8F0', borderStrong: '#CBD5E1',
  // Chữ
  ink: palette.navy900, text: palette.navy900, textSecondary: palette.slate600, muted: palette.slate500, placeholder: '#7B8A9C',
  onPrimary: palette.white, onInverse: palette.white, onInverseMuted: palette.navy300,
  // Tương tác
  primary: palette.teal700, primaryPressed: palette.teal800, primarySoft: palette.teal100, onPrimarySoft: palette.teal900,
  focus: palette.teal700,
  // Trạng thái (luôn đi kèm icon + chữ, không chỉ dựa vào màu)
  success: '#166534', successBg: '#E7F6EC',
  warning: '#92560A', warningBg: '#FFF3DE',
  danger: '#B42318', dangerBg: '#FDEDEB',
  info: '#1D4ED8', infoBg: '#EAF1FF',
  neutralStatus: palette.slate600, neutralStatusBg: '#EEF2F5',
  // Dữ liệu trên nền tối (hero)
  chartAvailable: palette.teal300, chartBusy: palette.amber300, chartUnknown: '#4A5F78',
  // Tương thích tên cũ
  line: '#E2E8F0', pale: palette.teal100, error: '#B42318', errorBg: '#FDEDEB',
};

export const spacing = { xxs: 2, xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32, huge: 40 };
export const radius = { sm: 8, md: 12, lg: 16, xl: 24, pill: 999 };

// Thang chữ: dùng font hệ thống (Roboto trên Android). Cỡ nhỏ nhất 12.
export const type = {
  display: { fontSize: 30, lineHeight: 38, fontWeight: '700', letterSpacing: -0.6 },
  h1: { fontSize: 26, lineHeight: 32, fontWeight: '700', letterSpacing: -0.4 },
  h2: { fontSize: 20, lineHeight: 28, fontWeight: '700', letterSpacing: -0.2 },
  h3: { fontSize: 17, lineHeight: 24, fontWeight: '600' },
  body: { fontSize: 15, lineHeight: 22, fontWeight: '400' },
  bodyStrong: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  small: { fontSize: 14, lineHeight: 20, fontWeight: '400' },
  caption: { fontSize: 12, lineHeight: 16, fontWeight: '400' },
  label: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  overline: { fontSize: 12, lineHeight: 16, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  metric: { fontSize: 32, lineHeight: 38, fontWeight: '700', letterSpacing: -0.8 },
};

// Elevation nhẹ, dùng boxShadow (React Native New Architecture + react-native-web).
export const elevation = {
  none: {},
  card: { boxShadow: '0px 1px 2px rgba(11, 31, 51, 0.05), 0px 2px 8px rgba(11, 31, 51, 0.04)' },
  raised: { boxShadow: '0px 4px 16px rgba(11, 31, 51, 0.08)' },
  bar: { boxShadow: '0px -2px 12px rgba(11, 31, 51, 0.06)' },
};

export const layout = { gutter: spacing.xl, maxWidth: 640, touch: 48 };

export const theme = { colors, spacing, radius, type, elevation, layout };

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: layout.gutter, paddingTop: spacing.xl, gap: spacing.xxl, width: '100%', maxWidth: layout.maxWidth, alignSelf: 'center' },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.md },
  stack: { gap: spacing.md },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
});
