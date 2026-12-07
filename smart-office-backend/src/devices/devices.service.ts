import { Inject, Injectable, Logger, NotFoundException, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { randomUUID } from 'crypto';
import { LessThan, Repository } from 'typeorm';
import { Device, DeviceSettings, PowerState } from './device.entity';
import { CommandStatus, DeviceCommand } from './device-command.entity';
import { AC_DEFAULT_TEMP, AC_MAX_TEMP, AC_MIN_TEMP, CONTROLLABLE_TYPES, ControlDeviceDto, CreateDeviceDto, FAN_DEFAULT_SPEED, FAN_SPEEDS, UpdateDeviceDto } from './dto/device.dto';
import { MqttMeta, MqttService } from './mqtt.service';
import { EnvironmentService } from './environment.service';
import { BookingsService } from '../bookings/bookings.service';
import { UsersService } from '../users/users.service';
import { Room } from '../rooms/room.entity';
import { AuthUser, Role } from '../common/roles';
import { AppHttpException } from '../common/http-exception.filter';
import { AppEnv, ENV } from '../config/env';
import { DeviceMessage, hasRole } from '../workup';

export interface DeviceView {
  id: number;
  deviceCode: string;
  name: string;
  type: string;
  roomId: number | null;
  /** Lệnh gần nhất đã phát tới broker (CHƯA phải trạng thái thật). */
  desiredState: PowerState | null;
  /** Trạng thái do chính thiết bị báo lại; null nếu thiết bị chưa từng báo. */
  reportedState: PowerState | null;
  /** Cài đặt đi kèm lệnh gần nhất (AC: temperature, FAN: speed). */
  desiredSettings: DeviceSettings | null;
  /** Cài đặt do thiết bị báo lại. */
  reportedSettings: DeviceSettings | null;
  /** Suy ra từ `connectivity`: true = ONLINE, false = OFFLINE, null = UNKNOWN (chưa có/hết hạn bằng chứng). */
  online: boolean | null;
  /** Trạng thái kết nối ĐÃ KIỂM CHỨNG tại thời điểm đọc (xem devicePresence). Độc lập với reportedState (bật/tắt báo cuối). */
  connectivity: Connectivity;
  /** Lần cuối nhận bằng chứng trực tiếp từ thiết bị (không tính tin retained). */
  lastSeenAt: string | null;
  /** Chỉ cảm biến: giá trị đo mới nhất. */
  telemetry: { temperature: number; humidity: number; recordedAt: string } | null;
  updatedAt: string;
  /** Tương thích client cũ: chỉ phản ánh trạng thái do thiết bị xác nhận, ngược lại "UNKNOWN". */
  status: PowerState | 'UNKNOWN';
}
export interface CommandView {
  commandId: string;
  deviceId: number;
  desiredState: PowerState;
  status: CommandStatus;
  reportedState: PowerState | null;
  desiredSettings: DeviceSettings | null;
  reportedSettings: DeviceSettings | null;
  error: string | null;
  requestedAt: string;
  respondedAt: string | null;
  expiresAt: string;
}

const dbCode = (error: any) => error?.code ?? error?.driverError?.code;
const CONTROLLABLE = CONTROLLABLE_TYPES;

export type Connectivity = 'ONLINE' | 'OFFLINE' | 'UNKNOWN';
export interface PresenceContext { connectedSince: Date | null; ttlMs: number; now?: Date }

/**
 * Kết nối của thiết bị tại thời điểm đọc — chỉ dựa trên bằng chứng hợp lệ:
 *  - Backend không nghe được broker → UNKNOWN (không thể kiểm chứng, kể cả "offline" cũ).
 *  - Thiết bị/Last Will đã báo offline → OFFLINE.
 *  - ONLINE chỉ khi bằng chứng trực tiếp (heartbeat/availability/state, không retained) nhận được TRONG phiên broker hiện tại
 *    và chưa quá presenceTtlMs. Bằng chứng cũ hơn (vd. từ lần mô phỏng trước, trước khi broker khởi động lại) → UNKNOWN.
 * Không bao giờ đổi reportedState (bật/tắt báo cuối) — hai thông tin độc lập.
 */
export function devicePresence(d: Pick<Device, 'online' | 'lastSeenAt'>, ctx: PresenceContext): Connectivity {
  if (!ctx.connectedSince) return 'UNKNOWN';
  if (d.online === false) return 'OFFLINE';
  const now = (ctx.now ?? new Date()).getTime();
  const seen = d.lastSeenAt ? d.lastSeenAt.getTime() : null;
  if (d.online === true && seen !== null && seen >= ctx.connectedSince.getTime() && now - seen <= ctx.ttlMs) return 'ONLINE';
  return 'UNKNOWN';
}

export const toDeviceView = (d: Device, ctx: PresenceContext): DeviceView => {
  const connectivity = devicePresence(d, ctx);
  return {
    id: d.id, deviceCode: d.deviceCode, name: d.name, type: d.type, roomId: d.roomId,
    desiredState: d.desiredState, reportedState: d.reportedState, desiredSettings: d.desiredSettings ?? null, reportedSettings: d.reportedSettings ?? null,
    online: connectivity === 'ONLINE' ? true : connectivity === 'OFFLINE' ? false : null, connectivity,
    lastSeenAt: d.lastSeenAt ? d.lastSeenAt.toISOString() : null, telemetry: d.lastTelemetry ?? null, updatedAt: d.updatedAt.toISOString(), status: d.reportedState ?? 'UNKNOWN',
  };
};
export const toCommandView = (c: DeviceCommand): CommandView => ({
  commandId: c.id, deviceId: c.deviceId, desiredState: c.desiredState, status: c.status, reportedState: c.reportedState, desiredSettings: c.desiredSettings ?? null, reportedSettings: c.reportedSettings ?? null, error: c.error,
  requestedAt: c.requestedAt.toISOString(), respondedAt: c.respondedAt ? c.respondedAt.toISOString() : null, expiresAt: c.expiresAt.toISOString(),
});

/** Hợp đồng MQTT: xem SmartOffice-Mobile/docs/architecture/IOT_MQTT_CONTRACT.md. */
@Injectable()
export class DevicesService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(DevicesService.name);
  private sweeper?: NodeJS.Timeout;

  constructor(
    @InjectRepository(Device) private readonly devices: Repository<Device>,
    @InjectRepository(DeviceCommand) private readonly commands: Repository<DeviceCommand>,
    @InjectRepository(Room) private readonly rooms: Repository<Room>,
    private readonly mqtt: MqttService,
    private readonly bookings: BookingsService,
    private readonly users: UsersService,
    private readonly environment: EnvironmentService,
    @Inject(ENV) private readonly env: AppEnv,
  ) {}

  onModuleInit() {
    const p = this.mqtt.prefix;
    // state/availability cần cờ retained (theo dõi kết nối) → qua MqttService. Telemetry và RFID → Workup IoTConnector (cùng kết nối).
    this.mqtt.subscribe(`${p}/devices/+/state`, `${p}/devices/+/availability`);
    this.mqtt.onMessage((topic, payload, meta) => this.handleMessage(topic, payload, meta));
    this.mqtt.withWorkup((iot) => {
      iot.subscribeTelemetry<unknown>((message, topic) => this.handleWorkupTelemetry(message, topic));
      iot.subscribeRfid((scan) => this.handleRfidScan(scan));
    });
    this.sweeper = setInterval(() => this.expirePending().catch((e) => this.logger.error(e.message)), this.env.mqtt.sweepIntervalMs);
    this.sweeper.unref();
  }
  onModuleDestroy() {
    if (this.sweeper) clearInterval(this.sweeper);
  }

  // ───────── CRUD ─────────
  async list(roomId?: number): Promise<DeviceView[]> {
    const items = await this.devices.find({ where: roomId ? { roomId } : {}, order: { id: 'ASC' } });
    return items.map((d) => this.view(d));
  }
  async get(id: number): Promise<DeviceView> {
    return this.view(await this.mustFind(id));
  }
  /** View với kết nối đã kiểm chứng theo phiên broker hiện tại của Backend. */
  view(d: Device): DeviceView {
    return toDeviceView(d, { connectedSince: this.mqtt.connectedSince, ttlMs: this.env.devices.presenceTtlMs });
  }

  async create(dto: CreateDeviceDto): Promise<DeviceView> {
    if (dto.roomId) await this.assertRoom(dto.roomId);
    try {
      return this.view(await this.devices.save(this.devices.create({ deviceCode: dto.deviceCode, name: dto.name, type: dto.type, roomId: dto.roomId ?? null })));
    } catch (error) {
      if (dbCode(error) === '23505') throw new AppHttpException(409, 'Mã thiết bị đã tồn tại.', 'DEVICE_CODE_TAKEN');
      throw error;
    }
  }

  async update(id: number, dto: UpdateDeviceDto): Promise<DeviceView> {
    const device = await this.mustFind(id);
    if (dto.roomId) await this.assertRoom(dto.roomId);
    if (dto.name !== undefined) device.name = dto.name;
    if (dto.type !== undefined) device.type = dto.type;
    if (dto.roomId !== undefined) device.roomId = dto.roomId;
    return this.view(await this.devices.save(device));
  }

  async remove(id: number): Promise<{ id: number }> {
    await this.mustFind(id);
    await this.devices.delete(id); // lịch sử lệnh xóa theo (ON DELETE CASCADE)
    return { id };
  }

  // ───────── điều khiển ─────────
  /**
   * Gửi lệnh bật/tắt. Quy tắc:
   *  - ADMIN: mọi thiết bị. EMPLOYEE: chỉ thiết bị trong phòng mình có lịch đặt đang hiệu lực (DEVICE_CONTROL_POLICY=booking).
   *  - Lệnh được ghi (PENDING) TRƯỚC khi publish để phản hồi nhanh của thiết bị luôn khớp được.
   *  - Publish thất bại → lệnh FAILED + HTTP 503, desired_state KHÔNG đổi. Không bao giờ đổi reported_state ở đây.
   *  - commandId trùng (gửi lại) → trả lại lệnh cũ, không publish lần nữa.
   */
  async control(id: number, dto: ControlDeviceDto, actor: AuthUser): Promise<{ command: CommandView; device: DeviceView }> {
    const device = await this.mustFind(id);
    await this.authorize(device, actor);
    return this.issue(device, dto.status, actor.userId, dto.commandId, this.resolveSettings(device, dto));
  }

  /**
   * Cài đặt hợp lệ theo loại thiết bị (DTO đã kiểm tra khoảng giá trị):
   *  - AC: temperature 16–30; thiếu → giữ giá trị đang cài (đã xác nhận > lệnh gần nhất > 26).
   *  - FAN: speed LOW|MEDIUM|HIGH; thiếu → giữ mức hiện tại (mặc định LOW).
   *  - LIGHT/PROJECTOR: không có cài đặt; gửi temperature/speed → 400 SETTING_NOT_SUPPORTED.
   */
  resolveSettings(device: Device, dto: { temperature?: number; speed?: DeviceSettings['speed'] }): DeviceSettings | null {
    const current = { ...(device.desiredSettings ?? {}), ...(device.reportedSettings ?? {}) };
    const reject = (what: string) => { throw new AppHttpException(400, `Thiết bị loại ${device.type} không hỗ trợ ${what}.`, 'SETTING_NOT_SUPPORTED'); };
    if (device.type === 'AC') {
      if (dto.speed !== undefined) reject('tốc độ quạt');
      const temperature = dto.temperature ?? current.temperature ?? AC_DEFAULT_TEMP;
      return { temperature };
    }
    if (device.type === 'FAN') {
      if (dto.temperature !== undefined) reject('nhiệt độ');
      return { speed: dto.speed ?? current.speed ?? FAN_DEFAULT_SPEED };
    }
    if (dto.temperature !== undefined) reject('nhiệt độ');
    if (dto.speed !== undefined) reject('tốc độ quạt');
    return null;
  }

  /** Đọc cài đặt thiết bị báo về; chỉ nhận khóa hợp lệ với loại thiết bị và đúng khoảng giá trị. */
  private parseSettings(type: string, data: Record<string, any> | null): DeviceSettings | null {
    if (!data) return null;
    if (type === 'AC') {
      const t = data.temperature;
      return Number.isInteger(t) && t >= AC_MIN_TEMP && t <= AC_MAX_TEMP ? { temperature: t } : null;
    }
    if (type === 'FAN') {
      const sp = typeof data.speed === 'string' ? data.speed.trim().toUpperCase() : '';
      return (FAN_SPEEDS as readonly string[]).includes(sp) ? { speed: sp as DeviceSettings['speed'] } : null;
    }
    return null;
  }

  async getCommand(deviceId: number, commandId: string, actor: AuthUser): Promise<CommandView> {
    await this.expirePending();
    const command = await this.commands.findOneBy({ id: commandId, deviceId });
    if (!command || (actor.role !== Role.ADMIN && command.requestedBy !== actor.userId)) throw new NotFoundException('Không tìm thấy lệnh.');
    return toCommandView(command);
  }

  private async authorize(device: Device, actor: AuthUser) {
    if (!CONTROLLABLE.includes(device.type)) throw new AppHttpException(400, 'Loại thiết bị này không hỗ trợ điều khiển bật/tắt.', 'NOT_CONTROLLABLE');
    if (hasRole({ id: actor.userId, role: actor.role }, Role.ADMIN) || this.env.devices.controlPolicy === 'any') return;
    const allowed = device.roomId !== null && (await this.bookings.hasActiveRoomBooking(actor.userId, device.roomId, this.env.devices.bookingLeadMinutes));
    if (!allowed) throw new AppHttpException(403, 'Bạn chỉ điều khiển được thiết bị của phòng mà bạn đang có lịch đặt hiệu lực.', 'DEVICE_NOT_ALLOWED');
  }

  private async issue(device: Device, desired: PowerState, requestedBy: number | null, commandId?: string, settings: DeviceSettings | null = null) {
    if (commandId) {
      const existing = await this.commands.findOneBy({ id: commandId });
      if (existing) {
        if (existing.deviceId !== device.id || existing.requestedBy !== requestedBy || existing.desiredState !== desired
          || JSON.stringify(existing.desiredSettings ?? null) !== JSON.stringify(settings)) {
          throw new AppHttpException(409, 'commandId đã được dùng cho một lệnh khác.', 'COMMAND_ID_REUSED');
        }
        return { command: toCommandView(existing), device: this.view(device) };
      }
    }
    // Lệnh mới thay thế lệnh đang chờ cũ của cùng thiết bị.
    await this.commands.update({ deviceId: device.id, status: 'PENDING' }, { status: 'FAILED', error: 'Bị thay thế bởi lệnh mới.', respondedAt: new Date() });
    const now = new Date();
    const command = await this.commands.save(this.commands.create({
      id: commandId ?? randomUUID(), deviceId: device.id, desiredState: desired, desiredSettings: settings, status: 'PENDING', requestedBy,
      requestedAt: now, expiresAt: new Date(now.getTime() + this.env.mqtt.commandTimeoutMs),
    }));
    try {
      // Phát qua Workup IoTConnector → {prefix}/devices/{code}/control (QoS 1, broker PUBACK ≤ 5 s; SDK thêm `sentAt`).
      await this.mqtt.publishControl(device.deviceCode, {
        status: desired, desiredState: desired, ...(settings ?? {}), commandId: command.id, issuedAt: now.toISOString(),
      });
    } catch (error) {
      command.status = 'FAILED';
      command.error = 'MQTT_UNAVAILABLE';
      command.respondedAt = new Date();
      await this.commands.save(command);
      this.logger.warn(`Không phát được lệnh ${command.id} tới ${device.deviceCode}: ${(error as Error).message}`);
      throw new AppHttpException(503, 'Chưa gửi được lệnh tới thiết bị (kênh MQTT không khả dụng). Lệnh chưa được thực hiện.', 'MQTT_UNAVAILABLE');
    }
    device.desiredState = desired;
    if (settings) device.desiredSettings = settings;
    await this.devices.save(device);
    return { command: toCommandView(command), device: this.view(device) };
  }

  /** Lệnh PENDING quá hạn → TIMEOUT (chạy nền và trước mỗi lần đọc trạng thái lệnh). */
  async expirePending(): Promise<void> {
    await this.commands.update({ status: 'PENDING', expiresAt: LessThan(new Date()) }, { status: 'TIMEOUT', error: 'Thiết bị không phản hồi trong thời gian cho phép.', respondedAt: new Date() });
  }

  // ───────── nhận tin MQTT từ thiết bị ─────────
  async handleMessage(topic: string, raw: string, meta: MqttMeta = { retain: false }) {
    const p = this.mqtt.prefix;
    const state = topic.match(new RegExp(`^${escape(p)}/devices/([^/]+)/state$`));
    if (state) return this.handleState(state[1], raw, meta);
    const availability = topic.match(new RegExp(`^${escape(p)}/devices/([^/]+)/availability$`));
    if (availability) return this.handleAvailability(availability[1], raw, meta);
    // Telemetry và RFID do Workup IoTConnector xử lý (handleWorkupTelemetry, handleRfidScan) — bỏ qua ở đây để không xử lý hai lần.
  }

  /**
   * Telemetry nhận qua Workup. Chỉ chủ đề thiết bị `{prefix}/devices/{code}/telemetry` được lưu (mã thiết bị lấy từ chủ đề, đã qua ACL);
   * telemetry nhóm `{prefix}/{nhóm}/telemetry` chỉ ghi nhật ký như trước, không ghi vào CSDL.
   */
  async handleWorkupTelemetry(message: DeviceMessage<unknown>, topic: string) {
    if (new RegExp(`^${escape(this.mqtt.prefix)}/devices/[^/]+/telemetry$`).test(topic)) {
      return this.environment.handleTelemetry(message.deviceCode, JSON.stringify(message.data));
    }
    this.logger.debug(`MQTT [${topic}]: ${JSON.stringify(message.data).slice(0, 200)}`);
  }

  private parseJson(raw: string): Record<string, any> | null {
    try {
      const value = JSON.parse(raw);
      return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
    } catch {
      return null;
    }
  }
  private parsePower(value: unknown): PowerState | null {
    const text = typeof value === 'string' ? value.trim().toUpperCase() : '';
    return text === 'ON' || text === 'OFF' ? text : null;
  }

  /**
   * Thiết bị báo trạng thái: cập nhật reported_state và xác nhận lệnh có commandId khớp.
   * Tin retained (broker phát lại khi Backend đăng ký) chỉ là trạng thái báo cuối: cập nhật reported_state nhưng KHÔNG coi là
   * bằng chứng thiết bị đang online và KHÔNG xác nhận lệnh.
   */
  async handleState(deviceCode: string, raw: string, meta: MqttMeta = { retain: false }) {
    const data = this.parseJson(raw);
    const state = this.parsePower(data?.state ?? data?.status);
    const device = await this.devices.findOneBy({ deviceCode });
    if (!device || !state) {
      this.logger.warn(`Bỏ qua tin trạng thái không hợp lệ từ "${deviceCode}": ${raw.slice(0, 120)}`);
      return;
    }
    const now = new Date();
    const settings = this.parseSettings(device.type, data);
    // Chỉ cập nhật đúng các cột thay đổi: tin availability/state/telemetry của cùng thiết bị có thể tới đồng thời
    // (vd. tin retained khi kết nối lại); save() cả bản ghi sẽ ghi đè thay đổi của handler kia.
    const patch: Partial<Device> = { reportedState: state };
    if (settings) patch.reportedSettings = { ...(device.reportedSettings ?? {}), ...settings };
    if (!meta.retain) {
      patch.online = data?.online === false ? false : true;
      patch.lastSeenAt = now;
    }
    await this.devices.update({ id: device.id }, patch);
    const commandId = typeof data?.commandId === 'string' ? data.commandId : null;
    if (!commandId || meta.retain) return;
    const command = await this.commands.findOneBy({ id: commandId, deviceId: device.id });
    if (!command || command.status !== 'PENDING') return; // lệnh lạ hoặc đã hết hạn/đã xử lý: không "hồi sinh"
    command.reportedState = state;
    command.reportedSettings = settings;
    command.respondedAt = now;
    // Xác nhận khi trạng thái VÀ mọi cài đặt trong lệnh đều được thiết bị báo lại đúng.
    const wanted = Object.entries(command.desiredSettings ?? {}) as [keyof DeviceSettings, unknown][];
    const settingsMatch = wanted.every(([key, value]) => settings?.[key] === value);
    command.status = state === command.desiredState && settingsMatch ? 'CONFIRMED' : 'FAILED';
    command.error = command.status === 'CONFIRMED' ? null
      : state !== command.desiredState ? 'Thiết bị báo trạng thái khác với lệnh.'
      : settings ? 'Thiết bị báo cài đặt khác với lệnh.' : 'Thiết bị không báo lại cài đặt của lệnh.';
    await this.commands.save(command);
  }

  /**
   * Availability: "online" (kết nối/heartbeat) hoặc "offline" (Last Will hoặc thiết bị tự báo).
   *  - "offline" (kể cả retained) → OFFLINE: Last Will được thiết kế để giữ lại.
   *  - "online" trực tiếp → bằng chứng sống: cập nhật lastSeenAt.
   *  - "online" retained → chỉ là giá trị đã lưu trên broker, không làm mới lastSeenAt; thiết bị phải gửi heartbeat mới thành ONLINE.
   */
  async handleAvailability(deviceCode: string, raw: string, meta: MqttMeta = { retain: false }) {
    const data = this.parseJson(raw);
    const text = raw.trim().toLowerCase();
    const online = typeof data?.online === 'boolean' ? data.online : text === 'online' ? true : text === 'offline' ? false : null;
    const device = await this.devices.findOneBy({ deviceCode });
    if (!device || online === null) return;
    await this.devices.update({ id: device.id }, meta.retain ? { online } : { online, lastSeenAt: new Date() });
  }

  /**
   * Giữ hành vi RFID cũ (quét thẻ → bật thiết bị phòng đang đặt) nhưng qua cùng cơ chế lệnh/xác nhận. Có thể tắt: RFID_AUTOMATION_ENABLED=false.
   * Tin quét đã được Workup IoTConnector.subscribeRfid kiểm tra (JSON hợp lệ, rfidCardId là chuỗi khác rỗng).
   */
  async handleRfidScan(data: { rfidCardId: string; roomId?: number }) {
    if (!this.env.devices.rfidAutomation) return;
    if (!data || typeof data.rfidCardId !== 'string') return;
    const user = await this.users.findByRfid(data.rfidCardId);
    if (!user || user.isLocked) return this.logger.warn('Thẻ RFID không hợp lệ hoặc tài khoản bị khóa.');
    const booking = await this.bookings.findActiveBookingForUser(user.id);
    if (!booking || booking.roomId === null || (data.roomId && booking.roomId !== data.roomId)) return this.logger.warn(`User ${user.id} không có lịch đặt phòng hợp lệ lúc này.`);
    for (const device of await this.devices.findBy({ roomId: booking.roomId })) {
      if (CONTROLLABLE.includes(device.type)) await this.issue(device, 'ON', user.id, undefined, this.resolveSettings(device, {})).catch((e) => this.logger.warn(e.message));
    }
  }

  private async mustFind(id: number): Promise<Device> {
    const device = await this.devices.findOneBy({ id });
    if (!device) throw new NotFoundException('Không tìm thấy thiết bị.');
    return device;
  }
  private async assertRoom(roomId: number) {
    if (!(await this.rooms.findOneBy({ id: roomId }))) throw new NotFoundException('Không tìm thấy phòng.');
  }
}

function escape(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
