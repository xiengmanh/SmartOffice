import { Entity, PrimaryGeneratedColumn, Column } from 'typeorm';

const decimal = { to: (v: number) => v, from: (v: string | null) => (v === null ? null : Number(v)) };

/** Lịch sử cảm biến môi trường (đã lấy mẫu thưa, xem migrations/003_sensor_readings.sql). */
@Entity('sensor_readings')
export class SensorReading {
  @PrimaryGeneratedColumn({ type: 'bigint' })
  id: string;

  @Column({ name: 'device_id', type: 'int' })
  deviceId: number;

  @Column({ name: 'room_id', type: 'int', nullable: true })
  roomId: number | null;

  @Column({ type: 'numeric', precision: 5, scale: 2, transformer: decimal })
  temperature: number;

  @Column({ type: 'numeric', precision: 5, scale: 2, transformer: decimal })
  humidity: number;

  @Column({ name: 'recorded_at', type: 'timestamptz', default: () => 'now()' })
  recordedAt: Date;
}
