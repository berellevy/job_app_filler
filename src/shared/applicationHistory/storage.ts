import {
  APPLICATION_RUNS_STORAGE_KEY,
  HISTORY_SCHEMA_VERSION,
  JOB_POSTINGS_STORAGE_KEY,
} from './constants'
import { hydrateRunForView, stripRunStoredMarkdown } from './markdownSnapshot'
import { sanitizePosting, sanitizeRun } from './sanitize'
import type {
  ApplicationHistoryStore,
  ApplicationRunSnapshot,
  JobPostingRecord,
  StorageAdapter,
  VersionedHistoryPayload,
} from './types'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function createMemoryStorage(
  initial: Record<string, unknown> = {}
): StorageAdapter {
  const data: Record<string, unknown> = { ...initial }
  return {
    async get(keys: string[]): Promise<Record<string, unknown>> {
      const result: Record<string, unknown> = {}
      keys.forEach((key) => {
        if (key in data) {
          result[key] = data[key]
        }
      })
      return result
    },
    async set(values: Record<string, unknown>): Promise<void> {
      Object.assign(data, values)
    },
    async remove(keys: string[]): Promise<void> {
      keys.forEach((key) => {
        delete data[key]
      })
    },
  }
}

export function createChromeLocalStorage(): StorageAdapter {
  return {
    async get(keys: string[]): Promise<Record<string, unknown>> {
      const result = await chrome.storage.local.get(keys)
      return result as Record<string, unknown>
    },
    async set(values: Record<string, unknown>): Promise<void> {
      await chrome.storage.local.set(values)
    },
    async remove(keys: string[]): Promise<void> {
      await chrome.storage.local.remove(keys)
    },
  }
}

function unwrapRecords(value: unknown): Record<string, unknown> {
  if (!isRecord(value)) {
    return {}
  }
  if (
    typeof value.schemaVersion === 'number' &&
    isRecord(value.records)
  ) {
    return value.records
  }
  return value
}

function asPostingMap(value: unknown): Record<string, JobPostingRecord> {
  const records = unwrapRecords(value)
  const postings: Record<string, JobPostingRecord> = {}
  Object.entries(records).forEach(([key, record]) => {
    if (isRecord(record) && typeof record.postingKey === 'string') {
      postings[key] = sanitizePosting(record as unknown as JobPostingRecord)
    }
  })
  return postings
}

function asRunMap(value: unknown): Record<string, ApplicationRunSnapshot> {
  const records = unwrapRecords(value)
  const runs: Record<string, ApplicationRunSnapshot> = {}
  Object.entries(records).forEach(([key, record]) => {
    if (isRecord(record) && typeof record.runId === 'string') {
      runs[key] = sanitizeRun(record as unknown as ApplicationRunSnapshot)
    }
  })
  return runs
}

function versioned<T>(records: T): VersionedHistoryPayload<T> {
  return {
    schemaVersion: HISTORY_SCHEMA_VERSION,
    records,
  }
}

export async function loadHistoryStore(
  storage: StorageAdapter
): Promise<ApplicationHistoryStore> {
  const result = await storage.get([
    JOB_POSTINGS_STORAGE_KEY,
    APPLICATION_RUNS_STORAGE_KEY,
  ])
  const postings = asPostingMap(result[JOB_POSTINGS_STORAGE_KEY])
  const rawRuns = asRunMap(result[APPLICATION_RUNS_STORAGE_KEY])
  const runs: Record<string, ApplicationRunSnapshot> = {}
  Object.values(rawRuns).forEach((run) => {
    runs[run.runId] = hydrateRunForView(run, postings[run.postingKey])
  })
  return { postings, runs }
}

export async function persistHistoryStore(
  storage: StorageAdapter,
  store: ApplicationHistoryStore
): Promise<void> {
  const storedRuns: Record<string, ApplicationRunSnapshot> = {}
  Object.values(store.runs).forEach((run) => {
    storedRuns[run.runId] = stripRunStoredMarkdown(run)
  })
  await storage.set({
    [JOB_POSTINGS_STORAGE_KEY]: versioned(store.postings),
    [APPLICATION_RUNS_STORAGE_KEY]: versioned(storedRuns),
  })
}
