// Broker MQTT không khả dụng: Backend không được báo gửi lệnh thành công, không đổi desired/reported state.
const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const h = require('./helpers');
const { runMigrations } = require('../dist/database/migrate');

const DB = 'smart_office_test_offline';
let db, ctx, api, admin;

describe('MQTT offline (file)', () => {
before(async () => {
  db = await h.createDatabase(DB);
  await h.seedLegacy(db);
  Object.assign(process.env, { DB_NAME: DB });
  await runMigrations({ host: h.ADMIN_DB.host, port: h.ADMIN_DB.port, username: h.ADMIN_DB.user, password: h.ADMIN_DB.password, database: DB });
  // Cổng 1 không có broker nào lắng nghe.
  ctx = await h.startApp({ DB_NAME: DB, MQTT_URL: 'mqtt://127.0.0.1:1', MQTT_TOPIC_PREFIX: `officeoff_${process.pid}` });
  api = h.client(ctx.base);
  admin = await api.login('admin@test.local');
});
after(async () => { await ctx?.app.close(); await db?.end(); await h.dropDatabase(DB); });

describe('Broker MQTT offline', () => {
  it('PATCH control → 503 MQTT_UNAVAILABLE, lệnh FAILED, desired_state/reported_state không đổi', async () => {
    const before_ = (await db.query('SELECT desired_state, reported_state FROM devices WHERE id=1')).rows[0];
    const r = await api.patch('/devices/1/control', { status: 'ON', commandId: 'cmd-offline-01' }, admin);
    assert.equal(r.status, 503);
    assert.equal(r.body.error.code, 'MQTT_UNAVAILABLE');
    const after_ = (await db.query('SELECT desired_state, reported_state FROM devices WHERE id=1')).rows[0];
    assert.deepEqual(after_, before_);
    const cmd = (await db.query("SELECT status, error FROM device_commands WHERE id='cmd-offline-01'")).rows[0];
    assert.equal(cmd.status, 'FAILED');
    assert.equal(cmd.error, 'MQTT_UNAVAILABLE');
  });
  it('API còn lại (phòng, lịch, người dùng) vẫn hoạt động bình thường', async () => {
    assert.equal((await api.get('/rooms', admin)).status, 200);
    assert.equal((await api.get('/bookings', admin)).status, 200);
    assert.equal((await api.get('/users', admin)).status, 200);
  });
});

});
