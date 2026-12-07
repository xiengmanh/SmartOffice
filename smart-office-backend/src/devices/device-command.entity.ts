import { Entity, PrimaryColumn, Column } from 'typeorm';
import { DeviceSettings, PowerState } from './device.entity';

export type CommandStatus = 'PENDING' | 'CONFIRMED' | 'FAILED' | 'TIMEOUT';

@Entity('device_commands')
export class DeviceCommand {
  /** commandId (UUID) — cũng là khóa idempotency: gửi lại cùng commandId không tạo lệnh mới. */
  @PrimaryColumn({ type: 'varchar', length: 64 })
  id: string;

  @Column({ name: 'device_id', type: 'int' })
  deviceId: number;

  @Column({ name: 'desired_state', type: 'varchar', length: 3 })
  desiredState: PowerState;

  @Column({ type: 'varchar', length: 10, default: 'PENDING' })
  status: CommandStatus;

  @Column({ name: 'requested_by', type: 'int', nullable: true })
  requestedBy: number | null;

  @Column({ name: 'reported_state', type: 'varchar', length: 3, nullable: true })
  reportedState: PowerState | null;

  @Column({ name: 'desired_settings', type: 'jsonb', nullable: true })
  desiredSettings: DeviceSettings | null;

  @Column({ name: 'reported_settings', type: 'jsonb', nullable: true })
  reportedSettings: DeviceSettings | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  error: string | null;

  @Column({ name: 'requested_at', type: 'timestamptz', default: () => 'now()' })
  requestedAt: Date;

  @Column({ name: 'responded_at', type: 'timestamptz', nullable: true })
  respondedAt: Date | null;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;
}
