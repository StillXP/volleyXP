import { dirname } from 'node:path';
import type { StorybookConfig } from '@storybook/react-vite';

// This package's own Storybook 8. By name alone, Storybook looks in pnpm's shared
// folder, where it finds the Storybook 11 the new packages use.
const own = (name: string) => dirname(require.resolve(`${name}/package.json`));

const config: StorybookConfig = {
  stories: ['../src/**/*.stories.@(ts|tsx)'],
  addons: [
    own('@storybook/addon-essentials'),
    own('@storybook/addon-a11y'),
    own('@storybook/addon-interactions'),
  ],
  framework: {
    name: own('@storybook/react-vite') as '@storybook/react-vite',
    options: {},
  },
  docs: {
    autodocs: 'tag',
  },
};

export default config;
