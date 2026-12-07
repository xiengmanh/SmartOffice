import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Card, AppText, StatusPill, Divider, roomStatus } from './UI';
import Icon, { amenityIcon } from './Icon';
import { colors, spacing, radius, styles as s } from '../theme';

export function RoomNumber({ number, size = 52, inverse = false }) {
  return <View style={[styles.number, { width: size, height: size, backgroundColor: inverse ? 'rgba(255,255,255,0.1)' : colors.surfaceMuted }]} aria-hidden>
    {number ? <>
      <AppText variant="caption" color={inverse ? colors.onInverseMuted : colors.muted} style={{ fontSize: 10, lineHeight: 12, fontWeight: '700', letterSpacing: 0.6 }}>PHÒNG</AppText>
      <AppText variant="h3" color={inverse ? colors.onInverse : colors.ink} style={{ fontWeight: '700' }}>{number}</AppText>
    </> : <Icon name="home" size={Math.round(size * 0.42)} color={inverse ? colors.onInverseMuted : colors.muted} />}
  </View>;
}

export default function RoomCard({ room, onPress }) {
  const status = roomStatus(room.status);
  const amenities = room.amenities || [];
  return <Card onPress={onPress} accessibilityLabel={`Xem phòng ${room.name}`} padding={spacing.lg} style={{ gap: spacing.md + 2 }}>
    <View style={[s.row, { alignItems: 'flex-start' }]}>
      <RoomNumber number={room.number} />
      <View style={{ flex: 1, gap: spacing.xs }}>
        <View style={[s.between, { alignItems: 'flex-start' }]}>
          <AppText variant="h3" numberOfLines={1} style={{ flex: 1 }}>{room.name}</AppText>
          <StatusPill {...status} />
        </View>
        <View style={[s.row, { gap: spacing.xs + 2 }]}>
          <Icon name="map-pin" size={14} color={colors.muted} />
          <AppText variant="small" color={colors.textSecondary} numberOfLines={1} style={{ flex: 1 }}>{room.location || 'Vị trí chưa được cung cấp'}</AppText>
        </View>
      </View>
    </View>
    <Divider />
    <View style={s.between}>
      <View style={[s.row, { gap: spacing.lg, flex: 1 }]}>
        <View style={[s.row, { gap: spacing.xs + 2 }]}><Icon name="users" size={15} color={colors.textSecondary} /><AppText variant="label" color={colors.textSecondary}>{room.capacity} người</AppText></View>
        {amenities.length ? <View style={[s.row, { gap: spacing.xs + 2, flexShrink: 1 }]}>
          {amenities.slice(0, 3).map(item => <Icon key={item} name={amenityIcon(item)} size={15} color={colors.textSecondary} />)}
          <AppText variant="label" color={colors.textSecondary} numberOfLines={1}>{amenities.length} tiện ích</AppText>
        </View> : null}
      </View>
      <View style={[s.row, { gap: spacing.xxs }]}>
        <AppText variant="label" color={colors.primary}>Chi tiết</AppText>
        <Icon name="chevron-right" size={16} color={colors.primary} />
      </View>
    </View>
  </Card>;
}

const styles = StyleSheet.create({
  number: { borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
