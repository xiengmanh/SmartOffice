import { Inject, Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import * as mqtt from 'mqtt';
import { AppEnv, ENV } from '../config/env';
import { IoTConnector, loadWorkupConfig, WorkupMqttClient } from '../workup';

/** retain = true: tin "giữ lại" broker phát lại khi đăng ký — là trạng thái cuối cùng đã lưu, KHÔNG phải bằng chứng thiết bị đang sống. */
export type MqttMeta = { retain: boolean };
export type MqttHandler = (topic: string, payload: string, meta: MqttMeta) => void | Promise<void>;

/**
 * Kết nối MQTT duy nhất của Backend. Chỉ làm hạ tầng: kết nối lại, publish có xác nhận (QoS 1), phân phối tin nhắn nhận được.
 * Không biết gì về nghiệp vụ thiết bị (xem DevicesService).
 *
 * Workup SDK (src/workup) chạy TRÊN CHÍNH kết nối này (không có kết nối thứ hai): WorkupMqttClient mượn client mqtt.js,
 * IoTConnector phát lệnh điều khiển và nhận telemetry/RFID. Lớp này vẫn giữ phần hạ tầng mà SDK không có:
 * cờ retained (cho theo dõi kết nối thiết bị), mốc phiên broker, kiểm tra đã kết nối và timeout PUBACK 5 giây.
 */
@Injectable()
export class MqttService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(MqttService.name);
  private client?: mqtt.MqttClient;
  private handlers: MqttHandler[] = [];
  private subscriptions: string[] = [];
  private workupClient?: WorkupMqttClient;
  private workupIot?: IoTConnector;
  private workupSetups: Array<(iot: IoTConnector) => void> = [];

  constructor(@Inject(ENV) private readonly env: AppEnv) {}

  get prefix(): string {
    return this.env.mqtt.topicPrefix;
  }
  get connected(): boolean {
    return !!this.client?.connected;
  }
  /** Thời điểm phiên kết nối broker hiện tại bắt đầu; null khi đang mất kết nối. Bằng chứng nhận TRƯỚC thời điểm này không còn được tin là "online". */
  get connectedSince(): Date | null {
    return this.connected ? this.sessionStart : null;
  }
  private sessionStart: Date | null = null;

  onMessage(handler: MqttHandler) {
    this.handlers.push(handler);
  }
  /** Đăng ký chủ đề; tự đăng ký lại sau mỗi lần kết nối lại. */
  subscribe(...topics: string[]) {
    this.subscriptions.push(...topics);
    if (this.connected) this.client!.subscribe(topics, { qos: 1 });
  }

  /** Workup SDK trên kết nối dùng chung; null khi MQTT_ENABLED=false. */
  get workup(): { client: WorkupMqttClient; iot: IoTConnector } | null {
    return this.workupClient && this.workupIot ? { client: this.workupClient, iot: this.workupIot } : null;
  }
  /** Đăng ký dùng IoTConnector (telemetry, RFID); thực hiện ngay khi kết nối được tạo. Không làm gì khi MQTT tắt. */
  withWorkup(setup: (iot: IoTConnector) => void) {
    if (this.workupIot) setup(this.workupIot);
    else this.workupSetups.push(setup);
  }

  onModuleInit() {
    if (!this.env.mqtt.enabled) {
      this.logger.warn('MQTT_ENABLED=false: không kết nối broker; mọi lệnh điều khiển sẽ bị từ chối (503).');
      return;
    }
    const { url, username, password } = this.env.mqtt;
    this.client = mqtt.connect(url, { username, password, reconnectPeriod: 3000, connectTimeout: 5000, clientId: `smart-office-backend-${Math.random().toString(16).slice(2, 10)}` });
    this.client.on('connect', () => {
      this.sessionStart = new Date();
      this.logger.log(`Đã kết nối MQTT broker ${url}`);
      if (this.subscriptions.length) this.client!.subscribe(this.subscriptions, { qos: 1 });
    });
    this.client.on('close', () => { this.sessionStart = null; this.logger.warn('Mất kết nối MQTT broker (sẽ tự kết nối lại).'); });
    this.client.on('error', (error) => this.logger.warn(`MQTT: ${error.message}`));
    // Workup SDK: cùng URL/tài khoản/tiền tố chủ đề với Backend (không có biến môi trường riêng), mượn client vừa tạo.
    const workupConfig = loadWorkupConfig({ WORKUP_MQTT_URL: url, WORKUP_MQTT_USERNAME: username, WORKUP_MQTT_PASSWORD: password, WORKUP_TOPIC_PREFIX: this.prefix });
    this.workupClient = new WorkupMqttClient(workupConfig, this.client);
    this.workupIot = new IoTConnector(this.workupClient);
    for (const setup of this.workupSetups.splice(0)) setup(this.workupIot);
    this.client.on('message', (topic, payload, packet) => {
      const text = payload.toString();
      const meta: MqttMeta = { retain: !!packet?.retain };
      for (const handler of this.handlers) {
        Promise.resolve(handler(topic, text, meta)).catch((error) => this.logger.error(`Lỗi xử lý MQTT [${topic}]: ${(error as Error).message}`));
      }
    });
  }

  async onModuleDestroy() {
    await this.workupClient?.close().catch(() => undefined); // chỉ gỡ listener của SDK; client dùng chung đóng ở dưới
    if (this.client) await this.client.endAsync(true).catch(() => undefined);
  }

  /** Chỉ resolve khi broker xác nhận đã nhận (PUBACK). Ném lỗi nếu chưa kết nối hoặc broker không phản hồi trong 5 giây. */
  async publish(topic: string, message: unknown): Promise<void> {
    await this.guarded(() => this.workupClient!.publish(topic, message, { qos: 1 }));
  }

  /** Phát lệnh điều khiển qua Workup IoTConnector (`{prefix}/devices/{code}/control`, QoS 1; SDK thêm trường `sentAt`). */
  async publishControl(deviceCode: string, payload: Record<string, unknown>): Promise<void> {
    await this.guarded(() => this.workupIot!.controlDevice(deviceCode, payload));
  }

  /** Bảo vệ chung cho mọi publish qua SDK: phải đang kết nối và broker phải PUBACK trong 5 giây. */
  private async guarded(send: () => Promise<void>): Promise<void> {
    if (!this.client || !this.connected || !this.workupIot) throw new Error('MQTT broker chưa kết nối');
    let timer: NodeJS.Timeout | undefined;
    const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('Broker không xác nhận (timeout)')), 5000); timer.unref(); });
    try {
      await Promise.race([send(), timeout]);
    } finally {
      if (timer) clearTimeout(timer);
    }
  }
}
