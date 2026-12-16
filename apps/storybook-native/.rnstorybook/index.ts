// Keep this import first: it sets up polyfills that must run before any other Storybook package loads.
import { view } from './storybook.requires';
import AsyncStorage from '@react-native-async-storage/async-storage';

// The last story opened is kept on the device between launches.
const StorybookUIRoot = view.getStorybookUI({
  storage: {
    getItem: AsyncStorage.getItem,
    setItem: AsyncStorage.setItem,
  },
});

export default StorybookUIRoot;
