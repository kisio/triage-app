# Paramedic Triage Intake Application

A high-performance, offline-first mobile application for emergency medical triage intake, built with React Native (Expo) and TypeScript.

## Architecture

### Tech Stack
- **Framework**: React Native via Expo SDK 57
- **Language**: TypeScript
- **State Management**: Redux Toolkit (with `createAsyncThunk`)
- **Local Persistence**: AsyncStorage
- **Connectivity**: `@react-native-community/netinfo`
- **UI**: React Native Paper

### Project Structure
```
src/
├── components/       # UI components (decoupled from data logic)
│   ├── TriageForm.tsx
│   ├── SyncStatusIndicator.tsx
│   ├── SubmittedRecords.tsx
│   └── RecordsTabs.tsx
├── features/         # Feature modules
├── services/         # Data layer (persistence, API, sync)
│   ├── api.ts         # Mock API with simulated delay/failures
│   ├── storage.ts     # AsyncStorage persistence layer
│   └── syncEngine.ts  # Background sync queue
├── store/            # Redux store & slices
│   ├── index.ts
│   ├── hooks.ts
│   └── triageSlice.ts
├── types/
│   └── index.ts
└── __tests__/        # Unit tests
```

## Sync Queue Architecture

The offline-first engine follows this flow:

```
User submits form
       │
       ▼
┌──────────────────┐
│ Redux Thunk      │
│ (submitTriage)   │
└──────┬───────────┘
       │
       ├── 1. Save record to AsyncStorage immediately
       ├── 2. Check connection status
       │     ├── Online → Attempt API call
       │     │            ├── Success → record.synced = true
       │     │            └── Fail → add to sync queue
       │     └── Offline → add to sync queue
       │
       ▼
┌──────────────────┐
│ Sync Engine      │
│ (NetInfo listener)│
└──────────────────┘
       │
       ├── Listens for connectivity restoration
       ├── On reconnect: processes queue
       │     ├── Batch uploads pending records (with 30% simulated failure)
       │     └── Removes synced records from queue
       ├── Retries failed records (increments retryCount)
       └── Dispatch state updates to Redux
```

### Key Design Decisions
- **UI ↔ Data Decoupling**: Components never call AsyncStorage or the sync engine directly. All data flows through Redux.
- **Immediate Persistence**: Records are saved to AsyncStorage before any API call attempt.
- **Idempotent Sync**: The sync engine uses a `isSyncing` flag to prevent concurrent syncs.
- **Partial Failure Handling**: Batch sync reports which records failed; only successful records are removed from the queue.
- **Mock API**: `api.ts` simulates a 1.5-2.5s network delay and 30% random failure rate.

## Validation & Hazard Color-Coding

- **Priority 1-2**: Deep red/orange styling on priority buttons, submit button, and record cards (left border accent).
- **Validation rules**: Patient name required, condition description required, priority level must be selected.

## Setup Instructions

```bash
# Install dependencies
npm install

# Start Expo development server
npm start

# Run on Android
npm run android

# Run on iOS
npm run ios

# Run tests
npm test
```

### Testing the Offline Sync
1. Launch the app on a physical device or emulator
2. Enable Airplane Mode
3. Submit triage records (they will be saved locally with "Pending" sync status)
4. Disable Airplane Mode
5. Watch records auto-sync — the sync indicator changes from "Offline" to "Syncing" to "Online"

## Tests

20 unit tests across 3 test suites:

| Suite | Tests | Description |
|-------|-------|-------------|
| `storage.test.ts` | 7 | AsyncStorage CRUD, sync queue operations, retry count |
| `triageSlice.test.ts` | 7 | Redux state transitions, offline submission, sync status |
| `syncEngine.test.ts` | 6 | Queue processing, partial failure, concurrent sync prevention |
