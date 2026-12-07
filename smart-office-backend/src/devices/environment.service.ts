import { Inject, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { Device } from './device.entity';
import { SensorReading } from './sensor-reading.entity';
import { Room } from '../rooms/room.entity';
import { AppEnv, ENV } from '../config/env';

export interface RoomEnvironment {
  roomId: number;
  deviceId: number;
  deviceCode: string;
  temperature: number;
  humidity: number;
  /** Thời điểm Backend nhận giá trị mới nhất. */
  recordedAt: string;
  /** true khi quá ENV_STALE_MS chưa nhận giá trị mới (cảm biến mất kết nối). Không bao giờ tự sinh số liệu. */
  stale: boolean;
}

const TEMP_RANGE = [-40, 80];
const HUM_RANGE = [0, 100];

/**
 * Cảm biến môi trường (DHT22 qua MQTT `{prefix}/devices/{deviceCode}/telemetry`).
 * Chỉ lưu đúng số do thiết bị gửi; Backend KHÔNG giả lập hay nội suy số liệu.
 */
@Injectable()
export class EnvironmentService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(EnvironmentService.name);
  private janitor?: NodeJS.Timeout;

  constructor(
    @InjectRepository(Device) private readonly devices: Repository<Device>,
    @InjectRepository(SensorReading) private readonly readings: Repository<SensorReading>,
    @InjectRepository(Room) private readonly rooms: Repository<Room>,
    private readonly dataSource: DataSource,
    @Inject(ENV) private readonly env: AppEnv,
  ) {}

  onModuleInit() {
    this.janitor = setInterval(() => this.purgeOld().catch((e) => this.logger.warn(e.message)), 60 * 60 * 1000);
    this.janitor.unref();
  }
  onModuleDestroy() {
    if (this.janitor) clearInterval(this.janitor);
  }

  /** Xóa lịch sử quá hạn lưu (mặc định 7 ngày). */
  async purgeOld(): Promise<number> {
    const result = await this.readings.createQueryBuilder().delete().where(`recorded_at < now() - make_interval(days => :d)`, { d: this.env.environment.retentionDays }).execute();
    return result.affected ?? 0;
  }

  /** Nhận telemetry. Tin sai định dạng / ngoài khoảng đo DHT22 / thiết bị không phải SENSOR → bỏ qua và ghi log. */
  async handleTelemetry(deviceCode: string, raw: string): Promise<void> {
    let data: any = null;
    try { data = JSON.parse(raw); } catch { /* bỏ qua */ }
    const t = typeof data?.temperature === 'number' ? data.temperature : NaN;
    const h = typeof data?.humidity === 'number' ? data.humidity : NaN;
    const device = await this.devices.findOneBy({ deviceCode });
    if (!device || device.type !== 'SENSOR' || !(t >= TEMP_RANGE[0] && t <= TEMP_RANGE[1]) || !(h >= HUM_RANGE[0] && h <= HUM_RANGE[1])) {
      this.logger.warn(`Bỏ qua telemetry không hợp lệ từ "${deviceCode}": ${raw.slice(0, 120)}`);
      return;
    }
    const now = new Date();
    const temperature = Math.round(t * 10) / 10;
    const humidity = Math.round(h * 10) / 10;
    // Chỉ cập nhật các cột liên quan (tránh ghi đè thay đổi đồng thời của tin availability cùng thiết bị).
    await this.devices.update({ id: device.id }, { lastTelemetry: { temperature, humidity, recordedAt: now.toISOString() }, online: true, lastSeenAt: now });
    // Lấy mẫu thưa cho lịch sử: tối đa một dòng mỗi historyIntervalMs cho mỗi cảm biến.
    const last = await this.readings.findOne({ where: { deviceId: device.id }, order: { recordedAt: 'DESC' } });
    if (!last || now.getTime() - last.recordedAt.getTime() >= this.env.environment.historyIntervalMs) {
      await this.readings.save(this.readings.create({ deviceId: device.id, roomId: device.roomId, temperature, humidity, recordedAt: now }));
    }
  }

  private view(device: Device): RoomEnvironment | null {
    const t = device.lastTelemetry;
    if (!t || device.roomId === null) return null;
    return {
      roomId: device.roomId, deviceId: device.id, deviceCode: device.deviceCode, temperature: t.temperature, humidity: t.humidity, recordedAt: t.recordedAt,
      stale: Date.now() - Date.parse(t.recordedAt) > this.env.environment.staleMs,
    };
  }

  /** Giá trị mới nhất của mọi phòng có cảm biến (mỗi phòng lấy cảm biến cập nhật gần nhất). */
  async latestAll(): Promise<RoomEnvironment[]> {
    const sensors = await this.devices.find({ where: { type: 'SENSOR' }, order: { id: 'ASC' } });
    const byRoom = new Map<number, RoomEnvironment>();
    for (const view of sensors.map((d) => this.view(d)).filter((v): v is RoomEnvironment => !!v)) {
      const current = byRoom.get(view.roomId);
      if (!current || view.recordedAt > current.recordedAt) byRoom.set(view.roomId, view);
    }
    return [...byRoom.values()];
  }

  /** Lịch sử của một phòng, gộp theo khoảng (trung bình) để biểu đồ nhẹ. hours: 1–168. */
  async history(roomId: number, hours: number) {
    if (!(await this.rooms.findOneBy({ id: roomId }))) throw new NotFoundException('Không tìm thấy phòng.');
    const h = Math.min(168, Math.max(1, Math.round(hours) || 24));
    const bucketMinutes = h <= 6 ? 5 : h <= 48 ? 15 : 60;
    const rows: { at: Date; temperature: string; humidity: string; samples: string }[] = await this.dataSource.query(
      `SELECT date_bin(make_interval(mins => $3), recorded_at, TIMESTAMPTZ '2000-01-01') AS at,
              round(avg(temperature), 1) AS temperature, round(avg(humidity), 1) AS humidity, count(*) AS samples
         FROM sensor_readings WHERE room_id = $1 AND recorded_at >= now() - make_interval(hours => $2)
        GROUP BY 1 ORDER BY 1`, [roomId, h, bucketMinutes]);
    const latest = (await this.latestAll()).find((item) => item.roomId === roomId) ?? null;
    return {
      roomId, hours: h, bucketMinutes, latest,
      points: rows.map((r) => ({ at: new Date(r.at).toISOString(), temperature: Number(r.temperature), humidity: Number(r.humidity), samples: Number(r.samples) })),
    };
  }
}
