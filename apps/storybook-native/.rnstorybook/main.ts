import type { StorybookConfig } from '@storybook/react-native';

// Component stories sit beside their components in @volleyxp/react-native.
const main: StorybookConfig = {
  stories: ['../../../packages/react-native/src/**/*.stories.?(ts|tsx)'],
};

export default main;
