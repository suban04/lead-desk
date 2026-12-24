const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

// Midnight in India for the day that contains `date`, on any server timezone.
export function istDayStart(date) {
  const ymd = new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
  return new Date(`${ymd}T00:00:00+05:30`);
}