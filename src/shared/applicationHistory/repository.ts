import { MAX_STORED_RUNS } from './constants'
import {
  hashJobDescription,
  hydrateRunForView,
  stripRunStoredMarkdown,
} from './markdownSnapshot'
import { sanitizePosting, sanitizeRun } from './sanitize'
import { loadHistoryStore, persistHistoryStore } from './storage'
import type {
  ApplicationHistoryStore,
  ApplicationRunSnapshot,
  JobPostingRecord,
  StorageAdapter,
} from './types'

export interface UpsertRunInput {
  run: ApplicationRunSnapshot
  posting: Omit<
    JobPostingRecord,
    'firstSeenAt' | 'lastFilledAt' | 'latestRunId' | 'runIds'
  > & {
    firstSeenAt?: string
    lastFilledAt?: string
  }
}

function pruneOldestRuns(store: ApplicationHistoryStore): void {
  const runs = Object.values(store.runs).sort((a, b) =>
    a.triggeredAt.localeCompare(b.triggeredAt)
  )
  while (runs.length > MAX_STORED_RUNS) {
    const oldest = runs.shift()
    if (!oldest) {
      break
    }
    delete store.runs[oldest.runId]
    const posting = store.postings[oldest.postingKey]
    if (posting) {
      posting.runIds = posting.runIds.filter((id) => id !== oldest.runId)
      if (posting.runIds.length === 0) {
        delete store.postings[oldest.postingKey]
      } else if (posting.latestRunId === oldest.runId) {
        posting.latestRunId = posting.runIds[posting.runIds.length - 1] ?? ''
      }
    }
  }
}

export async function upsertFillRun(
  storage: StorageAdapter,
  input: UpsertRunInput
): Promise<{ posting: JobPostingRecord; run: ApplicationRunSnapshot }> {
  const store = await loadHistoryStore(storage)
  const run = sanitizeRun(input.run)
  const existing = store.postings[run.postingKey]
  const now = run.completedAt || run.triggeredAt
  const posting: JobPostingRecord = sanitizePosting({
    postingKey: run.postingKey,
    atsType: input.posting.atsType,
    companyName: input.posting.companyName || existing?.companyName || '',
    companySlug: input.posting.companySlug || existing?.companySlug || '',
    externalJobId: input.posting.externalJobId || existing?.externalJobId || '',
    jobTitle: input.posting.jobTitle || existing?.jobTitle || '',
    location: input.posting.location || existing?.location || '',
    canonicalUrl: input.posting.canonicalUrl || existing?.canonicalUrl || '',
    firstSeenAt: existing?.firstSeenAt || input.posting.firstSeenAt || run.triggeredAt,
    lastFilledAt: now,
    latestRunId: run.runId,
    runIds: existing
      ? existing.runIds.includes(run.runId)
        ? existing.runIds
        : [...existing.runIds, run.runId]
      : [run.runId],
    latestJobDescriptionMarkdown:
      run.jobDescriptionMarkdown ||
      input.posting.latestJobDescriptionMarkdown ||
      existing?.latestJobDescriptionMarkdown ||
      '',
    jdHash: '',
  })
  posting.jdHash = hashJobDescription(posting.latestJobDescriptionMarkdown)

  store.postings[posting.postingKey] = posting
  store.runs[run.runId] = stripRunStoredMarkdown(run)
  pruneOldestRuns(store)
  await persistHistoryStore(storage, store)
  return {
    posting,
    run: hydrateRunForView(store.runs[run.runId], posting),
  }
}

export async function updateRunAnswers(
  storage: StorageAdapter,
  runId: string,
  answers: ApplicationRunSnapshot['answers'],
  extras?: Partial<Pick<ApplicationRunSnapshot, 'pageSnapshotMarkdown' | 'completedAt'>>
): Promise<ApplicationRunSnapshot | null> {
  const store = await loadHistoryStore(storage)
  const existing = store.runs[runId]
  if (!existing) {
    return null
  }
  const updated = sanitizeRun({
    ...existing,
    answers,
    pageSnapshotMarkdown:
      extras?.pageSnapshotMarkdown ?? existing.pageSnapshotMarkdown,
    completedAt: extras?.completedAt ?? existing.completedAt,
  })
  store.runs[runId] = stripRunStoredMarkdown(updated)
  await persistHistoryStore(storage, store)
  return hydrateRunForView(store.runs[runId], store.postings[updated.postingKey])
}

export async function getRun(
  storage: StorageAdapter,
  runId: string
): Promise<ApplicationRunSnapshot | null> {
  const store = await loadHistoryStore(storage)
  return store.runs[runId] ?? null
}

export async function listRuns(
  storage: StorageAdapter
): Promise<ApplicationRunSnapshot[]> {
  const store = await loadHistoryStore(storage)
  return Object.values(store.runs).sort((a, b) =>
    b.triggeredAt.localeCompare(a.triggeredAt)
  )
}

export async function listPostings(
  storage: StorageAdapter
): Promise<JobPostingRecord[]> {
  const store = await loadHistoryStore(storage)
  return Object.values(store.postings).sort((a, b) =>
    b.lastFilledAt.localeCompare(a.lastFilledAt)
  )
}

export async function deleteRun(
  storage: StorageAdapter,
  runId: string
): Promise<void> {
  const store = await loadHistoryStore(storage)
  const run = store.runs[runId]
  if (!run) {
    return
  }
  delete store.runs[runId]
  const posting = store.postings[run.postingKey]
  if (posting) {
    posting.runIds = posting.runIds.filter((id) => id !== runId)
    if (posting.runIds.length === 0) {
      delete store.postings[run.postingKey]
    } else if (posting.latestRunId === runId) {
      const remaining = posting.runIds
        .map((id) => store.runs[id])
        .filter((item): item is ApplicationRunSnapshot => Boolean(item))
        .sort((a, b) => b.triggeredAt.localeCompare(a.triggeredAt))
      posting.latestRunId = remaining[0]?.runId ?? posting.runIds[0] ?? ''
      posting.lastFilledAt = remaining[0]?.completedAt || remaining[0]?.triggeredAt || posting.lastFilledAt
    }
  }
  await persistHistoryStore(storage, store)
}

export async function deletePosting(
  storage: StorageAdapter,
  postingKey: string
): Promise<void> {
  const store = await loadHistoryStore(storage)
  const posting = store.postings[postingKey]
  if (!posting) {
    return
  }
  posting.runIds.forEach((runId) => {
    delete store.runs[runId]
  })
  delete store.postings[postingKey]
  await persistHistoryStore(storage, store)
}

export async function loadFullHistory(
  storage: StorageAdapter
): Promise<ApplicationHistoryStore> {
  return loadHistoryStore(storage)
}
