import { readFileSync, writeFileSync } from 'node:fs';

const id = process.argv[2];
if (!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(id ?? '')) {
  console.error('Cần ID cơ sở dữ liệu D1 hợp lệ.');
  process.exit(1);
}
const path = new URL('../wrangler.toml', import.meta.url);
const config = readFileSync(path, 'utf8');
writeFileSync(path, config.replace(/^database_id = "[^"]+"/m, `database_id = "${id}"`));
