import * as fs from 'fs';
import * as path from 'path';

/**
 * Nạp file .env (nếu có) vào process.env mà không cần thêm thư viện.
 * Biến môi trường thật của tiến trình luôn được ưu tiên hơn file.
 */
export function loadEnvFile(file = path.resolve(process.cwd(), '.env')): void {
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    if (line.trim().startsWith('#')) continue;
    const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!match) continue;
    let value = match[2];
    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }
    if (process.env[match[1]] === undefined) process.env[match[1]] = value;
  }
}

const bool = (value: string | undefined, fallback: boolean) =>
  value === undefined || value === '' ? fallback : ['1', 'true', 'yes', 'on'].includes(value.toLowerCase());
const int = (value: string | undefined, fallback: number) => {
  const parsed = Number(value);
  return value !== undefined && value !== '' && Number.isFinite(parsed) ? parsed : fallback;
};

export interface AppEnv {
  nodeEnv: string;
  host: string;
  port: number;
  db: { host: string; port: number; username: string; password: string; database: string; synchronize: boolean; migrateOnStart: boolean };
  jwt: { secret: string; expiresIn: string };
  mqtt: { url: string; username?: string; password?: string; topicPrefix: string; enabled: boolean; commandTimeoutMs: number; sweepIntervalMs: number };
  cors: { origins: string[]; allowPrivateNetwork: boolean };
  security: { allowSelfRegistration: boolean; loginMaxAttempts: number; loginWindowMs: number; bcryptRounds: number };
  /** presenceTtlMs: bằng chứng "online" (heartbeat/availability/state) quá hạn này → kết nối UNKNOWN (không còn coi là ONLINE). */
  devices: { controlPolicy: 'booking' | 'any'; bookingLeadMinutes: number; rfidAutomation: boolean; presenceTtlMs: number };
  /** Cảm biến môi trường: lấy mẫu lịch sử, thời gian lưu, ngưỡng coi là dữ liệu cũ. */
  environment: { historyIntervalMs: number; retentionDays: number; staleMs: number };
  bootstrapAdmin: { email?: string; password?: string; fullName: string };
  swaggerEnabled: boolean;
}

/** Đọc cấu hình tại thời điểm gọi (để test đổi biến môi trường được). Thiếu bí mật bắt buộc thì dừng ngay. */
export function readEnv(): AppEnv {
  const e = process.env;
  const secret = e.JWT_SECRET ?? '';
  const weak = ['SMART_OFFICE_SECRET_KEY_2026', 'changeme', 'secret'];
  if (secret.length < 32 || weak.includes(secret)) {
    throw new Error('JWT_SECRET chưa được cấu hình hoặc quá yếu (cần tối thiểu 32 ký tự ngẫu nhiên). Xem .env.example.');
  }
  if (!e.DB_PASSWORD) throw new Error('DB_PASSWORD chưa được cấu hình. Xem .env.example.');
  return {
    nodeEnv: e.NODE_ENV ?? 'development',
    host: e.HOST ?? '0.0.0.0',
    port: int(e.PORT, 3000),
    db: {
      host: e.DB_HOST ?? '127.0.0.1',
      port: int(e.DB_PORT, 5432),
      username: e.DB_USERNAME ?? 'postgres',
      password: e.DB_PASSWORD,
      database: e.DB_NAME ?? 'smart_office_db',
      synchronize: bool(e.DB_SYNCHRONIZE, false),
      migrateOnStart: bool(e.DB_MIGRATE_ON_START, true),
    },
    jwt: { secret, expiresIn: e.JWT_EXPIRES_IN ?? '12h' },
    mqtt: {
      url: e.MQTT_URL ?? 'mqtt://127.0.0.1:1883',
      username: e.MQTT_USERNAME || undefined,
      password: e.MQTT_PASSWORD || undefined,
      topicPrefix: (e.MQTT_TOPIC_PREFIX ?? 'office').replace(/\/+$/, ''),
      enabled: bool(e.MQTT_ENABLED, true),
      commandTimeoutMs: int(e.MQTT_COMMAND_TIMEOUT_MS, 15000),
      sweepIntervalMs: int(e.MQTT_SWEEP_INTERVAL_MS, 2000),
    },
    cors: {
      origins: (e.CORS_ORIGINS ?? '').split(',').map((item) => item.trim()).filter(Boolean),
      allowPrivateNetwork: bool(e.CORS_ALLOW_PRIVATE_NETWORK, (e.NODE_ENV ?? 'development') !== 'production'),
    },
    security: {
      allowSelfRegistration: bool(e.ALLOW_SELF_REGISTRATION, false),
      loginMaxAttempts: int(e.LOGIN_MAX_ATTEMPTS, 8),
      loginWindowMs: int(e.LOGIN_WINDOW_MS, 15 * 60 * 1000),
      bcryptRounds: int(e.BCRYPT_ROUNDS, 10),
    },
    devices: {
      controlPolicy: e.DEVICE_CONTROL_POLICY === 'any' ? 'any' : 'booking',
      bookingLeadMinutes: int(e.DEVICE_BOOKING_LEAD_MINUTES, 10),
      rfidAutomation: bool(e.RFID_AUTOMATION_ENABLED, true),
      // Heartbeat firmware 30 s (thời gian mô phỏng; Wokwi có lúc chỉ chạy ~30% tốc độ thật) → mặc định 150 s.
      presenceTtlMs: int(e.DEVICE_PRESENCE_TTL_MS, 150_000),
    },
    environment: {
      historyIntervalMs: int(e.ENV_HISTORY_INTERVAL_MS, 60_000),
      retentionDays: int(e.ENV_RETENTION_DAYS, 7),
      staleMs: int(e.ENV_STALE_MS, 30_000),
    },
    bootstrapAdmin: { email: e.BOOTSTRAP_ADMIN_EMAIL || undefined, password: e.BOOTSTRAP_ADMIN_PASSWORD || undefined, fullName: e.BOOTSTRAP_ADMIN_NAME ?? 'Quản trị Smart Office' },
    swaggerEnabled: bool(e.SWAGGER_ENABLED, true),
  };
}

export const ENV = 'APP_ENV';
