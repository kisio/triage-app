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

const mockApi = jest.fn();
jest.mock('../services/api', () => ({
  submitTriageRecord: (...args: unknown[]) => mockApi(...args),
  batchSubmitTriageRecords: jest.fn(),
}));

const mockNetInfo: { isConnected: boolean; isInternetReachable: boolean | null } = {
  isConnected: true,
  isInternetReachable: true,
};

jest.mock('@react-native-community/netinfo', () => ({
  addEventListener: jest.fn(() => jest.fn()),
  fetch: jest.fn(() => Promise.resolve(mockNetInfo)),
}));

const record: TriageRecord = {
  id: 'test_1',
  patientName: 'Jane Doe',
  conditionDescription: 'Severe trauma',
  priorityLevel: 1,
  status: TriageStatus.Pending,
  createdAt: '2026-07-09T12:00:00.000Z',
  synced: false,
};

describe('triageSlice', () => {
  beforeEach(() => {
    Object.keys(mockStorage).forEach(key => delete mockStorage[key]);
    jest.clearAllMocks();
    mockApi.mockReset();
  });

  it('should return initial state', () => {
    const { default: reducer } = require('../store/triageSlice');
    const state = reducer(undefined, { type: 'init' });
    expect(state.records).toEqual([]);
    expect(state.pendingSync).toBe(0);
    expect(state.connectionStatus).toBe('offline');
    expect(state.submitting).toBe(false);
    expect(state.error).toBe(null);
  });

  it('should handle updateSyncStatus', () => {
    const { default: reducer, updateSyncStatus } = require('../store/triageSlice');
    const state = reducer(undefined, updateSyncStatus({ status: 'online' }));
    expect(state.connectionStatus).toBe('online');
  });

  it('should handle submitTriage.pending', () => {
    const triageSlice = require('../store/triageSlice');
    const state = triageSlice.default(
      undefined,
      triageSlice.submitTriage.pending('', record),
    );
    expect(state.submitting).toBe(true);
    expect(state.error).toBe(null);
  });

  it('should save record locally and add to sync queue when offline', async () => {
    const triageSlice = require('../store/triageSlice');
    const { store } = require('../store');

    store.dispatch(triageSlice.updateSyncStatus({ status: 'offline' }));
    await store.dispatch(triageSlice.submitTriage(record));

    const state = store.getState().triage;
    expect(state.records).toHaveLength(1);
    expect(state.records[0].patientName).toBe('Jane Doe');
    expect(state.records[0].synced).toBe(false);
    expect(state.pendingSync).toBe(1);
  });

  it('should handle clearError', () => {
    const { default: reducer, clearError } = require('../store/triageSlice');
    const stateWithError = reducer(
      { records: [], pendingSync: 0, connectionStatus: 'online', submitting: false, error: 'some error' },
      { type: 'init' },
    );
    const state = reducer(
      { ...stateWithError, error: 'some error' },
      clearError(),
    );
    expect(state.error).toBe(null);
  });

  it('should handle addSyncedRecord', () => {
    const triageSlice = require('../store/triageSlice');
    const { store } = require('../store');

    store.dispatch(triageSlice.submitTriage.fulfilled(
      { record: { ...record, synced: false }, synced: false },
      'test',
      record,
    ));

    const afterSubmit = store.getState().triage;
    expect(afterSubmit.records[0].synced).toBe(false);

    store.dispatch(triageSlice.addSyncedRecord('test_1'));
    const afterSync = store.getState().triage;
    expect(afterSync.records[0].synced).toBe(true);
  });

  it('should handle setPendingSync', () => {
    const { default: reducer, setPendingSync } = require('../store/triageSlice');
    const state = reducer(undefined, setPendingSync(5));
    expect(state.pendingSync).toBe(5);
  });

  it('should handle submitTriage.rejected', () => {
    const triageSlice = require('../store/triageSlice');
    const state = triageSlice.default(
      undefined,
      triageSlice.submitTriage.rejected(
        new Error('Network error'),
        'test',
        record,
      ),
    );
    expect(state.submitting).toBe(false);
    expect(state.error).toBe('Network error');
  });
});
