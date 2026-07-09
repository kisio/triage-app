import AsyncStorage from '@react-native-async-storage/async-storage';
import { TriageRecord, SyncQueueItem } from '../types';

const PENDING_SYNC_KEY = '@triage_pending_sync';
const RECORDS_KEY = '@triage_records';

export async function saveRecord(record: TriageRecord): Promise<void> {
  const records = await getRecords();
  records.unshift(record);
  await AsyncStorage.setItem(RECORDS_KEY, JSON.stringify(records));
}

export async function getRecords(): Promise<TriageRecord[]> {
  const data = await AsyncStorage.getItem(RECORDS_KEY);
  return data ? JSON.parse(data) : [];
}

export async function addToSyncQueue(record: TriageRecord): Promise<void> {
  const queue = await getSyncQueue();
  queue.push({ record, retryCount: 0, lastAttempt: null });
  await AsyncStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(queue));
}

export async function getSyncQueue(): Promise<SyncQueueItem[]> {
  const data = await AsyncStorage.getItem(PENDING_SYNC_KEY);
  return data ? JSON.parse(data) : [];
}

export async function removeFromSyncQueue(recordIds: string[]): Promise<void> {
  const queue = await getSyncQueue();
  const filtered = queue.filter(item => !recordIds.includes(item.record.id));
  await AsyncStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(filtered));
}

export async function updateRetryCount(recordId: string): Promise<void> {
  const queue = await getSyncQueue();
  const item = queue.find(q => q.record.id === recordId);
  if (item) {
    item.retryCount += 1;
    item.lastAttempt = new Date().toISOString();
    await AsyncStorage.setItem(PENDING_SYNC_KEY, JSON.stringify(queue));
  }
}

export async function markRecordSynced(recordId: string): Promise<void> {
  const records = await getRecords();
  const record = records.find(r => r.id === recordId);
  if (record) {
    record.synced = true;
    await AsyncStorage.setItem(RECORDS_KEY, JSON.stringify(records));
  }
}

export async function getPendingSyncCount(): Promise<number> {
  const queue = await getSyncQueue();
  return queue.length;
}
