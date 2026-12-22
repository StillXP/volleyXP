// Local Squilp (Squilp's decision record 0151). With SQUILP_LOCAL set, every
// @squilp package comes from a Squilp clone beside this repo, built, instead
// of npm, so a Squilp change shows here at once. Use `pnpm squilp:local` and
// `pnpm squilp:npm`: they install without reading or writing the lockfile, so
// nothing local is ever committed, and CI and Vercel keep using npm.
const path = require('node:path');

const folders = {
  '@squilp/tokens': 'tokens',
  '@squilp/core': 'core',
  '@squilp/react': 'react',
  '@squilp/react-native': 'react-native',
  '@squilp/mcp-server': 'mcp-server',
};

function readPackage(manifest) {
  if (!process.env.SQUILP_LOCAL) return manifest;
  const root = path.resolve(__dirname, process.env.SQUILP_PATH || '../squilp', 'packages');
  for (const field of ['dependencies', 'devDependencies']) {
    for (const name of Object.keys(manifest[field] ?? {})) {
      if (folders[name]) manifest[field][name] = `link:${path.join(root, folders[name])}`;
    }
  }
  return manifest;
}

module.exports = { hooks: { readPackage } };
