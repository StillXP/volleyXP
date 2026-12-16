import type { Preview } from '@storybook/react-native';
import { ScrollView, useColorScheme } from 'react-native';
import { SquilpProvider } from '@squilp/react-native';
import { theme, type ColorMode } from '../src/theme';

// Stories follow the device's light or dark setting. A story can fix a mode,
// such as high contrast, with parameters: { colorMode: 'high-contrast' }.
// SquilpProvider passes the mode to the components.
const preview: Preview = {
  decorators: [
    (Story, { parameters }) => {
      const scheme = useColorScheme();
      const mode: ColorMode = parameters.colorMode ?? (scheme === 'dark' ? 'dark' : 'light');
      return (
        <SquilpProvider colorMode={mode}>
          <ScrollView
            style={{ backgroundColor: theme.color[mode].backgroundPage }}
            contentContainerStyle={{ padding: theme.space.inset.md }}
          >
            <Story />
          </ScrollView>
        </SquilpProvider>
      );
    },
  ],
  parameters: {
    controls: {
      matchers: {
        color: /(background|color)$/i,
        date: /Date$/,
      },
    },
  },
};

export default preview;
