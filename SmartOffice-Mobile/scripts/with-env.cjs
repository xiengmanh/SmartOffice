// Chạy lệnh với biến môi trường đặt trước, không cần cross-env: node scripts/with-env.cjs KEY=VALUE [KEY=VALUE...] -- lệnh args
const { spawnSync } = require('node:child_process');
const split = process.argv.indexOf('--');
const pairs = process.argv.slice(2, split); const command = process.argv.slice(split + 1);
const env = { ...process.env }; for (const pair of pairs) { const i = pair.indexOf('='); env[pair.slice(0, i)] = pair.slice(i + 1); }
const result = spawnSync(command.join(' '), { stdio: 'inherit', env, shell: true });
process.exit(result.status ?? 1);
