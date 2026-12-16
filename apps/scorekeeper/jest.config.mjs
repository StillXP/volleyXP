import preset from 'jest-expo/jest-preset.js';

// For the app's logic and screens.
// AsyncStorage and NetInfo have Jest stand-ins of their own.
export default {
  preset: 'jest-expo',
  roots: ['<rootDir>/src'],
  // Squilp ships ES modules, which Jest runs only once Babel has turned them into CommonJS.
  transformIgnorePatterns: preset.transformIgnorePatterns.map((pattern) => pattern.replace('(?!(.pnpm|', '(?!(.pnpm|@squilp|@volleyxp|')),
  moduleNameMapper: {
    '^(\\.{1,2}/.*)\\.js$': '$1',
    '^@react-native-async-storage/async-storage$': '@react-native-async-storage/async-storage/jest/async-storage-mock',
    '^@react-native-community/netinfo$': '@react-native-community/netinfo/jest/netinfo-mock.js',
  },
};
