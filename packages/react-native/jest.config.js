import { createRequire } from 'node:module';
import { dirname } from 'node:path';
import preset from 'jest-expo/jest-preset.js';

const require = createRequire(import.meta.url);
// One React and one React Native: a Squilp clone linked in with pnpm squilp:local
// (0151) has its own, and two copies break hooks.
const own = (name) => dirname(require.resolve(`${name}/package.json`));

export default {
  preset: 'jest-expo',
  roots: ['<rootDir>/src'],
  // Squilp ships ES modules, which Jest runs only once Babel has turned them into CommonJS.
  transformIgnorePatterns: preset.transformIgnorePatterns.map((pattern) => pattern.replace('(?!(.pnpm|', '(?!(.pnpm|@squilp|@volleyxp|')),
  // Sources import each other with .js, as Node's ES modules need.
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
    '^react$': own('react'),
    '^react/(.*)$': `${own('react')}/$1`,
    '^react-native$': own('react-native'),
  },
};
