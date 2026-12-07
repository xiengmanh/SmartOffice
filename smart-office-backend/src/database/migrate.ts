import * as fs from 'fs';
import * as path from 'path';
import { Client } from 'pg';

export interface MigrationDb {
  host: string;
  port: number;
  username: string;
  password: string;
  database: string;
}

const MIGRATIONS_DIR = path.resolve(__dirname, '..', '..', 'migrations');

/**
 * Chạy các file migrations/*.sql theo thứ tự tên, mỗi file một transaction, ghi vào schema_migrations.
 * Dùng advisory lock để hai tiến trình không chạy song song. Trả về danh sách file vừa áp dụng.
 */
export async function runMigrations(db: MigrationDb, log: (message: string) => void = () => undefined): Promise<string[]> {
  const client = new Client({ host: db.host, port: db.port, user: db.username, password: db.password, database: db.database });
  await client.connect();
  const applied: string[] = [];
  try {
    await client.query('SELECT pg_advisory_lock(727001)');
    await client.query('CREATE TABLE IF NOT EXISTS schema_migrations (name varchar(200) PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const done = new Set((await client.query('SELECT name FROM schema_migrations')).rows.map((row: { name: string }) => row.name));
    const files = fs.existsSync(MIGRATIONS_DIR) ? fs.readdirSync(MIGRATIONS_DIR).filter((file) => file.endsWith('.sql') && !file.endsWith('.down.sql')).sort() : [];
    const tableExists = (await client.query("SELECT to_regclass('public.users') AS t")).rows[0].t;
    for (const file of files) {
      if (done.has(file)) continue;
      // Cơ sở dữ liệu trống (môi trường mới): TypeORM chưa tạo bảng nên bỏ qua migration chuyển đổi; schema do DB_SYNCHRONIZE hoặc baseline tạo.
      if (!tableExists) {
        log(`Bỏ qua ${file}: cơ sở dữ liệu chưa có bảng (dùng DB_SYNCHRONIZE=true cho lần khởi tạo đầu, rồi chạy lại).`);
        continue;
      }
      const sql = fs.readFileSync(path.join(MIGRATIONS_DIR, file), 'utf8').split('{{LEGACY_TZ}}').join(process.env.MIGRATION_LEGACY_TZ ?? 'Asia/Ho_Chi_Minh');
      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        await client.query('COMMIT');
        applied.push(file);
        log(`Đã áp dụng migration ${file}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw new Error(`Migration ${file} lỗi (đã rollback, dữ liệu giữ nguyên): ${(error as Error).message}`);
      }
    }
  } finally {
    await client.query('SELECT pg_advisory_unlock(727001)').catch(() => undefined);
    await client.end();
  }
  return applied;
}
