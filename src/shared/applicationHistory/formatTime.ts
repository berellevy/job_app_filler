export function formatHistoryTimestamp(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) {
    return iso
  }
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date)
}

export function pluralizeRuns(count: number): string {
  return `${count} ${count === 1 ? 'run' : 'runs'}`
}
