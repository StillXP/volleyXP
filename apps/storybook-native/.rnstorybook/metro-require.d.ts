// Types require.context in the generated storybook.requires.ts. React Native
// types the global require as NodeRequire, so Metro's context joins it there.
/// <reference types="@storybook/react-native/metro-env" />

declare global {
  interface NodeRequire {
    context: __MetroModuleApi.RequireFunction['context'];
  }
}

export {};
