export enum TriageStatus {
  Pending = 'Pending',
  InTransit = 'In-Transit',
}

export interface TriageRecord {
  id: string;
  patientName: string;
  conditionDescription: string;
  priorityLevel: 1 | 2 | 3 | 4 | 5;
  status: TriageStatus;
  createdAt: string;
  synced: boolean;
}

export interface SyncQueueItem {
  record: TriageRecord;
  retryCount: number;
  lastAttempt: string | null;
}

export interface TriageFormData {
  patientName: string;
  conditionDescription: string;
  priorityLevel: number | null;
  status: TriageStatus;
}
