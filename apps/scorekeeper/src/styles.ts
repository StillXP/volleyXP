import { theme } from '@squilp/react-native';
import { StyleSheet } from 'react-native';

// Layout shared by the screens, from Squilp's tokens only.
export const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: theme.space.inset.md, paddingBottom: theme.space.stack.xl },
});
