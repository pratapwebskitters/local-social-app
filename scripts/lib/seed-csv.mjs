import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export function parseCsv(input, required, optional = []) {
  const csv = input.replace(/^\uFEFF/, '');
  const field = /"((?:[^"]|"")*)"|([^",\r\n]*)/y;
  const records = [];
  let position = 0;
  let line = 1;

  while (position < csv.length) {
    const values = [];
    const startLine = line;
    while (true) {
      field.lastIndex = position;
      const match = field.exec(csv);
      const value = match[1] === undefined ? match[2] : match[1].replaceAll('""', '"');
      line += (value.match(/\r\n|\r|\n/g) ?? []).length;
      values.push(value);
      position = field.lastIndex;
      const delimiter = csv[position++];
      if (delimiter === ',') continue;
      if (delimiter === '\r' && csv[position] === '\n') position++;
      if (delimiter === '\r' || delimiter === '\n') line++;
      else if (delimiter !== undefined) throw new Error(`Line ${line}: malformed CSV field`);
      break;
    }
    if (values.length > 1 || values[0] !== '') records.push({ line: startLine, values });
  }

  const headers = records.shift()?.values ?? [];
  if (new Set(headers).size !== headers.length ||
      required.some((name) => !headers.includes(name)) ||
      headers.some((name) => !required.includes(name) && !optional.includes(name))) {
    throw new Error(`Line 1: expected columns ${required.join(', ')}`);
  }

  return records.map(({ line, values }) => {
    if (values.length !== headers.length) throw new Error(`Line ${line}: incorrect column count`);
    return { ...Object.fromEntries(headers.map((key, i) => [key, values[i].trim()])), line };
  });
}

export const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function booleanField(row, key) {
  const value = row[key];
  if (value !== 'true' && value !== 'false') throw new Error(`Line ${row.line}: ${key} must be true or false`);
  return value === 'true';
}

export function requiredText(row, key) {
  if (!row[key]) throw new Error(`Line ${row.line}: ${key} is required`);
  return row[key].normalize('NFC');
}

export function productionCheck(rows, prod) {
  const placeholders = rows.filter(({ is_placeholder }) => is_placeholder);
  if (prod && placeholders.length) {
    throw new Error(`Production import refused: placeholder rows at lines ${placeholders.map(({ line }) => line).join(', ')}`);
  }
}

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
