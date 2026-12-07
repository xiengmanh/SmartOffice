#!/usr/bin/env node
// Chụp "dấu vân tay" dữ liệu (đếm bản ghi + hash từng dòng) để so sánh TRƯỚC/SAU migration.
//   node scripts/snapshot.js <file-ra.json>          (dùng DB_* từ .env hoặc biến môi trường)
//   node scripts/snapshot.js --compare a.json b.json (kết thúc mã 1 nếu dữ liệu gốc bị thay đổi)
// Cột thời gian được quy về cùng một biểu diễn giờ Asia/Ho_Chi_Minh (timestamp cũ coi là giờ cục bộ; timestamptz đổi sang giờ đó),
// nên đổi kiểu cột không làm sai lệch so sánh. Không in mật khẩu: password_hash chỉ tham gia hash.
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { Client } = require('pg');
const TZ = process.env.MIGRATION_LEGACY_TZ || 'Asia/Ho_Chi_Minh';

function loadEnv() {
  const file = path.resolve(__dirname, '..', '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
// Cột gốc cần bảo toàn (tồn tại ở Backend của Kiệt). Cột thêm mới KHÔNG tham gia so sánh.
const TABLES = {
  users: ['id', 'email', 'password_hash', 'full_name', 'role', 'rfid_card_id', 'created_at'],
  rooms: ['id', 'name', 'capacity', 'status'],
  devices: ['id', 'device_code', 'name', 'type', 'room_id'],
  bookings: ['id', 'user_id', 'room_id', 'desk_id', 'start_time', 'end_time', 'status', 'created_at'],
  desks: ['id', 'desk_code', 'status'],
};

async function snapshot(out) {
  loadEnv();
  const c = new Client({ host: process.env.DB_HOST || '127.0.0.1', port: Number(process.env.DB_PORT || 5432), user: process.env.DB_USERNAME || 'postgres', password: process.env.DB_PASSWORD, database: process.env.DB_NAME || 'smart_office_db' });
  await c.connect();
  const result = { takenAt: new Date().toISOString(), tables: {} };
  for (const [table, columns] of Object.entries(TABLES)) {
    const types = Object.fromEntries((await c.query('SELECT column_name, data_type FROM information_schema.columns WHERE table_name=$1', [table])).rows.map(r => [r.column_name, r.data_type]));
    const exprs = columns.map(col => types[col] === 'timestamp without time zone' ? `to_char(${col}, 'YYYY-MM-DD HH24:MI:SS.US')`
      : types[col] === 'timestamp with time zone' ? `to_char(${col} AT TIME ZONE '${TZ}', 'YYYY-MM-DD HH24:MI:SS.US')` : `${col}::text`);
    const rows = (await c.query(`SELECT id, concat_ws('|', ${exprs.join(', ')}) AS row FROM ${table} ORDER BY id`)).rows;
    result.tables[table] = { count: rows.length, rows: Object.fromEntries(rows.map(r => [r.id, crypto.createHash('sha256').update(r.row).digest('hex').slice(0, 16)])) };
  }
  await c.end();
  fs.writeFileSync(out, JSON.stringify(result, null, 2));
  console.log(`Snapshot -> ${out}: ` + Object.entries(result.tables).map(([t, v]) => `${t}=${v.count}`).join(', '));
}

function compare(a, b) {
  const A = JSON.parse(fs.readFileSync(a, 'utf8')); const B = JSON.parse(fs.readFileSync(b, 'utf8'));
  let bad = 0;
  for (const table of Object.keys(A.tables)) {
    const before = A.tables[table]; const after = B.tables[table];
    const lost = Object.keys(before.rows).filter(id => !(id in after.rows));
    const changed = Object.keys(before.rows).filter(id => id in after.rows && before.rows[id] !== after.rows[id]);
    const added = Object.keys(after.rows).filter(id => !(id in before.rows));
    const ok = !lost.length && !changed.length;
    if (!ok) bad++;
    console.log(`${ok ? 'OK  ' : 'FAIL'} ${table}: trước=${before.count} sau=${after.count} mất=[${lost}] đổi=[${changed}] mới=[${added}]`);
  }
  process.exit(bad ? 1 : 0);
}

const args = process.argv.slice(2);
if (args[0] === '--compare') compare(args[1], args[2]); else snapshot(args[0] || 'snapshot.json').catch(e => { console.error(e.message); process.exit(1); });
