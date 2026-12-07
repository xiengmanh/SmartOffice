// Hạ tầng test tích hợp: tạo CSDL riêng (schema CŨ của Backend gốc + dữ liệu mẫu), chạy migration thật, khởi động ứng dụng thật,
// và một MÔ PHỎNG thiết bị MQTT. Mô phỏng này KHÔNG phải ESP32 thật: nó chỉ thực thi giao thức trong SmartOffice-Mobile/docs/architecture/IOT_MQTT_CONTRACT.md.
// Không bao giờ động tới CSDL smart_office_db đang dùng.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const bcrypt = require('bcrypt');
const mqtt = require('mqtt');
const { Client } = require('pg');
const { loadEnvFile } = require('../dist/config/env');

loadEnvFile();
const ADMIN_DB = { host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 5432), user: process.env.DB_USERNAME || 'postgres', password: process.env.DB_PASSWORD };
const PASSWORD = 'Test#Passw0rd';

async function createDatabase(name) {
  const admin = new Client({ ...ADMIN_DB, database: 'postgres' });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await admin.query(`CREATE DATABASE ${name}`);
  await admin.end();
  const db = new Client({ ...ADMIN_DB, database: name });
  await db.connect();
  return db;
}
async function dropDatabase(name) {
  const admin = new Client({ ...ADMIN_DB, database: 'postgres' });
  await admin.connect();
  await admin.query(`DROP DATABASE IF EXISTS ${name} WITH (FORCE)`);
  await admin.end();
}

/** Nạp schema Backend gốc (commit de54948) + dữ liệu "cũ": thời gian lưu dạng timestamp giờ Việt Nam, status thiết bị trộn ON/OFF. */
async function seedLegacy(db) {
  await db.query(fs.readFileSync(path.join(__dirname, 'fixtures', 'legacy-schema.sql'), 'utf8'));
  const hash = await bcrypt.hash(PASSWORD, 4);
  await db.query(`INSERT INTO users (email, password_hash, full_name, role) VALUES
    ('admin@test.local', $1, 'Admin Test', 'ADMIN'), ('emp1@test.local', $1, 'Employee One', 'EMPLOYEE'), ('emp2@test.local', $1, 'Employee Two', 'EMPLOYEE'),
    ('plain@test.local', 'matkhau-dang-van-ban', 'Plain Text', 'EMPLOYEE')`, [hash]);
  await db.query(`INSERT INTO rooms (name, capacity, status) VALUES ('Room A', 8, 'AVAILABLE'), ('Room B', 4, 'AVAILABLE'), ('Room Empty', 2, 'AVAILABLE')`);
  await db.query(`INSERT INTO devices (device_code, name, type, room_id, status) VALUES
    ('LIGHT-A1', 'Light A1', 'LIGHT', 1, 'OFF'), ('LIGHT-B1', 'Light B1', 'LIGHT', 2, 'ON'), ('SENSOR-A1', 'Sensor A1', 'SENSOR', 1, 'ONLINE')`);
  // 09:00–10:00 giờ VN (UTC+7) ngày cố định xa trong tương lai, ghi như Backend cũ (timestamp không múi giờ).
  await db.query(`INSERT INTO bookings (user_id, room_id, start_time, end_time, status) VALUES (2, 1, '2031-03-01 09:00:00', '2031-03-01 10:00:00', 'CONFIRMED')`);
}

async function startApp(extraEnv = {}) {
  const overrides = {
    NODE_ENV: 'test', JWT_SECRET: crypto.randomBytes(40).toString('hex'), PORT: '0', SWAGGER_ENABLED: 'false', BCRYPT_ROUNDS: '4',
    MQTT_COMMAND_TIMEOUT_MS: '1500', MQTT_SWEEP_INTERVAL_MS: '150', DEVICE_CONTROL_POLICY: 'booking', ALLOW_SELF_REGISTRATION: 'false',
    LOGIN_MAX_ATTEMPTS: '5',
    // Broker bắt buộc đăng nhập: test dùng tài khoản riêng 'tester' (ACL chỉ test/#), không dùng tài khoản Backend thật.
    ...(process.env.MQTT_TEST_USERNAME ? { MQTT_USERNAME: process.env.MQTT_TEST_USERNAME, MQTT_PASSWORD: process.env.MQTT_TEST_PASSWORD } : {}),
    ...extraEnv,
  };
  Object.assign(process.env, overrides);
  // Nạp sau khi đặt biến môi trường.
  const { NestFactory } = require('@nestjs/core');
  const { AppModule } = require('../dist/app.module');
  const { configureApp } = require('../dist/app.setup');
  const { readEnv } = require('../dist/config/env');
  const app = await NestFactory.create(AppModule, { logger: false });
  configureApp(app, readEnv());
  await app.listen(0, '127.0.0.1');
  const base = `http://127.0.0.1:${app.getHttpServer().address().port}`;
  return { app, base };
}

