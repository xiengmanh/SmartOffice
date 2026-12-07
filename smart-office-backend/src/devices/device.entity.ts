import { Entity, PrimaryGeneratedColumn, Column, UpdateDateColumn } from 'typeorm';

export type PowerState = 'ON' | 'OFF';
export interface DeviceSettings { temperature?: number; speed?: 'LOW' | 'MEDIUM' | 'HIGH' }

@Entity('devices')
export class Device {
  @PrimaryGeneratedColumn()
  id: number;

  @Column({ name: 'device_code', length: 100, unique: true })
  deviceCode: string;

  @Column({ length: 100 })
  name: string;

  @Column({ length: 50 })
  type: string; // LIGHT, AC, RFID_READER, SENSOR

  @Column({ name: 'room_id', type: 'int', nullable: true })
  roomId: number | null;

  /** Lệnh gần nhất đã được PHÁT thành công tới broker. Không phải trạng thái thiết bị. */
  @Column({ name: 'desired_state', type: 'varchar', length: 3, nullable: true })
  desiredState: PowerState | null;

  /** Trạng thái do CHÍNH THIẾT BỊ báo lại qua MQTT. Chỉ thay đổi khi nhận phản hồi, không đổi khi chỉ gửi lệnh. */
  @Column({ name: 'reported_state', type: 'varchar', length: 3, nullable: true })
  reportedState: PowerState | null;

  /** null = chưa biết (chưa từng nhận availability/state). */
  @Column({ type: 'boolean', nullable: true })
  online: boolean | null;

  /** Cài đặt đi kèm lệnh gần nhất đã phát (AC: {temperature}, FAN: {speed}). Không phải giá trị thiết bị đã xác nhận. */
  @Column({ name: 'desired_settings', type: 'jsonb', nullable: true })
  desiredSettings: DeviceSettings | null;

  /** Cài đặt do CHÍNH thiết bị báo lại. */
  @Column({ name: 'reported_settings', type: 'jsonb', nullable: true })
  reportedSettings: DeviceSettings | null;

  /** Chỉ cảm biến (SENSOR): giá trị đo MỚI NHẤT do thiết bị gửi, kèm thời điểm Backend nhận. */
  @Column({ name: 'last_telemetry', type: 'jsonb', nullable: true })
  lastTelemetry: { temperature: number; humidity: number; recordedAt: string } | null;

  @Column({ name: 'last_seen_at', type: 'timestamptz', nullable: true })
  lastSeenAt: Date | null;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;
}
