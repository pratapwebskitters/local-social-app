import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export * from '../../src/lib/data/seed-csv.mjs';

export function sqlJson(value) {
  const encoded = Buffer.from(JSON.stringify(value)).toString('base64');
  return `convert_from(decode('${encoded}', 'base64'), 'UTF8')::jsonb`;
}

export function runSql(sql) {
  const result = spawnSync('psql', ['-XqAt', '-w', '-v', 'ON_ERROR_STOP=1'], {
    cwd: fileURLToPath(new URL('../../', import.meta.url)), input: sql, encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr.trim() || 'psql failed');
  return result.stdout.trim();
}
