import React, { useState } from 'react';
import { View, StyleSheet } from 'react-native';
import { SegmentedButtons } from 'react-native-paper';
import TriageForm from './TriageForm';
import SubmittedRecords from './SubmittedRecords';

export default function RecordsTabs() {
  const [tab, setTab] = useState<'submit' | 'records'>('submit');

  return (
    <View style={styles.container}>
      <SegmentedButtons
        value={tab}
        onValueChange={v => setTab(v as 'submit' | 'records')}
        buttons={[
          { value: 'submit', label: 'New Triage' },
          { value: 'records', label: 'Records' },
        ]}
        style={styles.tabs}
      />
      {tab === 'submit' ? <TriageForm /> : <SubmittedRecords />}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  tabs: {
    marginHorizontal: 16,
    marginTop: 8,
  },
});
