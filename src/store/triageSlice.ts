import { createSlice, createAsyncThunk, PayloadAction } from '@reduxjs/toolkit';
import { TriageRecord, TriageStatus } from '../types';
import { saveRecord, addToSyncQueue, getRecords } from '../services/storage';
import { submitTriageRecord } from '../services/api';
import { getPendingSyncCount } from '../services/storage';

interface TriageState {
  records: TriageRecord[];
  pendingSync: number;
  connectionStatus: 'online' | 'offline' | 'syncing';
  submitting: boolean;
  error: string | null;
}

const initialState: TriageState = {
  records: [],
  pendingSync: 0,
  connectionStatus: 'offline',
  submitting: false,
  error: null,
};

export const submitTriage = createAsyncThunk(
  'triage/submit',
  async (record: TriageRecord, { getState }) => {
    await saveRecord(record);

    const state = getState() as { triage: TriageState };

    if (state.triage.connectionStatus === 'offline') {
      await addToSyncQueue(record);
      return { record, synced: false };
    }

    try {
      await submitTriageRecord(record);
      return { record, synced: true };
    } catch {
      await addToSyncQueue(record);
      return { record, synced: false };
    }
  },
);

export const loadRecords = createAsyncThunk(
  'triage/loadRecords',
  async () => {
    const records = await getRecords();
    const pendingSync = await getPendingSyncCount();
    return { records, pendingSync };
  },
);

const triageSlice = createSlice({
  name: 'triage',
  initialState,
  reducers: {
    updateSyncStatus(
      state,
      action: PayloadAction<{ status: 'online' | 'offline' | 'syncing' }>,
    ) {
      state.connectionStatus = action.payload.status;
    },
    addSyncedRecord(state, action: PayloadAction<string>) {
      const record = state.records.find(r => r.id === action.payload);
      if (record) {
        record.synced = true;
      }
    },
    setPendingSync(state, action: PayloadAction<number>) {
      state.pendingSync = action.payload;
    },
    clearError(state) {
      state.error = null;
    },
  },
  extraReducers: builder => {
    builder
      .addCase(submitTriage.pending, state => {
        state.submitting = true;
        state.error = null;
      })
      .addCase(submitTriage.fulfilled, (state, action) => {
        state.submitting = false;
        state.records.unshift(action.payload.record);
        if (!action.payload.synced) {
          state.pendingSync += 1;
        }
      })
      .addCase(submitTriage.rejected, (state, action) => {
        state.submitting = false;
        state.error = action.error.message || 'Failed to submit triage record';
      })
      .addCase(loadRecords.fulfilled, (state, action) => {
        state.records = action.payload.records;
        state.pendingSync = action.payload.pendingSync;
      });
  },
});

export const { updateSyncStatus, addSyncedRecord, setPendingSync, clearError } =
  triageSlice.actions;
export default triageSlice.reducer;
