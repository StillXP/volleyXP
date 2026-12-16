import { SquilpProvider, ToastProvider, useColors } from '@squilp/react-native';
import { Stack } from 'expo-router';
import { useColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { ScorekeeperProvider } from '../src/ScorekeeperProvider';

// The app follows the device's light or dark setting (0070).
export default function Layout() {
  const scheme = useColorScheme();
  return (
    <SafeAreaProvider>
      <SquilpProvider colorMode={scheme === 'dark' ? 'dark' : 'light'}>
        <ToastProvider>
          <ScorekeeperProvider>
            <Screens />
          </ScorekeeperProvider>
        </ToastProvider>
      </SquilpProvider>
    </SafeAreaProvider>
  );
}

// Each screen draws its own Top app bar, so the router's header is off.
function Screens() {
  const colors = useColors();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.backgroundPage } }} />;
}
