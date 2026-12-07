import React from 'react';
import { Provider } from 'react-redux';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { store } from './src/store';
import { ServicesProvider } from './src/services/ServicesProvider';
import AppNavigator from './src/navigation/AppNavigator';
import { colors } from './src/theme';

export default function App() {
  return <Provider store={store}><SafeAreaProvider><SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: colors.bg }}><StatusBar style="dark" /><ServicesProvider><AppNavigator /></ServicesProvider></SafeAreaView></SafeAreaProvider></Provider>;
}
