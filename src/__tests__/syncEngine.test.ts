const mockStorage: Record<string, string> = {};

jest.mock('@react-native-async-storage/async-storage', () => ({
  setItem: jest.fn(async (key: string, value: string) => {
    mockStorage[key] = value;
  }),
  getItem: jest.fn(async (key: string) => mockStorage[key] ?? null),
  removeItem: jest.fn(async (key: string) => {
    delete mockStorage[key];
  }),
}));

const mockNetInfoListeners: Array<(state: { isConnected: boolean; isInternetReachable: boolean | null }) => void> = [];
let mockCurrentNetState = { isConnected: false, isInternetReachable: false };

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn((listener: (state: { isConnected: boolean; isInternetReachable: boolean | null }) => void) => {
    mockNetInfoListeners.push(listener);
    return jest.fn();
  }),
  fetch: jest.fn(() => Promise.resolve(mockCurrentNetState)),
}));

const mockBatchSubmit = jest.fn();
jest.mock('../services/api', () => ({
  batchSubmitTriageRecords: (...args: unknown[]) => mockBatchSubmit(...args),
  submitTriageRecord: jest.fn(),
}));

import { TriageRecord, TriageStatus } from '../types';

const record1: TriageRecord = {
  id: 'sync_test_1',
  patientName: 'Patient One',
  conditionDescription: 'Condition A',
  priorityLevel: 1,
  status: TriageStatus.Pending,
  createdAt: '2026-07-09T12:00:00.000Z',
  synced: false,
};

const record2: TriageRecord = {
  id: 'sync_test_2',
  patientName: 'Patient Two',
  conditionDescription: 'Condition B',
  priorityLevel: 3,
  status: TriageStatus.InTransit,
  createdAt: '2026-07-09T12:01:00.000Z',
  synced: false,
};

describe('SyncEngine', () => {
  beforeEach(async () => {
    Object.keys(mockStorage).forEach(key => delete mockStorage[key]);
    mockNetInfoListeners.length = 0;
    mockCurrentNetState = { isConnected: false, isInternetReachable: false };
    jest.clearAllMocks();
    mockBatchSubmit.mockReset();
  });

  it('should start and stop engine without errors', async () => {
    const { startSyncEngine, stopSyncEngine } = await import('../services/syncEngine');
    expect(() => {
      startSyncEngine();
      stopSyncEngine();
    }).not.toThrow();
  });

  it('should process sync queue when coming online', async () => {
    mockBatchSubmit.mockResolvedValue({ success: true, failed: [] });

    const { addToSyncQueue } = await import('../services/storage');
    await addToSyncQueue(record1);
    await addToSyncQueue(record2);

    const { startSyncEngine, stopSyncEngine, triggerSync } = await import('../services/syncEngine');
    startSyncEngine();

    mockCurrentNetState = { isConnected: true, isInternetReachable: true };

    const listener = mockNetInfoListeners[0];
    if (listener) {
      listener({ isConnected: true, isInternetReachable: true });
    }

    await new Promise(r => setTimeout(r, 100));

    await triggerSync();

    expect(mockBatchSubmit).toHaveBeenCalled();

    const { getSyncQueue } = await import('../services/storage');
    const queue = await getSyncQueue();
    expect(queue).toHaveLength(0);

    stopSyncEngine();
  });

  it('should keep failed items in sync queue after partial failure', async () => {
    mockBatchSubmit.mockResolvedValue({ success: false, failed: ['sync_test_1'] });

    const { saveRecord, addToSyncQueue, getSyncQueue, getRecords } = await import('../services/storage');
    await saveRecord(record1);
    await saveRecord(record2);
    await addToSyncQueue(record1);
    await addToSyncQueue(record2);

    const { startSyncEngine, stopSyncEngine, triggerSync } = await import('../services/syncEngine');
    startSyncEngine();
    await triggerSync();

    const queue = await getSyncQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0].record.id).toBe('sync_test_1');
    expect(queue[0].retryCount).toBe(1);

    const records = await getRecords();
    const r1 = records.find((r: TriageRecord) => r.id === 'sync_test_1');
    expect(r1?.synced).toBe(false);

    stopSyncEngine();
  });

  it('should not process sync queue when already syncing', async () => {
    mockBatchSubmit.mockImplementation(() => new Promise(resolve => setTimeout(() => resolve({ success: true, failed: [] }), 200)));

    const { addToSyncQueue } = await import('../services/storage');
    await addToSyncQueue(record1);

    const { startSyncEngine, stopSyncEngine, triggerSync } = await import('../services/syncEngine');
    startSyncEngine();

    await Promise.all([triggerSync(), triggerSync()]);
    await new Promise(r => setTimeout(r, 300));

    expect(mockBatchSubmit).toHaveBeenCalledTimes(1);

    stopSyncEngine();
  });

  it('should not process empty queue', async () => {
    const { startSyncEngine, stopSyncEngine, triggerSync } = await import('../services/syncEngine');
    startSyncEngine();
    await triggerSync();

    expect(mockBatchSubmit).not.toHaveBeenCalled();

    stopSyncEngine();
  });
});
