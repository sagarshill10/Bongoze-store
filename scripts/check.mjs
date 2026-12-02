import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const files = [];
for (const dir of ['api', 'lib', 'scripts']) {
  for (const name of readdirSync(path.join(root, dir)).sort()) {
    if (/\.(js|mjs)$/.test(name)) files.push(path.join(dir, name));
  }
}

let failed = 0;
for (const file of files) {
  const result = spawnSync(
    process.execPath,
    ['--check', path.join(root, file)],
    { encoding: 'utf8' },
  );
  if (result.status === 0) {
    console.log(`PASS ${file}`);
  } else {
    failed += 1;
    console.log(`FAIL ${file}`);
    if (result.stderr) console.log(result.stderr.trim());
  }
}

if (failed > 0) {
  console.log(`${failed} file(s) failed`);
  process.exit(1);
}
console.log('All checks passed');
