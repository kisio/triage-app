import { TriageRecord } from '../types';

function simulateNetworkDelay(): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, 1500 + Math.random() * 1000));
}

function simulateRandomFailure(): boolean {
  return Math.random() < 0.3;
}

export async function submitTriageRecord(record: TriageRecord): Promise<{ success: boolean; id: string }> {
  await simulateNetworkDelay();

  if (simulateRandomFailure()) {
    throw new Error('Network request failed: server unavailable');
  }

  return { success: true, id: record.id };
}

export async function batchSubmitTriageRecords(
  records: TriageRecord[],
): Promise<{ success: boolean; failed: string[] }> {
  await simulateNetworkDelay();

  const failed: string[] = [];
  for (const record of records) {
    if (simulateRandomFailure()) {
      failed.push(record.id);
    }
  }

  return { success: failed.length === 0, failed };
}
