import React from 'react';
import { View, FlatList, StyleSheet } from 'react-native';
import { Text, Card, Chip } from 'react-native-paper';
import { useAppSelector } from '../store/hooks';
import { TriageRecord } from '../types';

function PriorityChip({ priority }: { priority: number }) {
  const isCritical = priority <= 2;
  return (
    <Chip
      style={{
        backgroundColor: isCritical ? '#dc2626' : priority === 3 ? '#ea580c' : '#16a34a',
      }}
      textStyle={{ color: '#fff', fontWeight: '700', fontSize: 12 }}
    >
      P{priority}
    </Chip>
  );
}

function renderItem({ item }: { item: TriageRecord }) {
  const isCritical = item.priorityLevel <= 2;
  return (
    <Card
      style={[
        styles.card,
        isCritical && styles.criticalCard,
      ]}
    >
      <Card.Content>
        <View style={styles.cardHeader}>
          <Text style={styles.patientName}>{item.patientName}</Text>
          <PriorityChip priority={item.priorityLevel} />
        </View>
        <Text style={styles.condition} numberOfLines={2}>
          {item.conditionDescription}
        </Text>
        <View style={styles.cardFooter}>
          <Chip
            icon={item.synced ? 'cloud-check' : 'cloud-off-outline'}
            style={{
              backgroundColor: item.synced ? '#f0fdf4' : '#fef2f2',
            }}
            textStyle={{
              color: item.synced ? '#16a34a' : '#dc2626',
              fontSize: 11,
            }}
          >
            {item.synced ? 'Synced' : 'Pending'}
          </Chip>
          <Text style={styles.status}>{item.status}</Text>
        </View>
      </Card.Content>
    </Card>
  );
}

export default function SubmittedRecords() {
  const records = useAppSelector(s => s.triage.records);

  if (records.length === 0) {
    return (
      <View style={styles.empty}>
        <Text style={styles.emptyText}>No records yet</Text>
      </View>
    );
  }

  return (
    <FlatList
      data={records}
      renderItem={renderItem}
      keyExtractor={item => item.id}
      contentContainerStyle={styles.list}
    />
  );
}

const styles = StyleSheet.create({
  list: {
    paddingBottom: 16,
  },
  card: {
    marginBottom: 8,
    backgroundColor: '#fff',
  },
  criticalCard: {
    borderLeftWidth: 4,
    borderLeftColor: '#dc2626',
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  patientName: {
    fontSize: 16,
    fontWeight: '700',
    flex: 1,
    marginRight: 8,
  },
  condition: {
    fontSize: 14,
    color: '#4b5563',
    marginBottom: 8,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  status: {
    fontSize: 12,
    color: '#6b7280',
  },
  empty: {
    padding: 32,
    alignItems: 'center',
  },
  emptyText: {
    color: '#9ca3af',
    fontSize: 14,
  },
});
