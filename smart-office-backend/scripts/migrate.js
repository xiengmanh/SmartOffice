#!/usr/bin/env node
// Chạy migration thủ công: npm run build && npm run migrate   (đọc DB_* từ .env). Nên pg_dump trước (xem SmartOffice-Mobile/docs/implementation/DATABASE_MIGRATION_REPORT.md).
const { loadEnvFile, readEnv } = require('../dist/config/env');
const { runMigrations } = require('../dist/database/migrate');

loadEnvFile();
const env = readEnv();
runMigrations(env.db, (message) => console.log(message))
  .then((applied) => console.log(applied.length ? `Hoàn tất: ${applied.join(', ')}` : 'Không có migration mới.'))
  .catch((error) => { console.error(error.message); process.exit(1); });
