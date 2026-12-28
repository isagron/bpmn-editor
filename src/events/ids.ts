let eventSeq = 0;
let transactionSeq = 0;

export function createEventId(): string {
  eventSeq += 1;
  return `evt_${Date.now().toString(36)}_${eventSeq}`;
}

export function createTransactionId(): string {
  transactionSeq += 1;
  return `tx_${Date.now().toString(36)}_${transactionSeq}`;
}

/** Test helper: resets the counters so fixtures stay stable. */
export function resetIdCounters(): void {
  eventSeq = 0;
  transactionSeq = 0;
}
