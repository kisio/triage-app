# Paramedic Triage Intake Application

A high-performance, offline-first mobile application for emergency medical triage intake. Built for field paramedics operating in high-stress, time-critical environments where cellular network coverage is often unstable or nonexistent. The application guarantees that **no triage data is ever lost** when connectivity drops.

**Tech Stack**: React Native (Expo SDK 57) · TypeScript · Redux Toolkit · AsyncStorage · `@react-native-community/netinfo` · React Native Paper

---

## Table of Contents

- [Architectural Choices](#architectural-choices)
- [Sync Queue — How It Works](#sync-queue--how-it-works)
- [Code Structure & Separation of Concerns](#code-structure--separation-of-concerns)
- [Offline-First Resilience Engine — Deep Dive](#offline-first-resilience-engine--deep-dive)
- [Form UI & Hazard Color-Coding](#form-ui--hazard-color-coding)
- [State Management](#state-management)
- [Mock API Simulation](#mock-api-simulation)
- [Testing Strategy](#testing-strategy)
- [Setup Instructions](#setup-instructions)
- [Demonstrating Offline Sync](#demonstrating-offline-sync)

---

## Architectural Choices

### Why React Native (Expo) over Flutter

The assessment allowed either Flutter or React Native. React Native with Expo was chosen for:

| Factor | Decision |
|--------|----------|
| **Rapid prototyping** | Expo provides out-of-the-box tooling (Metro bundler, OTA updates, EAS Build) |
| **TypeScript** | Native type safety across the entire stack — Redux, services, components |
| **Ecosystem maturity** | `netinfo`, `AsyncStorage`, `redux-toolkit` are battle-tested in production offline-first apps |
| **Testing** | jest + ts-jest provide fast, familiar unit testing without emulators |

### Why AsyncStorage over WatermelonDB / MMKV / SQLite

| Option | Verdict |
|--------|---------|
| **AsyncStorage** | Chosen — simple key-value API, zero native setup with Expo, sufficient for ~1000 triage records |
| WatermelonDB / SQLite | Overkill for flat triage records — relational queries are unnecessary; sync queue is a simple FIFO list |
| MMKV | Requires native module linking (Expo dev client); faster but adds build complexity without measurable benefit at this scale |

AsyncStorage's async API integrates naturally with Redux thunks. Each record is serialized as JSON and stored under two keys: `@triage_records` (all records) and `@triage_pending_sync` (unsynced queue items).

### Why Redux Toolkit over Context API / Zustand

| Requirement | Redux Toolkit provides |
|-------------|----------------------|
| **Offline-first async flows** | `createAsyncThunk` models the three-phase lifecycle: submit → save locally → attempt API → enqueue if offline |
| **Predictable state** | Single store with explicit reducers; the entire app state (records, sync queue depth, connection status, submission loading) is a single serializable object |
| **Middleware** | Redux devtools for debugging sync queue state transitions |
| **Decoupling** | Components read via selectors, never touch storage or netinfo directly |

### Why Not a Service Worker / Background Fetch

For a React Native mobile app, `NetInfo.addEventListener` provides real-time connectivity callbacks. The sync engine runs in-process (not as a Web Worker or native service), which is appropriate because:

- Triage records are small JSON payloads (sub-1 KB each)
- Sync completes in under 3 seconds for typical batch sizes
- The `isSyncing` guard prevents concurrent syncs without needing shared worker state

---

## Sync Queue — How It Works

The sync queue is the core architectural guarantee: **a record is never lost after the user taps Submit**.

### Lifecycle of a Triage Record

```
User taps "Submit Triage Record"
              │
              ▼
   ┌──────────────────────┐
   │  Redux Thunk fires   │  submitTriage (createAsyncThunk)
   │  submitTriage.pending│  → Redux state: submitting = true
   └──────────┬───────────┘
              │
              ▼
   ┌──────────────────────┐
   │  1. Save to disk     │  saveRecord() → AsyncStorage.setItem
   │  (BEFORE any net op) │  Writes to @triage_records key
   └──────────┬───────────┘
              │
              ▼
   ┌──────────────────────┐
   │  2. Check NetInfo    │  Read from Redux store's connectionStatus
   │                      │  (updated in real-time by SyncEngine)
   └──────┬───────────────┘
          │
    ┌─────┴─────┐
    │           │
    ▼           ▼
 ONLINE      OFFLINE
    │           │
    ▼           ▼
┌────────┐ ┌──────────┐
│POST API│ │ Enqueue  │
│attempt │ │ locally  │
└───┬────┘ └────┬─────┘
    │           │
    ▼           ▼
┌──────┐  ┌───────────────┐
│ Succeed? │ addToSyncQueue()  │
│  Yes/No  │ Writes to         │
└──┬───┘   │ @triage_pending   │
   │       │ _sync key         │
   ▼       └───────────────────┘
┌────────┐
│ synced │
│ = true │  (or false if API failed)
└────────┘
```

### Sync Engine — Reconnection Processing

The `syncEngine.ts` service owns a `NetInfo.addEventListener` subscription:

```
┌─────────────────────────────────────┐
│           SyncEngine                │
│                                     │
│  startSyncEngine()                  │
│    ├── Subscribe to NetInfo         │
│    │   └── addEventListener(cb)     │
│    ├── On connect:                  │
│    │   ├── dispatch(online)         │
│    │   └── processSyncQueue()       │
│    └── On disconnect:               │
│        └── dispatch(offline)        │
│                                     │
│  processSyncQueue()                 │
│    ├── if (isSyncing) return        │
│    ├── isSyncing = true             │
│    ├── Read @triage_pending_sync    │
│    ├── Call batchSubmitTriage()     │
│    │   └── Mock: 2s delay + 30%    │
│    │       failure per record       │
│    ├── On result:                   │
│    │   ├── For each succeeded:      │
│    │   │   ├── markRecordSynced()   │
│    │   │   ├── dispatch(addSynced)  │
│    │   │   └── removeFromQueue()    │
│    │   ├── For each failed:         │
│    │   │   └── updateRetryCount()   │
│    └── isSyncing = false            │
└─────────────────────────────────────┘
```

### Guarantees

1. **No data loss**: `saveRecord()` is called *synchronously within the thunk* before any network operation. Whether the API call succeeds or fails, or the device is offline, the record exists on disk.
2. **Auto-resume on reconnect**: `NetInfo.addEventListener` fires the moment the device regains connectivity. No polling, no user gesture required.
3. **Idempotent processing**: The `isSyncing` boolean guard prevents the queue from being drained twice concurrently (e.g., if two rapid toggles occur).
4. **Partial failure tolerance**: Batch upload reports which `recordId`s failed. Only successful records are removed from the queue; failed ones get their `retryCount` incremented and remain for the next sync cycle.

### Device Lifecycle Handling

| Scenario | Behavior |
|----------|----------|
| App minimized (background) | NetInfo subscription continues on iOS/Android; sync processes when connectivity changes |
| App killed | AsyncStorage persists; on next launch, `loadRecords()` reads the full `@triage_records` list and `@triage_pending_sync` queue |
| App relaunched while offline | `startSyncEngine()` calls `NetInfo.fetch()` immediately; detects offline state, sets indicator |
| App relaunched while online | Same fetch → detects online → automatically calls `processSyncQueue()` |

---

## Code Structure & Separation of Concerns

```
triage-app/
├── App.tsx                     # Root: ReduxProvider → PaperProvider → AppContent
│
├── src/
│   ├── types/
│   │   └── index.ts            # TriageRecord, SyncQueueItem, TriageStatus enum
│   │
│   ├── store/
│   │   ├── index.ts            # configureStore({ reducer: { triage } })
│   │   ├── hooks.ts            # Typed useAppDispatch / useAppSelector
│   │   └── triageSlice.ts      # Redux slice: state, reducers, async thunks
│   │
│   ├── services/
│   │   ├── api.ts              # Mock API: submitTriageRecord, batchSubmitTriageRecords
│   │   ├── storage.ts          # AsyncStorage: CRUD + sync queue operations
│   │   └── syncEngine.ts       # NetInfo listener + queue processor (no UI imports)
│   │
│   ├── components/
│   │   ├── TriageForm.tsx       # Form UI (no direct storage/api calls)
│   │   ├── SyncStatusIndicator.tsx  # Reads from Redux only
│   │   ├── SubmittedRecords.tsx      # Reads from Redux only
│   │   └── RecordsTabs.tsx          # Tab switcher (pure layout)
│   │
│   └── __tests__/
│       ├── storage.test.ts      # 7 tests
│       ├── triageSlice.test.ts   # 7 tests
│       └── syncEngine.test.ts    # 6 tests
```

### Decoupling Rules Enforced

```
┌──────────────────────────────────────────────────┐
│                   COMPONENTS                      │
│  TriageForm · SyncStatusIndicator · RecordsTabs   │
│         ↕ dispatch/selector (Redux) ↕             │
├──────────────────────────────────────────────────┤
│                   STORE                           │
│  triageSlice.ts → createAsyncThunk                │
│         ↕ calls services ↕                        │
├──────────────────────────────────────────────────┤
│                   SERVICES                        │
│  storage.ts · api.ts · syncEngine.ts              │
│  (No React/JSX imports, no UI dependencies)       │
└──────────────────────────────────────────────────┘
```

- **Components** never import `services/storage`, `services/api`, or `services/syncEngine`.
- **Services** never import React, `react-native-paper`, or any UI component.
- **Redux Slice** (middle layer) orchestrates: components dispatch actions → thunks call services → services return results → thunks update state → components re-render.

This means you could swap AsyncStorage for WatermelonDB, or replace the mock API with real `fetch()` calls, without changing a single line in `components/`.

---

## Offline-First Resilience Engine — Deep Dive

### Submission Path (src/store/triageSlice.ts)

```typescript
export const submitTriage = createAsyncThunk(
  'triage/submit',
  async (record: TriageRecord, { getState }) => {
    // Step 1: Persist immediately — before any network check
    await saveRecord(record);

    // Step 2: Read current connection status from Redux
    // (kept in sync by syncEngine's NetInfo listener)
    const state = getState() as { triage: TriageState };

    if (state.triage.connectionStatus === 'offline') {
      // Step 3a: Offline → queue it
      await addToSyncQueue(record);
      return { record, synced: false };
    }

    // Step 3b: Online → attempt API call
    try {
      await submitTriageRecord(record);
      return { record, synced: true };
    } catch {
      // API failed despite being online → queue for retry
      await addToSyncQueue(record);
      return { record, synced: false };
    }
  },
);
```

### Sync Queue Storage (src/services/storage.ts)

Two keys in AsyncStorage:

| Key | Content | Purpose |
|-----|---------|---------|
| `@triage_records` | `TriageRecord[]` | Full record history, displayed in Records tab |
| `@triage_pending_sync` | `SyncQueueItem[]` | Outbound queue: `{ record, retryCount, lastAttempt }` |

Operations:
- `saveRecord()` — writes to `@triage_records` (always, unconditionally)
- `addToSyncQueue()` — appends to `@triage_pending_sync`
- `removeFromSyncQueue(ids)` — filters out successfully synced IDs
- `getPendingSyncCount()` — used by the indicator badge

### Sync Engine Lifecycle (src/services/syncEngine.ts)

```typescript
// Called once from App.tsx useEffect
export function startSyncEngine(): void {
  // 1. Set initial state
  store.dispatch(updateSyncStatus({ status: 'offline' }));

  // 2. Subscribe to connectivity changes
  unsubscribe = NetInfo.addEventListener(state => {
    const connected = state.isConnected && state.isInternetReachable !== false;
    store.dispatch(updateSyncStatus({ status: connected ? 'online' : 'offline' }));
    if (connected) processSyncQueue();
  });

  // 3. Fetch current state immediately
  NetInfo.fetch().then(state => {
    const connected = state.isConnected && state.isInternetReachable !== false;
    store.dispatch(updateSyncStatus({ status: connected ? 'online' : 'offline' }));
    if (connected) processSyncQueue();
  });
}
```

### Concurrency Guard

```typescript
let isSyncing = false;

async function processSyncQueue(): Promise<void> {
  if (isSyncing) return;  // ← prevents concurrent queue drains
  isSyncing = true;
  try {
    // ... batch upload, remove synced, retry failed ...
  } finally {
    isSyncing = false;
  }
}
```

---

## Form UI & Hazard Color-Coding

### Priority Color Scheme

| Priority | Color | Hex | Visual Treatment |
|----------|-------|-----|------------------|
| 1 (Critical) | Deep Red | `#991b1b` | Button background, left card border, "CRITICAL" tag |
| 2 (Critical) | Red | `#b91c1c` | Button background, left card border, "CRITICAL" tag |
| 3 (Urgent) | Orange | `#c2410c` | Button background |
| 4 (Moderate) | Blue | `#2563eb` | Button background |
| 5 (Minor) | Green | `#16a34a` | Button background |

### Validation Rules

| Field | Rule | Error Message |
|-------|------|---------------|
| Patient Name | Must be non-empty (trimmed) | "Patient name is required" |
| Condition Description | Must be non-empty (trimmed) | "Condition description is required" |
| Priority Level | Must be selected (1–5) | "Priority level must be selected" |

### Error Display

- Inline errors appear below each invalid field (red text, 12px)
- A submission error banner appears above the Submit button when the Redux thunk rejects
- The Submit button shows a loading spinner and is disabled while `submitting === true`

---

## State Management

### Redux State Shape

```typescript
interface TriageState {
  records: TriageRecord[];          // All submitted records (newest first)
  pendingSync: number;              // Depth of @triage_pending_sync queue
  connectionStatus: 'online' | 'offline' | 'syncing';
  submitting: boolean;              // Form submission in progress
  error: string | null;            // Last submission error message
}
```

### Actions (Reducers)

| Action | Trigger | Effect |
|--------|---------|--------|
| `submitTriage.pending` | User taps Submit | `submitting = true`, `error = null` |
| `submitTriage.fulfilled` | Save + (API success \| offline queue) | `submitting = false`, record added to `records[]`, `pendingSync++` if not synced |
| `submitTriage.rejected` | Thunk throws unexpectedly | `submitting = false`, `error = message` |
| `updateSyncStatus` | NetInfo callback in syncEngine | Sets `connectionStatus` |
| `addSyncedRecord` | syncEngine processes a record successfully | Marks `record.synced = true` |
| `setPendingSync` | syncEngine recalculates queue depth | Sets `pendingSync` |
| `clearError` | (Manual/dismiss) | Sets `error = null` |
| `loadRecords.fulfilled` | App mount | Hydrates `records[]` and `pendingSync` from disk |

---

## Mock API Simulation

### File: `src/services/api.ts`

```typescript
// 1.5–2.5 second simulated network latency
function simulateNetworkDelay(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 1500 + Math.random() * 1000));
}

// 30% random failure rate per record
function simulateRandomFailure(): boolean {
  return Math.random() < 0.3;
}
```

Two exported functions:

| Function | Behavior |
|----------|----------|
| `submitTriageRecord(record)` | Single record POST (1.5–2.5s delay, 30% failure) |
| `batchSubmitTriageRecords(records)` | Batch POST simulating per-record failures; returns `{ success, failed: string[] }` |

This proves the sync queue works: some records fail and remain queued, others succeed and are removed.

---

## Testing Strategy

### 20 Unit Tests — 3 Suites

| Suite | Tests | What It Covers |
|-------|-------|----------------|
| `storage.test.ts` | 7 | AsyncStorage CRUD (`saveRecord`, `getRecords`), sync queue enqueue/dequeue, `updateRetryCount`, `markRecordSynced`, `getPendingSyncCount`, empty-state behavior |
| `triageSlice.test.ts` | 7 | Redux initial state, `updateSyncStatus`, `submitTriage.pending`/`.fulfilled`/`.rejected`, `addSyncedRecord`, `setPendingSync`, `clearError`, offline submission flow through `store.dispatch()` |
| `syncEngine.test.ts` | 6 | `startSyncEngine`/`stopSyncEngine` lifecycle, queue processing on reconnect, partial failure (failed records remain with incremented retry), concurrency guard (double `triggerSync`), empty queue no-op |

### Test Infrastructure

- **ts-jest** transforms TypeScript without needing Babel
- **Manual mocks** for `@react-native-async-storage/async-storage` (in-memory object) and `@react-native-community/netinfo` (controllable listener array)
- **Real Redux store** instantiated in slice tests to verify thunk dispatch chains end-to-end

### Running Tests

```bash
npm test
```

Expected output: `Test Suites: 3 passed, 3 total · Tests: 20 passed, 20 total`

---

## Setup Instructions

### Prerequisites

- Node.js ≥ 18
- npm ≥ 8
- Expo Go (on iOS/Android) for physical device testing — or Xcode/Android Studio for emulators

### Quick Start

```bash
# 1. Clone the repository
git clone <repository-url>
cd triage-app

# 2. Install dependencies
npm install

# 3. Start the Expo development server
npm start

# 4. Open the app
#    - Press 'w' to open in web browser (requires react-dom + react-native-web)
#    - Press 'a' to open in Android emulator
#    - Press 'i' to open in iOS simulator
#    - Scan QR code with Expo Go on your phone

# 5. Run tests
npm test
```

### Web Support

The project includes `react-dom` and `react-native-web` for browser-based development. The web version shows the full triage form and sync indicator, making it ideal for quick visual testing without a mobile device.

---

## Demonstrating Offline Sync

### Steps to Verify (Physical Device or Emulator)

1. Launch the app
2. Observe the **sync status indicator** in the top-right corner (shows "Online" initially)
3. Enable **Airplane Mode** on your device
4. Submit 2–3 triage records:
   - Fill in patient name, condition, priority
   - Tap "Submit Triage Record"
   - Observe: each record appears in the Records tab with a red **"Pending"** chip
   - The indicator shows **"Offline — Queueing"** with a badge count
5. **Disable Airplane Mode**
6. Observe:
   - The indicator changes to **"Syncing..."** (orange)
   - After 1.5–2.5 seconds (simulated API delay), the indicator returns to **"Online"**
   - The badge count drops to zero
   - Records now show a green **"Synced"** chip
7. (Optional) To see partial failure behavior: restart the app with poor connectivity; the 30% mock failure rate means some records may retry

### Sync Status Indicators

| State | Color | Meaning |
|-------|-------|---------|
| Online | Green `#16a34a` | Connected; submissions go direct to API |
| Offline — Queueing | Red `#dc2626` | No connectivity; submissions queued locally |
| Syncing... | Orange `#ea580c` | Actively uploading queued records |
| Badge count | On indicator | Number of records awaiting sync |