function client(base) {
  async function call(method, route, { token, body, headers } = {}) {
    const response = await fetch(base + route, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}), ...headers }, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
    const text = await response.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { /* không phải JSON */ }
    return { status: response.status, body: json, text };
  }
  return {
    call,
    get: (route, token) => call('GET', route, { token }),
    post: (route, body, token) => call('POST', route, { token, body }),
    patch: (route, body, token) => call('PATCH', route, { token, body }),
    del: (route, token) => call('DELETE', route, { token }),
    async login(email, password = PASSWORD) {
      const r = await call('POST', '/auth/login', { body: { email, password } });
      return r.status === 201 ? r.body.access_token : null;
    },
  };
}

/** MÔ PHỎNG thiết bị MQTT. mode: 'ack' (xác nhận đúng) | 'silent' (không phản hồi) | 'wrong' (báo trạng thái ngược lệnh). */
async function simulateDevice(prefix, { url = 'mqtt://127.0.0.1:1883' } = {}) {
  const auth = process.env.MQTT_TEST_USERNAME ? { username: process.env.MQTT_TEST_USERNAME, password: process.env.MQTT_TEST_PASSWORD } : {};
  const sim = { mode: 'ack', received: [], client: mqtt.connect(url, { reconnectPeriod: 0, ...auth }) };
  await new Promise((resolve, reject) => { sim.client.once('connect', resolve); sim.client.once('error', reject); });
  await sim.client.subscribeAsync(`${prefix}/devices/+/control`, { qos: 1 });
  sim.client.on('message', (topic, payload) => {
    const code = topic.slice(prefix.length + 1).split('/')[1];
    const msg = JSON.parse(payload.toString());
    sim.received.push({ code, ...msg });
    if (sim.mode === 'silent') return;
    const state = sim.mode === 'wrong' ? (msg.status === 'ON' ? 'OFF' : 'ON') : msg.status;
    // Báo lại cài đặt nhận được (AC: temperature, FAN: speed). 'wrong-setting': báo nhiệt độ/tốc độ khác lệnh. 'no-setting': không báo cài đặt.
    const settings = {};
    if (msg.temperature !== undefined && sim.mode !== 'no-setting') settings.temperature = sim.mode === 'wrong-setting' ? (msg.temperature === 30 ? 29 : msg.temperature + 1) : msg.temperature;
    if (msg.speed !== undefined && sim.mode !== 'no-setting') settings.speed = sim.mode === 'wrong-setting' ? (msg.speed === 'HIGH' ? 'LOW' : 'HIGH') : msg.speed;
    sim.client.publish(`${prefix}/devices/${code}/state`, JSON.stringify({ state, ...settings, commandId: msg.commandId, online: true, timestamp: new Date().toISOString() }), { qos: 1 });
  });
  sim.publish = (topic, message) => sim.client.publishAsync(`${prefix}/${topic}`, typeof message === 'string' ? message : JSON.stringify(message), { qos: 1 });
  sim.close = () => sim.client.endAsync(true);
  return sim;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function waitFor(fn, { timeout = 4000, step = 50 } = {}) {
  const end = Date.now() + timeout;
  for (;;) {
    const value = await fn();
    if (value) return value;
    if (Date.now() > end) return value;
    await sleep(step);
  }
}
const iso = (offsetMs) => new Date(Date.now() + offsetMs).toISOString();
const HOUR = 3600 * 1000;

module.exports = { ADMIN_DB, PASSWORD, createDatabase, dropDatabase, seedLegacy, startApp, client, simulateDevice, sleep, waitFor, iso, HOUR };
