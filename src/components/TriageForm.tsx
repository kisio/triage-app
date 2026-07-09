import React, { useState, useCallback } from 'react';
import { View, ScrollView, StyleSheet } from 'react-native';
import { TextInput, Button, Text, SegmentedButtons, useTheme } from 'react-native-paper';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import { submitTriage } from '../store/triageSlice';
import { TriageRecord, TriageStatus } from '../types';

const PRIORITY_LABELS = [
  { value: '1', label: '1', color: '#991b1b', bg: '#fef2f2' },
  { value: '2', label: '2', color: '#b91c1c', bg: '#fff5f5' },
  { value: '3', label: '3', color: '#c2410c', bg: '#fff7ed' },
  { value: '4', label: '4', color: '#2563eb', bg: '#eff6ff' },
  { value: '5', label: '5', color: '#16a34a', bg: '#f0fdf4' },
] as const;

export default function TriageForm() {
  const dispatch = useAppDispatch();
  const submitting = useAppSelector(s => s.triage.submitting);
  const error = useAppSelector(s => s.triage.error);

  const [patientName, setPatientName] = useState('');
  const [condition, setCondition] = useState('');
  const [priority, setPriority] = useState<number | null>(null);
  const [status, setStatus] = useState<TriageStatus>(TriageStatus.Pending);
  const [nameError, setNameError] = useState('');
  const [conditionError, setConditionError] = useState('');
  const [priorityError, setPriorityError] = useState('');

  const validate = useCallback((): boolean => {
    let valid = true;
    if (!patientName.trim()) {
      setNameError('Patient name is required');
      valid = false;
    } else {
      setNameError('');
    }
    if (!condition.trim()) {
      setConditionError('Condition description is required');
      valid = false;
    } else {
      setConditionError('');
    }
    if (priority === null) {
      setPriorityError('Priority level must be selected');
      valid = false;
    } else {
      setPriorityError('');
    }
    return valid;
  }, [patientName, condition, priority]);

  const handleSubmit = useCallback(() => {
    if (!validate()) return;

    const record: TriageRecord = {
      id: `tri_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`,
      patientName: patientName.trim(),
      conditionDescription: condition.trim(),
      priorityLevel: priority as 1 | 2 | 3 | 4 | 5,
      status,
      createdAt: new Date().toISOString(),
      synced: false,
    };

    dispatch(submitTriage(record));
    setPatientName('');
    setCondition('');
    setPriority(null);
    setStatus(TriageStatus.Pending);
  }, [patientName, condition, priority, status, dispatch, validate]);

  const isCritical = priority !== null && priority <= 2;

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.sectionTitle}>Patient Information</Text>

      <TextInput
        label="Patient Name"
        value={patientName}
        onChangeText={text => {
          setPatientName(text);
          if (nameError) setNameError('');
        }}
        mode="outlined"
        error={!!nameError}
        style={styles.input}
      />
      {nameError ? <Text style={styles.error}>{nameError}</Text> : null}

      <TextInput
        label="Condition Description"
        value={condition}
        onChangeText={text => {
          setCondition(text);
          if (conditionError) setConditionError('');
        }}
        mode="outlined"
        multiline
        numberOfLines={3}
        error={!!conditionError}
        style={styles.input}
      />
      {conditionError ? <Text style={styles.error}>{conditionError}</Text> : null}

      <Text style={styles.sectionTitle}>
        Priority Level
        {isCritical && <Text style={styles.criticalTag}> CRITICAL</Text>}
      </Text>

      <View style={styles.priorityRow}>
        {PRIORITY_LABELS.map(p => {
          const selected = priority === parseInt(p.value);
          return (
            <Button
              key={p.value}
              mode={selected ? 'contained' : 'outlined'}
              onPress={() => {
                setPriority(parseInt(p.value) as 1 | 2 | 3 | 4 | 5);
                if (priorityError) setPriorityError('');
              }}
              style={[
                styles.priorityBtn,
                selected && {
                  backgroundColor: p.color,
                  borderColor: p.color,
                },
              ]}
              labelStyle={[
                styles.priorityLabel,
                selected && { color: '#fff' },
                !selected && { color: p.color },
              ]}
              compact
            >
              {p.label}
            </Button>
          );
        })}
      </View>
      {priorityError ? <Text style={styles.error}>{priorityError}</Text> : null}

      <Text style={styles.sectionTitle}>Status</Text>
      <SegmentedButtons
        value={status}
        onValueChange={v => setStatus(v as TriageStatus)}
        buttons={[
          { value: TriageStatus.Pending, label: 'Pending' },
          { value: TriageStatus.InTransit, label: 'In-Transit' },
        ]}
        style={styles.segment}
      />

      {error ? <Text style={styles.submitError}>{error}</Text> : null}

      <Button
        mode="contained"
        onPress={handleSubmit}
        loading={submitting}
        disabled={submitting}
        style={[
          styles.submitBtn,
          isCritical && styles.criticalSubmitBtn,
        ]}
        contentStyle={styles.submitContent}
        labelStyle={styles.submitLabel}
      >
        {submitting ? 'Submitting...' : 'Submit Triage Record'}
      </Button>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    padding: 16,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#374151',
    marginTop: 12,
    marginBottom: 6,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  criticalTag: {
    color: '#dc2626',
    fontSize: 12,
  },
  input: {
    marginBottom: 2,
    backgroundColor: '#fff',
  },
  priorityRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 2,
  },
  priorityBtn: {
    flex: 1,
    minWidth: 0,
    borderRadius: 8,
  },
  priorityLabel: {
    fontSize: 16,
    fontWeight: '700',
  },
  segment: {
    marginBottom: 8,
  },
  error: {
    color: '#dc2626',
    fontSize: 12,
    marginBottom: 4,
    marginLeft: 4,
  },
  submitError: {
    color: '#dc2626',
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 8,
    backgroundColor: '#fef2f2',
    padding: 8,
    borderRadius: 8,
  },
  submitBtn: {
    marginTop: 8,
    borderRadius: 8,
    backgroundColor: '#2563eb',
  },
  criticalSubmitBtn: {
    backgroundColor: '#dc2626',
  },
  submitContent: {
    paddingVertical: 8,
  },
  submitLabel: {
    fontSize: 16,
    fontWeight: '700',
  },
});
