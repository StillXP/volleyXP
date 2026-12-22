// Expo's Metro config, wrapped so Storybook generates
// .rnstorybook/storybook.requires.ts on start. Telemetry is off.
process.env.STORYBOOK_DISABLE_TELEMETRY ??= 'true';

const { getDefaultConfig } = require('expo/metro-config');
const { withStorybook } = require('@storybook/react-native/metro/withStorybook');

const config = getDefaultConfig(__dirname);

// A Squilp clone linked in with pnpm squilp:local (0151) sits outside this
// repo. Metro reaches it through the links, and its imports of React and
// React Native come from here, as two copies break hooks. Watching the whole
// clone crashes Metro, so restart Metro after a Squilp change.
const path = require('node:path');
const fs = require('node:fs');
const marker = path.resolve(__dirname, '../../node_modules/.squilp-local');
const squilp = fs.existsSync(marker) ? fs.readFileSync(marker, 'utf8').trim() : null;
const shared = /^(react|react-native)(\/.*)?$/;
const here = path.join(__dirname, 'index.ts');

// Sources import each other with .js, as tsc needs for Node's ES modules.
// Stories load those sources, so a relative .js import that finds no file
// tries again without the extension.
config.resolver.resolveRequest = (context, moduleName, platform) => {
  try {
    if (squilp && shared.test(moduleName) && context.originModulePath.startsWith(squilp)) {
      return context.resolveRequest({ ...context, originModulePath: here }, moduleName, platform);
    }
    return context.resolveRequest(context, moduleName, platform);
  } catch (error) {
    if (!/^\.{1,2}\/.*\.js$/.test(moduleName)) throw error;
    return context.resolveRequest(context, moduleName.slice(0, -3), platform);
  }
};

module.exports = withStorybook(config);
