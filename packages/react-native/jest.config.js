import preset from 'jest-expo/jest-preset.js';

export default {
  preset: 'jest-expo',
  roots: ['<rootDir>/src'],
  // Squilp ships ES modules, which Jest runs only once Babel has turned them into CommonJS.
  transformIgnorePatterns: preset.transformIgnorePatterns.map((pattern) => pattern.replace('(?!(.pnpm|', '(?!(.pnpm|@squilp|@volleyxp|')),
  // Sources import each other with .js, as Node's ES modules need.
  moduleNameMapper: { '^(\\.{1,2}/.*)\\.js$': '$1' },
};
