import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const backend = resolve(root, process.env.BACKEND_DIR || '../sport-backend');
const source = resolve(backend, 'src/contracts/health.ts');
const target = resolve(root, 'src/features/admin/health/health.gen.ts');
const read = (path) => readFileSync(path, 'utf8').replaceAll('\r\n', '\n');
const generated = '// Generated from sport-backend/src/contracts/health.ts by npm run health:sync. Do not edit.\n' + read(source);

if (process.argv.includes('--check')) {
  if (read(target) !== generated) {
    throw new Error('Health contract differs from the selected backend. Run npm run health:sync and commit health.gen.ts.');
  }
} else {
  writeFileSync(target, generated);
}
