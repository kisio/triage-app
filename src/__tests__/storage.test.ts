import { TriageRecord, TriageStatus } from '../types';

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

const record: TriageRecord = {
  id: 'test_1',
  patientName: 'John Doe',
  conditionDescription: 'Chest pain',
  priorityLevel: 1,
  status: TriageStatus.Pending,
  createdAt: '2026-07-09T12:00:00.000Z',
  synced: false,
};

describe('Storage Service', () => {
  beforeEach(async () => {
    Object.keys(mockStorage).forEach(key => delete mockStorage[key]);
  });

  it('should save and retrieve records', async () => {
    const { saveRecord, getRecords } = await import('../services/storage');
    await saveRecord(record);
    const records = await getRecords();
    expect(records).toHaveLength(1);
    expect(records[0].patientName).toBe('John Doe');
  });

  it('should add to and retrieve sync queue', async () => {
    const { addToSyncQueue, getSyncQueue } = await import('../services/storage');
    await addToSyncQueue(record);
    const queue = await getSyncQueue();
    expect(queue).toHaveLength(1);
    expect(queue[0].record.id).toBe('test_1');
    expect(queue[0].retryCount).toBe(0);
  });

  it('should remove items from sync queue', async () => {
    const { addToSyncQueue, removeFromSyncQueue, getSyncQueue } = await import('../services/storage');
    await addToSyncQueue(record);
    await removeFromSyncQueue(['test_1']);
    const queue = await getSyncQueue();
    expect(queue).toHaveLength(0);
  });

  it('should update retry count', async () => {
    const { addToSyncQueue, updateRetryCount, getSyncQueue } = await import('../services/storage');
    await addToSyncQueue(record);
    await updateRetryCount('test_1');
    const queue = await getSyncQueue();
    expect(queue[0].retryCount).toBe(1);
  });

  it('should mark record as synced', async () => {
    const { saveRecord, markRecordSynced, getRecords } = await import('../services/storage');
    await saveRecord(record);
    await markRecordSynced('test_1');
    const records = await getRecords();
    expect(records[0].synced).toBe(true);
  });

  it('should return empty array when no records exist', async () => {
    const { getRecords, getSyncQueue } = await import('../services/storage');
    const records = await getRecords();
    const queue = await getSyncQueue();
    expect(records).toEqual([]);
    expect(queue).toEqual([]);
  });

  it('should return pending sync count', async () => {
    const { addToSyncQueue, getPendingSyncCount } = await import('../services/storage');
    expect(await getPendingSyncCount()).toBe(0);
    await addToSyncQueue(record);
    expect(await getPendingSyncCount()).toBe(1);
  });
});
