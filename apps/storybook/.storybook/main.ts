import type { StorybookConfig } from '@storybook/react-vite';

// Web only. Stories sit beside their components in @volleyxp/react and are its
// tests: each runs in Chromium with its play function and axe.
const config: StorybookConfig = {
  framework: '@storybook/react-vite',
  stories: ['../../../packages/react/src/**/*.stories.tsx'],
  addons: ['@storybook/addon-a11y', '@storybook/addon-vitest'],
  core: { disableTelemetry: true },
};

export default config;
