import React from 'react';
import { View, StyleSheet } from 'react-native';
import { Text } from 'react-native-paper';
import { useAppSelector } from '../store/hooks';

const STATUS_CONFIG = {
  online: { label: 'Online', color: '#16a34a', bg: '#f0fdf4' },
  offline: { label: 'Offline - Queueing', color: '#dc2626', bg: '#fef2f2' },
  syncing: { label: 'Syncing...', color: '#ea580c', bg: '#fff7ed' },
} as const;

export default function SyncStatusIndicator() {
  const connectionStatus = useAppSelector(s => s.triage.connectionStatus);
  const pendingSync = useAppSelector(s => s.triage.pendingSync);

  const config = STATUS_CONFIG[connectionStatus];

  return (
    <View style={[styles.container, { backgroundColor: config.bg, borderColor: config.color }]}>
      <View style={[styles.dot, { backgroundColor: config.color }]} />
      <Text style={[styles.label, { color: config.color }]}>{config.label}</Text>
      {pendingSync > 0 && (
        <Text style={[styles.badge, { backgroundColor: config.color }]}>
          {pendingSync}
        </Text>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    borderWidth: 1,
    alignSelf: 'flex-end',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  label: {
    fontSize: 12,
    fontWeight: '600',
  },
  badge: {
    fontSize: 11,
    fontWeight: '700',
    color: '#fff',
    paddingHorizontal: 6,
    paddingVertical: 1,
    borderRadius: 10,
    overflow: 'hidden',
    minWidth: 20,
    textAlign: 'center',
  },
});
