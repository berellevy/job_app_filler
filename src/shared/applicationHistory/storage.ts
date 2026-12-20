import {
  APPLICATION_RUNS_STORAGE_KEY,
  JOB_POSTINGS_STORAGE_KEY,
} from './constants'
import type {
  ApplicationHistoryStore,
  ApplicationRunSnapshot,
  JobPostingRecord,
  StorageAdapter,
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

function asPostingMap(value: unknown): Record<string, JobPostingRecord> {
  if (!isRecord(value)) {
    return {}
  }
  const postings: Record<string, JobPostingRecord> = {}
  Object.entries(value).forEach(([key, record]) => {
    if (isRecord(record) && typeof record.postingKey === 'string') {
      postings[key] = record as unknown as JobPostingRecord
    }
  })
  return postings
}

function asRunMap(value: unknown): Record<string, ApplicationRunSnapshot> {
  if (!isRecord(value)) {
    return {}
  }
  const runs: Record<string, ApplicationRunSnapshot> = {}
  Object.entries(value).forEach(([key, record]) => {
    if (isRecord(record) && typeof record.runId === 'string') {
      runs[key] = record as unknown as ApplicationRunSnapshot
    }
  })
  return runs
}

export async function loadHistoryStore(
  storage: StorageAdapter
): Promise<ApplicationHistoryStore> {
  const result = await storage.get([
    JOB_POSTINGS_STORAGE_KEY,
    APPLICATION_RUNS_STORAGE_KEY,
  ])
  return {
    postings: asPostingMap(result[JOB_POSTINGS_STORAGE_KEY]),
    runs: asRunMap(result[APPLICATION_RUNS_STORAGE_KEY]),
  }
}

export async function persistHistoryStore(
  storage: StorageAdapter,
  store: ApplicationHistoryStore
): Promise<void> {
  await storage.set({
    [JOB_POSTINGS_STORAGE_KEY]: store.postings,
    [APPLICATION_RUNS_STORAGE_KEY]: store.runs,
  })
}
