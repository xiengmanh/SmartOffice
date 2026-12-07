const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const h = require('./helpers');
const { runMigrations } = require('../dist/database/migrate');

const DB = 'smart_office_test_api';
const PREFIX = `test/officetest_${process.pid}`;
let db, ctx, api, sim;
let admin, emp1, emp2;

const hasKey = (value, key) => JSON.stringify(value).toLowerCase().includes(key.toLowerCase());

describe('API Smart Office', () => {
before(async () => {
  db = await h.createDatabase(DB);
  await h.seedLegacy(db);
  Object.assign(process.env, { DB_NAME: DB, MQTT_TOPIC_PREFIX: PREFIX, DB_PASSWORD: process.env.DB_PASSWORD || h.ADMIN_DB.password });
  await runMigrations({ host: h.ADMIN_DB.host, port: h.ADMIN_DB.port, username: h.ADMIN_DB.user, password: h.ADMIN_DB.password, database: DB });
  ctx = await h.startApp({ DB_NAME: DB, MQTT_TOPIC_PREFIX: PREFIX });
  api = h.client(ctx.base);
  sim = await h.simulateDevice(PREFIX);
  [admin, emp1, emp2] = await Promise.all(['admin@test.local', 'emp1@test.local', 'emp2@test.local'].map((e) => api.login(e)));
});
after(async () => {
  await sim?.close();
  await ctx?.app.close();
  await db?.end();
  await h.dropDatabase(DB);
});

describe('Xác thực', () => {
  it('đăng nhập đúng trả token và user KHÔNG có passwordHash', async () => {
    const r = await api.post('/auth/login', { email: 'emp1@test.local', password: h.PASSWORD });
    assert.equal(r.status, 201);
    assert.ok(r.body.access_token);
    assert.equal(r.body.user.role, 'EMPLOYEE');
    assert.equal(hasKey(r.body, 'passwordHash'), false);
    assert.equal(hasKey(r.body, 'password_hash'), false);
  });
  it('email không phân biệt hoa/thường', async () => {
    assert.ok(await api.login('EMP1@Test.Local'));
  });
  it('sai mật khẩu / email lạ → 401 cùng thông điệp', async () => {
    const a = await api.post('/auth/login', { email: 'emp1@test.local', password: 'sai-mat-khau' });
    const b = await api.post('/auth/login', { email: 'khong-co@test.local', password: 'sai-mat-khau' });
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.equal(a.body.message, b.body.message);
  });
  it('mật khẩu lưu dạng văn bản thường KHÔNG đăng nhập được', async () => {
    const r = await api.post('/auth/login', { email: 'plain@test.local', password: 'matkhau-dang-van-ban' });
    assert.equal(r.status, 401);
  });
  it('thiếu trường → 400', async () => {
    assert.equal((await api.post('/auth/login', { email: 'x' })).status, 400);
  });
  it('tự đăng ký bị tắt → 403 và không tạo tài khoản', async () => {
    const r = await api.post('/auth/register', { email: 'new@test.local', password: 'Abcdefg1!', fullName: 'New', role: 'ADMIN' });
    assert.equal(r.status, 403);
    assert.equal((await db.query("SELECT 1 FROM users WHERE email='new@test.local'")).rowCount, 0);
  });
  it('mọi endpoint bảo vệ trả 401 khi không có token', async () => {
    for (const [method, route] of [['GET', '/users'], ['POST', '/users'], ['GET', '/rooms'], ['POST', '/rooms'], ['GET', '/devices'], ['POST', '/devices'], ['PATCH', '/devices/1/control'],
      ['GET', '/bookings'], ['POST', '/bookings'], ['GET', '/desks'], ['PATCH', '/desks/1/status'], ['GET', '/auth/me']]) {
      const r = await api.call(method, route, { body: method === 'GET' ? undefined : {} });
      assert.equal(r.status, 401, `${method} ${route}`);
    }
  });
  it('token hết hạn / sai chữ ký → 401', async () => {
    const secret = process.env.JWT_SECRET;
    const expired = jwt.sign({ sub: 2, email: 'emp1@test.local', role: 'EMPLOYEE' }, secret, { expiresIn: -10 });
    const forged = jwt.sign({ sub: 1, email: 'admin@test.local', role: 'ADMIN' }, 'khoa-gia-mao-khong-dung-duoc-0123456789');
    assert.equal((await api.get('/rooms', expired)).status, 401);
    assert.equal((await api.get('/users', forged)).status, 401);
  });
  it('token do chính hệ thống ký nhưng claim role=ADMIN cho EMPLOYEE vẫn bị 403 (role lấy từ DB)', async () => {
    const forgedRole = jwt.sign({ sub: 2, email: 'emp1@test.local', role: 'ADMIN' }, process.env.JWT_SECRET, { expiresIn: 60 });
    assert.equal((await api.get('/users', forgedRole)).status, 403);
  });
  it('/auth/me trả thông tin của chính mình, không lộ hash', async () => {
    const r = await api.get('/auth/me', emp1);
    assert.equal(r.status, 200);
    assert.equal(r.body.email, 'emp1@test.local');
    assert.equal(hasKey(r.body, 'hash'), false);
  });
  it('giới hạn đăng nhập sai: quá ngưỡng → 429', async () => {
    let last;
    for (let i = 0; i < 7; i++) last = await api.post('/auth/login', { email: 'throttle@test.local', password: 'x-sai-mat-khau' });
    assert.equal(last.status, 429);
  });
});

describe('Phân quyền Admin / Employee', () => {
  it('Employee không gọi được API quản trị', async () => {
    for (const [method, route, body] of [['GET', '/users'], ['GET', '/users/1'], ['POST', '/users', { email: 'a@b.co', password: 'Abcdefg1!', fullName: 'Abc', role: 'ADMIN' }],
      ['PATCH', '/users/3', { role: 'ADMIN' }], ['PATCH', '/users/3/lock', { locked: true }], ['DELETE', '/users/3'],
      ['POST', '/rooms', { name: 'X room', capacity: 3 }], ['PATCH', '/rooms/1', { capacity: 99 }], ['DELETE', '/rooms/3'],
      ['POST', '/devices', { deviceCode: 'LIGHT-HACK', name: 'Hack', type: 'LIGHT' }], ['PATCH', '/devices/1', { name: 'Hack' }], ['DELETE', '/devices/1'],
      ['POST', '/desks', { deskCode: 'D-HACK' }]]) {
      const r = await api.call(method, route, { token: emp1, body });
      assert.equal(r.status, 403, `${method} ${route}`);
    }
    // và dữ liệu không bị đổi
    assert.equal((await db.query("SELECT role FROM users WHERE id=3")).rows[0].role, 'EMPLOYEE');
    assert.equal((await db.query("SELECT count(*)::int AS n FROM rooms")).rows[0].n, 3);
  });
  it('Employee không tự nâng quyền: PATCH /auth/me chỉ nhận fullName', async () => {
    const r = await api.patch('/auth/me', { fullName: 'Employee One Renamed', role: 'ADMIN' }, emp1);
    assert.equal(r.status, 200);
    assert.equal(r.body.role, 'EMPLOYEE');
    assert.equal((await db.query("SELECT role FROM users WHERE id=2")).rows[0].role, 'EMPLOYEE');
  });
  it('Employee đọc được phòng và thiết bị (dữ liệu chung)', async () => {
    assert.equal((await api.get('/rooms', emp1)).status, 200);
    assert.equal((await api.get('/devices', emp1)).status, 200);
    assert.equal((await api.get('/rooms/1', emp1)).body.name, 'Room A');
  });
  it('Admin hạ vai trò có hiệu lực NGAY với token cũ', async () => {
    const created = await api.post('/users', { email: 'temp.admin@test.local', password: 'Abcdefg1!', fullName: 'Temp Admin', role: 'ADMIN' }, admin);
    assert.equal(created.status, 201);
    const tempToken = await api.login('temp.admin@test.local', 'Abcdefg1!');
    assert.equal((await api.get('/users', tempToken)).status, 200);
    assert.equal((await api.patch(`/users/${created.body.id}`, { role: 'EMPLOYEE' }, admin)).status, 200);
    assert.equal((await api.get('/users', tempToken)).status, 403);
    assert.equal((await api.del(`/users/${created.body.id}`, admin)).status, 200);
    assert.equal((await api.get('/rooms', tempToken)).status, 401, 'tài khoản đã xóa → token vô hiệu');
  });
});

describe('Quản lý người dùng', () => {
  let id;
  it('danh sách không chứa passwordHash/rfid', async () => {
    const r = await api.get('/users', admin);
    assert.equal(r.status, 200);
    assert.ok(r.body.length >= 4);
    assert.equal(hasKey(r.body, 'hash'), false);
    assert.equal(hasKey(r.body, 'rfid'), false);
  });
  it('tạo tài khoản: hợp lệ → 201, lưu bcrypt', async () => {
    const r = await api.post('/users', { email: 'Crud@Test.Local', password: 'Abcdefg1!', fullName: '  Crud User  ' }, admin);
    assert.equal(r.status, 201);
    id = r.body.id;
    assert.equal(r.body.email, 'crud@test.local');
    assert.equal(r.body.role, 'EMPLOYEE');
    assert.match((await db.query('SELECT password_hash FROM users WHERE id=$1', [id])).rows[0].password_hash, /^\$2[aby]\$/);
  });
  it('validation: email xấu / mật khẩu ngắn / role lạ / trùng email', async () => {
    assert.equal((await api.post('/users', { email: 'khong-phai-email', password: 'Abcdefg1!', fullName: 'Abc' }, admin)).status, 400);
    assert.equal((await api.post('/users', { email: 'v1@test.local', password: '123', fullName: 'Abc' }, admin)).status, 400);
    assert.equal((await api.post('/users', { email: 'v2@test.local', password: 'Abcdefg1!', fullName: 'Abc', role: 'SUPERUSER' }, admin)).status, 400);
    assert.equal((await api.post('/users', { email: 'crud@test.local', password: 'Abcdefg1!', fullName: 'Abc' }, admin)).status, 409);
  });
  it('sửa tên / email / vai trò; email trùng → 409; không tồn tại → 404', async () => {
    const r = await api.patch(`/users/${id}`, { fullName: 'Crud Renamed', role: 'ADMIN' }, admin);
    assert.equal(r.status, 200);
    assert.equal(r.body.role, 'ADMIN');
    assert.equal((await api.patch(`/users/${id}`, { email: 'emp1@test.local' }, admin)).status, 409);
    assert.equal((await api.patch('/users/99999', { fullName: 'Nobody' }, admin)).status, 404);
    await api.patch(`/users/${id}`, { role: 'EMPLOYEE' }, admin);
  });
  it('khóa → đăng nhập bị từ chối (403) và token cũ mất hiệu lực; mở khóa → đăng nhập lại', async () => {
    const token = await api.login('crud@test.local', 'Abcdefg1!');
    assert.equal((await api.patch(`/users/${id}/lock`, { locked: true }, admin)).body.locked, true);
    const r = await api.post('/auth/login', { email: 'crud@test.local', password: 'Abcdefg1!' });
    assert.equal(r.status, 403);
    assert.equal(r.body.error.code, 'ACCOUNT_LOCKED');
    assert.equal((await api.get('/rooms', token)).status, 401);
    assert.equal((await api.patch(`/users/${id}/lock`, { locked: false }, admin)).body.locked, false);
    assert.ok(await api.login('crud@test.local', 'Abcdefg1!'));
  });
  it('Admin không tự khóa / tự hạ quyền / tự xóa; không xóa-khóa-hạ quyền admin cuối cùng', async () => {
    assert.equal((await api.patch('/users/1/lock', { locked: true }, admin)).status, 409);
    assert.equal((await api.patch('/users/1', { role: 'EMPLOYEE' }, admin)).status, 409);
    assert.equal((await api.del('/users/1', admin)).status, 409);
    // thêm admin thứ hai rồi để admin thứ hai thử xóa/khóa admin duy nhất còn lại sau khi admin 1 bị khóa trực tiếp trong DB
    const second = await api.post('/users', { email: 'admin2@test.local', password: 'Abcdefg1!', fullName: 'Admin Two', role: 'ADMIN' }, admin);
    const t2 = await api.login('admin2@test.local', 'Abcdefg1!');
    await db.query('UPDATE users SET is_locked = true WHERE id = 1');
    const r = await api.patch(`/users/${second.body.id}`, { role: 'EMPLOYEE' }, t2);
    assert.equal(r.status, 409, 'tự hạ quyền admin duy nhất');
    await db.query('UPDATE users SET is_locked = false WHERE id = 1');
    assert.equal((await api.del(`/users/${second.body.id}`, admin)).status, 200);
  });
  it('xóa người dùng còn lịch đặt → 409 (giữ dữ liệu); không có lịch → xóa được', async () => {
    assert.equal((await api.del('/users/2', admin)).status, 409);
    assert.equal((await db.query('SELECT 1 FROM users WHERE id=2')).rowCount, 1);
    assert.equal((await api.del(`/users/${id}`, admin)).status, 200);
    assert.equal((await api.get(`/users/${id}`, admin)).status, 404);
  });
  it('đổi mật khẩu: sai mật khẩu hiện tại → 400; đúng → đăng nhập bằng mật khẩu mới', async () => {
    const u = await api.post('/users', { email: 'pw@test.local', password: 'Abcdefg1!', fullName: 'Pw User' }, admin);
    const token = await api.login('pw@test.local', 'Abcdefg1!');
    assert.equal((await api.post('/auth/change-password', { currentPassword: 'sai', newPassword: 'Newpass123!' }, token)).status, 400);
    assert.equal((await api.post('/auth/change-password', { currentPassword: 'Abcdefg1!', newPassword: 'short' }, token)).status, 400);
    assert.equal((await api.post('/auth/change-password', { currentPassword: 'Abcdefg1!', newPassword: 'Newpass123!' }, token)).status, 200);
    assert.equal(await api.login('pw@test.local', 'Abcdefg1!'), null);
    assert.ok(await api.login('pw@test.local', 'Newpass123!'));
    await api.del(`/users/${u.body.id}`, admin);
  });
});

describe('Quản lý phòng', () => {
  let roomId;
  it('Admin tạo / sửa / xóa phòng', async () => {
    const r = await api.post('/rooms', { name: '  Room New  ', capacity: 6 }, admin);
    assert.equal(r.status, 201);
    roomId = r.body.id;
    assert.equal(r.body.name, 'Room New');
    assert.equal(r.body.status, 'AVAILABLE');
    assert.equal((await api.patch(`/rooms/${roomId}`, { capacity: 10, status: 'BUSY' }, admin)).body.status, 'BUSY');
    assert.equal((await api.del(`/rooms/${roomId}`, admin)).status, 200);
    assert.equal((await api.get(`/rooms/${roomId}`, admin)).status, 404);
  });
  it('validation: sức chứa 0 / chữ / thiếu tên / status lạ; trùng tên không phân biệt hoa thường → 409', async () => {
    assert.equal((await api.post('/rooms', { name: 'Zero', capacity: 0 }, admin)).status, 400);
    assert.equal((await api.post('/rooms', { name: 'Letters', capacity: 'nhieu' }, admin)).status, 400);
    assert.equal((await api.post('/rooms', { capacity: 3 }, admin)).status, 400);
    assert.equal((await api.post('/rooms', { name: 'Odd', capacity: 3, status: 'WEIRD' }, admin)).status, 400);
    assert.equal((await api.post('/rooms', { name: 'room a', capacity: 3 }, admin)).status, 409);
  });
  it('không xóa phòng còn thiết bị hoặc còn lịch → 409 và dữ liệu giữ nguyên', async () => {
    assert.equal((await api.del('/rooms/1', admin)).status, 409);
    assert.equal((await api.del('/rooms/2', admin)).status, 409);
    assert.equal((await db.query('SELECT count(*)::int AS n FROM devices WHERE room_id=1')).rows[0].n, 2);
  });
  it('id không hợp lệ → 400, không tồn tại → 404', async () => {
    assert.equal((await api.get('/rooms/abc', admin)).status, 400);
    assert.equal((await api.get('/rooms/99999', admin)).status, 404);
  });
});

describe('Quản lý thiết bị', () => {
  let deviceId;
  it('Admin tạo thiết bị: mã chuẩn hóa chữ hoa, trùng mã → 409, loại lạ → 400, phòng lạ → 404', async () => {
    const r = await api.post('/devices', { deviceCode: 'light-new01', name: 'Light New', type: 'light', roomId: 3 }, admin);
    assert.equal(r.status, 201);
    assert.equal(r.body.deviceCode, 'LIGHT-NEW01');
    assert.equal(r.body.reportedState, null);
    assert.equal(r.body.desiredState, null);
    deviceId = r.body.id;
    assert.equal((await api.post('/devices', { deviceCode: 'LIGHT-NEW01', name: 'Dup', type: 'LIGHT' }, admin)).status, 409);
    assert.equal((await api.post('/devices', { deviceCode: 'LIGHT-NEW02', name: 'Bad type', type: 'TOASTER' }, admin)).status, 400);
    assert.equal((await api.post('/devices', { deviceCode: 'LIGHT-NEW03', name: 'No room', type: 'LIGHT', roomId: 9999 }, admin)).status, 404);
    assert.equal((await api.post('/devices', { deviceCode: 'x', name: 'Short', type: 'LIGHT' }, admin)).status, 400);
  });
  it('sửa tên, gán phòng khác, bỏ gán (roomId=null); lọc theo phòng', async () => {
    assert.equal((await api.patch(`/devices/${deviceId}`, { name: 'Light Renamed', roomId: 1 }, admin)).body.roomId, 1);
    assert.ok((await api.get('/devices?roomId=1', emp1)).body.some((d) => d.id === deviceId));
    assert.equal((await api.patch(`/devices/${deviceId}`, { roomId: null }, admin)).body.roomId, null);
    assert.equal((await api.patch(`/devices/${deviceId}`, { roomId: 9999 }, admin)).status, 404);
  });
  it('xóa thiết bị; thiết bị không tồn tại → 404', async () => {
    assert.equal((await api.del(`/devices/${deviceId}`, admin)).status, 200);
    assert.equal((await api.get(`/devices/${deviceId}`, admin)).status, 404);
  });
});

describe('Lịch đặt phòng', () => {
  const BASE = Date.now(); // cố định để các khung giờ liền kề không bị lệch vài mili giây
  const slot = (startH, endH) => ({ startTime: new Date(BASE + startH * h.HOUR).toISOString(), endTime: new Date(BASE + endH * h.HOUR).toISOString() });
  let mine;
  it('Employee tạo lịch: userId lấy từ JWT, bỏ qua userId giả mạo', async () => {
    const r = await api.post('/bookings', { userId: 3, roomId: 2, ...slot(24, 25), title: 'Hop nhom', attendeeCount: 3 }, emp1);
    assert.equal(r.status, 201);
    assert.equal(r.body.userId, 2, 'phải là emp1, không phải 3');
    assert.equal(r.body.roomName, 'Room B');
    assert.equal(r.body.title, 'Hop nhom');
    mine = r.body;
  });
  it('Employee chỉ thấy lịch của mình; Admin thấy tất cả', async () => {
    await api.post('/bookings', { roomId: 3, ...slot(30, 31) }, emp2);
    const own = await api.get('/bookings', emp1);
    assert.ok(own.body.length >= 2);
    assert.ok(own.body.every((b) => b.userId === 2));
    assert.ok(own.body.every((b) => b.userId !== 3));
    const all = await api.get('/bookings', admin);
    assert.ok(all.body.some((b) => b.userId === 3) && all.body.some((b) => b.userId === 2));
    assert.ok(all.body.every((b) => typeof b.userName === 'string'));
    // Employee cố lọc theo người khác vẫn chỉ thấy lịch của mình
    assert.ok((await api.get('/bookings?userId=3', emp1)).body.every((b) => b.userId === 2));
    assert.ok((await api.get('/bookings/me', admin)).body.every((b) => b.userId === 1));
  });
  it('không truy cập / sửa / hủy lịch của người khác → 404', async () => {
    const others = (await api.get('/bookings', admin)).body.find((b) => b.userId === 3);
    assert.equal((await api.get(`/bookings/${others.id}`, emp1)).status, 404);
    assert.equal((await api.patch(`/bookings/${others.id}`, { title: 'hack' }, emp1)).status, 404);
    assert.equal((await api.del(`/bookings/${others.id}`, emp1)).status, 404);
    assert.equal((await api.get(`/bookings/${others.id}`, admin)).status, 200);
  });
  it('Admin đặt hộ người khác (userId có hiệu lực với ADMIN)', async () => {
    const r = await api.post('/bookings', { userId: 3, roomId: 3, ...slot(50, 51) }, admin);
    assert.equal(r.status, 201);
    assert.equal(r.body.userId, 3);
    assert.equal((await api.post('/bookings', { userId: 9999, roomId: 3, ...slot(60, 61) }, admin)).status, 404);
  });
  it('validation: quá khứ / kết thúc ≤ bắt đầu / thời gian lạ / quá dài / sức chứa / thiếu đối tượng / phòng lạ', async () => {
    const past = await api.post('/bookings', { roomId: 1, ...slot(-3, -2) }, emp1);
    assert.equal(past.status, 400);
    assert.equal(past.body.error.code, 'BOOKING_IN_PAST');
    assert.equal((await api.post('/bookings', { roomId: 1, ...slot(5, 4) }, emp1)).status, 400);
    assert.equal((await api.post('/bookings', { roomId: 1, startTime: 'abc', endTime: 'xyz' }, emp1)).status, 400);
    assert.equal((await api.post('/bookings', { roomId: 1, ...slot(100, 120) }, emp1)).status, 400);
    assert.equal((await api.post('/bookings', { roomId: 3, ...slot(70, 71), attendeeCount: 50 }, emp1)).status, 400);
    assert.equal((await api.post('/bookings', { ...slot(70, 71) }, emp1)).status, 400);
    assert.equal((await api.post('/bookings', { roomId: 1, deskId: 1, ...slot(70, 71) }, emp1)).status, 400);
    assert.equal((await api.post('/bookings', { roomId: 9999, ...slot(70, 71) }, emp1)).status, 404);
  });
  it('trùng lịch → 409 BOOKING_CONFLICT; lịch liền kề không trùng', async () => {
    const r = await api.post('/bookings', { roomId: 2, ...slot(24.5, 25.5) }, emp2);
    assert.equal(r.status, 409);
    assert.equal(r.body.error.code, 'BOOKING_CONFLICT');
    assert.equal((await api.post('/bookings', { roomId: 2, ...slot(25, 26) }, emp2)).status, 201, 'liền kề ngay sau');
    assert.equal((await api.post('/bookings', { roomId: 2, ...slot(23, 24) }, emp2)).status, 201, 'liền kề ngay trước');
  });
  it('request đồng thời cùng khung giờ: đúng 1 thành công, còn lại 409', async () => {
    const results = await Promise.all(Array.from({ length: 6 }, (_, i) => api.post('/bookings', { roomId: 1, ...slot(200, 201) }, i % 2 ? emp1 : emp2)));
    const codes = results.map((r) => r.status).sort();
    assert.deepEqual(codes, [201, 409, 409, 409, 409, 409]);
    assert.equal((await db.query("SELECT count(*)::int AS n FROM bookings WHERE room_id=1 AND status='CONFIRMED' AND start_time > now() + interval '190 hours' AND start_time < now() + interval '210 hours'")).rows[0].n, 1);
  });
  it('ràng buộc CSDL tự chặn trùng lịch kể cả khi chèn thẳng bằng SQL', async () => {
    await assert.rejects(db.query(`INSERT INTO bookings (user_id, room_id, start_time, end_time, status) VALUES (3, 2, '${mine.startTime}', '${mine.endTime}', 'CONFIRMED')`), /bookings_no_room_overlap/);
  });
  it('sửa lịch: đổi giờ OK; đổi sang khung đã có → 409; sửa lịch đã hủy → 409', async () => {
    const r = await api.patch(`/bookings/${mine.id}`, { ...slot(40, 41), title: 'Doi gio' }, emp1);
    assert.equal(r.status, 200);
    assert.equal(r.body.title, 'Doi gio');
    const clash = await api.patch(`/bookings/${mine.id}`, slot(25, 26), emp1);
    assert.equal(clash.status, 409);
  });
  it('hủy lịch: xóa mềm, giữ bản ghi; hủy lần hai → 409; khung giờ được giải phóng', async () => {
    const created = await api.post('/bookings', { roomId: 3, ...slot(80, 81) }, emp1);
    const r = await api.del(`/bookings/${created.body.id}`, emp1);
    assert.equal(r.status, 200);
    assert.equal(r.body.status, 'CANCELLED');
    assert.equal((await db.query('SELECT status FROM bookings WHERE id=$1', [created.body.id])).rows[0].status, 'CANCELLED');
    assert.equal((await api.del(`/bookings/${created.body.id}`, emp1)).status, 409);
    assert.equal((await api.patch(`/bookings/${created.body.id}`, { title: 'x' }, emp1)).status, 409);
    assert.equal((await api.post('/bookings', { roomId: 3, ...slot(80, 81) }, emp2)).status, 201);
  });
});

describe('Điều khiển thiết bị (MÔ PHỎNG MQTT, không phải ESP32 thật)', () => {
  let bookingId;
  const device = async (id, token = admin) => (await api.get(`/devices/${id}`, token)).body;
  before(() => { sim.mode = 'ack'; });

  it('Employee KHÔNG có lịch hiệu lực của phòng → 403, không có lệnh nào được phát', async () => {
    const before = sim.received.length;
    const r = await api.patch('/devices/1/control', { status: 'ON' }, emp1);
    assert.equal(r.status, 403);
    assert.equal(r.body.error.code, 'DEVICE_NOT_ALLOWED');
    await h.sleep(150);
    assert.equal(sim.received.length, before);
    assert.equal((await device(1)).desiredState, 'OFF', 'lệnh bị từ chối không đổi desired_state');
  });
  it('tạo lịch đang diễn ra cho Room A rồi Employee điều khiển được; lệnh CONFIRMED khi thiết bị báo lại', async () => {
    const booking = await api.post('/bookings', { roomId: 1, startTime: h.iso(0), endTime: h.iso(h.HOUR) }, emp1);
    assert.equal(booking.status, 201);
    bookingId = booking.body.id;
    const r = await api.patch('/devices/1/control', { status: 'ON' }, emp1);
    assert.equal(r.status, 200);
    assert.equal(r.body.command.status, 'PENDING');
    assert.equal(r.body.device.reportedState, null, 'chưa được chuyển reported chỉ vì đã gửi lệnh');
    const id = r.body.command.commandId;
    const confirmed = await h.waitFor(async () => {
      const c = (await api.get(`/devices/1/commands/${id}`, emp1)).body;
      return c.status === 'CONFIRMED' ? c : null;
    });
    assert.ok(confirmed, 'phải được xác nhận bởi thiết bị mô phỏng');
    assert.equal(confirmed.reportedState, 'ON');
    const d = await device(1);
    assert.equal(d.reportedState, 'ON');
    assert.equal(d.status, 'ON');
    assert.equal(d.online, true);
    assert.ok(d.lastSeenAt);
    const received = sim.received.find((m) => m.commandId === id);
    assert.equal(received.code, 'LIGHT-A1');
    assert.equal(received.status, 'ON');
  });
  it('Employee vẫn không điều khiển được phòng khác (không có lịch)', async () => {
    assert.equal((await api.patch('/devices/2/control', { status: 'ON' }, emp1)).status, 403);
  });
  it('Employee khác không có lịch → 403; không xem được lệnh của người khác → 404', async () => {
    assert.equal((await api.patch('/devices/1/control', { status: 'OFF' }, emp2)).status, 403);
    const own = await api.patch('/devices/1/control', { status: 'OFF' }, emp1);
    assert.equal((await api.get(`/devices/1/commands/${own.body.command.commandId}`, emp2)).status, 404);
    assert.equal((await api.get(`/devices/1/commands/${own.body.command.commandId}`, admin)).status, 200);
  });
  it('thiết bị im lặng → lệnh TIMEOUT; reported_state KHÔNG đổi', async () => {
    await h.sleep(400); // chờ ack của lệnh trước (nếu còn) trước khi lấy mốc
    sim.mode = 'silent';
    const before = (await device(1)).reportedState;
    const r = await api.patch('/devices/1/control', { status: before === 'ON' ? 'OFF' : 'ON' }, admin);
    assert.equal(r.body.command.status, 'PENDING');
    const timedOut = await h.waitFor(async () => {
      const c = (await api.get(`/devices/1/commands/${r.body.command.commandId}`, admin)).body;
      return c.status === 'TIMEOUT' ? c : null;
    }, { timeout: 6000 });
    assert.ok(timedOut, 'phải chuyển TIMEOUT');
    assert.equal(timedOut.reportedState, null);
    assert.equal((await device(1)).reportedState, before);
    sim.mode = 'ack';
  });
  it('thiết bị báo trạng thái ngược lệnh → FAILED', async () => {
    sim.mode = 'wrong';
    const r = await api.patch('/devices/1/control', { status: 'ON' }, admin);
    const failed = await h.waitFor(async () => {
      const c = (await api.get(`/devices/1/commands/${r.body.command.commandId}`, admin)).body;
      return c.status === 'FAILED' ? c : null;
    });
    assert.ok(failed);
    assert.equal(failed.reportedState, 'OFF');
    sim.mode = 'ack';
  });
  it('idempotent: gửi lại cùng commandId không phát lệnh mới; dùng lại cho lệnh khác → 409', async () => {
    const commandId = 'cmd-idem-0001';
    const first = await api.patch('/devices/1/control', { status: 'OFF', commandId }, admin);
    assert.equal(first.status, 200);
    await h.sleep(200);
    const sent = sim.received.filter((m) => m.commandId === commandId).length;
    const again = await api.patch('/devices/1/control', { status: 'OFF', commandId }, admin);
    assert.equal(again.status, 200);
    assert.equal(again.body.command.commandId, commandId);
    await h.sleep(200);
    assert.equal(sim.received.filter((m) => m.commandId === commandId).length, sent);
    assert.equal((await api.patch('/devices/1/control', { status: 'ON', commandId }, admin)).status, 409);
    assert.equal((await api.patch('/devices/2/control', { status: 'OFF', commandId }, admin)).status, 409);
  });
  it('validation lệnh: status lạ / thiếu body / commandId xấu → 400; thiết bị không tồn tại → 404; cảm biến → 400', async () => {
    assert.equal((await api.patch('/devices/1/control', { status: 'BANANA' }, admin)).status, 400);
    assert.equal((await api.call('PATCH', '/devices/1/control', { token: admin })).status, 400);
    assert.equal((await api.patch('/devices/1/control', { status: 'ON', commandId: 'x' }, admin)).status, 400);
    assert.equal((await api.patch('/devices/9999/control', { status: 'ON' }, admin)).status, 404);
    const r = await api.patch('/devices/3/control', { status: 'ON' }, admin);
    assert.equal(r.status, 400);
    assert.equal(r.body.error.code, 'NOT_CONTROLLABLE');
  });
  it('tin MQTT hỏng hoặc từ thiết bị lạ bị bỏ qua, không làm đổi dữ liệu', async () => {
    const before = await device(2);
    await sim.publish('devices/LIGHT-B1/state', 'không phải json');
    await sim.publish('devices/LIGHT-B1/state', { state: 'BANANA' });
    await sim.publish('devices/KHONG-CO/state', { state: 'ON' });
    await h.sleep(300);
    const after = await device(2);
    assert.equal(after.reportedState, before.reportedState);
    assert.equal(after.lastSeenAt, before.lastSeenAt);
  });
  it('thiết bị tự báo trạng thái (không có commandId) và availability được lưu', async () => {
    await sim.publish('devices/LIGHT-B1/availability', 'offline');
    await h.waitFor(async () => (await device(2)).online === false);
    assert.equal((await device(2)).online, false);
    await sim.publish('devices/LIGHT-B1/state', { state: 'ON', online: true });
    const d = await h.waitFor(async () => ((await device(2)).reportedState === 'ON' ? await device(2) : null));
    assert.equal(d.online, true);
  });
  it('lịch hết hiệu lực (đã hủy) → Employee mất quyền điều khiển ngay', async () => {
    assert.equal((await api.del(`/bookings/${bookingId}`, emp1)).status, 200);
    assert.equal((await api.patch('/devices/1/control', { status: 'ON' }, emp1)).status, 403);
  });
});

});
