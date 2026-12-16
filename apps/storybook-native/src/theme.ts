import tokens from '@squilp/tokens/react-native';
import { Platform } from 'react-native';

// The React Native theme for this platform (0039), and the color modes it has.
export const theme = Platform.OS === 'ios' ? tokens.ios : tokens.android;

export type ColorMode = keyof typeof theme.color;
