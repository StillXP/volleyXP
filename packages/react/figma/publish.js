// Publishes the Code Connect templates to the Squilp Figma library, which holds
// VolleyXP's components too: Figma allows one Code Connect library. Needs, in
// the repo's .env: FIGMA_ACCESS_TOKEN, with the Code Connect write and file
// content read scopes, and SQUILP_LIBRARY_KEY. The key stays out of the repo:
// the templates name a placeholder, and the config written here replaces it.
import { spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const key = process.env.SQUILP_LIBRARY_KEY;
if (!key) throw new Error('Set SQUILP_LIBRARY_KEY in .env: the Squilp Figma library’s file key');

const here = dirname(fileURLToPath(import.meta.url));
const out = join(here, '../dist/code-connect');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const file of readdirSync(here).filter((name) => name.endsWith('.figma.js'))) copyFileSync(join(here, file), join(out, file));
const config = { codeConnect: { include: ['*.figma.js'], label: 'React', documentUrlSubstitutions: { SQUILP_LIBRARY: key } } };
writeFileSync(join(out, 'figma.config.json'), `${JSON.stringify(config, null, 2)}\n`);

const cli = join(here, '../node_modules/@figma/code-connect/bin/figma');
const { status } = spawnSync(process.execPath, [cli, 'connect', 'publish', '--dir', out, '--skip-update-check', '--exit-on-unreadable-files'], { stdio: 'inherit' });
process.exitCode = status ?? 1;
