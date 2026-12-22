// Switches the @squilp packages between a local Squilp clone and npm (Squilp's
// decision record 0151): `pnpm squilp:local`, `pnpm squilp:npm` and
// `pnpm squilp:status`. The local one installs without the lockfile, so the
// lockfile and every package.json stay as npm has them.
import { spawnSync } from 'node:child_process';
import { existsSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const here = resolve(fileURLToPath(new URL('..', import.meta.url)));
const squilp = resolve(here, process.env.SQUILP_PATH || '../squilp');
const marker = join(here, 'node_modules', '.squilp-local');
const built = ['tokens', 'core', 'react', 'react-native'].map((name) => join(squilp, 'packages', name, 'dist'));

function install(args, env = {}) {
  // One command line, as Windows runs pnpm through its shell; the arguments are fixed.
  const run = spawnSync(['pnpm install', ...args].join(' '), { cwd: here, stdio: 'inherit', shell: true, env: { ...process.env, ...env } });
  if (run.status !== 0) process.exit(run.status ?? 1);
}

const mode = process.argv[2];
if (mode === 'local') {
  if (!existsSync(join(squilp, 'packages'))) throw new Error(`No Squilp clone at ${squilp}. Set SQUILP_PATH to it.`);
  const missing = built.filter((dist) => !existsSync(dist));
  if (missing.length) throw new Error(`Build Squilp first, with pnpm build in ${squilp}. Not built: ${missing.join(', ')}`);
  install(['--config.lockfile=false', '--config.frozen-lockfile=false'], { SQUILP_LOCAL: '1' });
  writeFileSync(marker, `${squilp}\n`);
  console.log(`\n@squilp packages now come from ${squilp}. After a Squilp change, rebuild it there (pnpm build, or pnpm exec turbo watch build) and restart Storybook or Metro. Type checks can differ here, as Squilp brings its own copy of React's types: CI, on npm, is the check that counts. Back to npm: pnpm squilp:npm`);
} else if (mode === 'npm') {
  install(['--frozen-lockfile']);
  rmSync(marker, { force: true });
  console.log('\n@squilp packages now come from npm, as the lockfile has them.');
} else if (mode === 'status') {
  console.log(existsSync(marker) ? '@squilp packages come from a local Squilp clone.' : '@squilp packages come from npm.');
} else {
  console.error('Use: node scripts/squilp.mjs local | npm | status');
  process.exit(1);
}
