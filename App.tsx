import React, { useEffect } from 'react';
import { SafeAreaView, StyleSheet, StatusBar } from 'react-native';
import { Provider as PaperProvider, MD3LightTheme } from 'react-native-paper';
import { Provider as ReduxProvider } from 'react-redux';
import { store } from './src/store';
import { useAppDispatch } from './src/store/hooks';
import { loadRecords } from './src/store/triageSlice';
import { startSyncEngine, stopSyncEngine } from './src/services/syncEngine';
import SyncStatusIndicator from './src/components/SyncStatusIndicator';
import RecordsTabs from './src/components/RecordsTabs';

const theme = {
  ...MD3LightTheme,
  colors: {
    ...MD3LightTheme.colors,
    primary: '#2563eb',
    error: '#dc2626',
    background: '#f9fafb',
    surface: '#ffffff',
  },
};

function AppContent() {
  const dispatch = useAppDispatch();

  useEffect(() => {
    dispatch(loadRecords());
    startSyncEngine();
    return () => {
      stopSyncEngine();
    };
  }, [dispatch]);

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="dark-content" backgroundColor="#f9fafb" />
      <SyncStatusIndicator />
      <RecordsTabs />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <ReduxProvider store={store}>
      <PaperProvider theme={theme}>
        <AppContent />
      </PaperProvider>
    </ReduxProvider>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingTop: 48,
  },
});
