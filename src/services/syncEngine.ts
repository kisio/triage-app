import NetInfo from '@react-native-community/netinfo';
import { batchSubmitTriageRecords } from './api';
import {
  getSyncQueue,
  removeFromSyncQueue,
  updateRetryCount,
  markRecordSynced,
  getPendingSyncCount,
} from './storage';
import { store } from '../store';
import { updateSyncStatus, addSyncedRecord, setPendingSync } from '../store/triageSlice';

let unsubscribe: (() => void) | null = null;
let isSyncing = false;

export function startSyncEngine(): void {
  store.dispatch(updateSyncStatus({ status: 'offline' }));

  unsubscribe = NetInfo.addEventListener(state => {
    const connected = state.isConnected && state.isInternetReachable !== false;
    if (connected) {
      store.dispatch(updateSyncStatus({ status: 'online' }));
      processSyncQueue();
    } else {
      store.dispatch(updateSyncStatus({ status: 'offline' }));
    }
  });

  NetInfo.fetch().then(state => {
    const connected = state.isConnected && state.isInternetReachable !== false;
    store.dispatch(updateSyncStatus({ status: connected ? 'online' : 'offline' }));
    if (connected) {
      processSyncQueue();
    }
  });

  loadPendingCount();
}

async function loadPendingCount(): Promise<void> {
  const count = await getPendingSyncCount();
  store.dispatch(setPendingSync(count));
}

export function stopSyncEngine(): void {
  if (unsubscribe) {
    unsubscribe();
    unsubscribe = null;
  }
  isSyncing = false;
}

async function processSyncQueue(): Promise<void> {
  if (isSyncing) return;
  isSyncing = true;

  try {
    const queue = await getSyncQueue();
    if (queue.length === 0) {
      isSyncing = false;
      return;
    }

    store.dispatch(updateSyncStatus({ status: 'syncing' }));

    const records = queue.map(item => item.record);
    const result = await batchSubmitTriageRecords(records);

    const synced: string[] = [];
    const failedIds = result.failed || [];

    for (const record of records) {
      if (!failedIds.includes(record.id)) {
        synced.push(record.id);
        await markRecordSynced(record.id);
        store.dispatch(addSyncedRecord(record.id));
      } else {
        await updateRetryCount(record.id);
      }
    }

    await removeFromSyncQueue(synced);

    const remaining = await getPendingSyncCount();
    store.dispatch(setPendingSync(remaining));

    store.dispatch(updateSyncStatus({
      status: remaining > 0 ? 'online' : 'online',
    }));
  } catch {
    store.dispatch(updateSyncStatus({ status: 'online' }));
  } finally {
    isSyncing = false;
  }
}

export function triggerSync(): Promise<void> {
  return processSyncQueue();
}
