import type { Server } from '@src/shared/utils/crossContextCommunication/server'
import {
  HISTORY_SAVE_RUN_METHOD,
  HISTORY_UPDATE_RUN_METHOD,
} from '@src/shared/applicationHistory/constants'
import {
  updateRunAnswers,
  upsertFillRun,
} from '@src/shared/applicationHistory/repository'
import { createChromeLocalStorage } from '@src/shared/applicationHistory/storage'
import type {
  ApplicationRunSnapshot,
  JobPostingRecord,
  LoggedQuestionAnswer,
} from '@src/shared/applicationHistory/types'

interface SaveRunPayload {
  run: ApplicationRunSnapshot
  posting: Omit<
    JobPostingRecord,
    'firstSeenAt' | 'lastFilledAt' | 'latestRunId' | 'runIds'
  >
}

interface UpdateRunPayload {
  runId: string
  answers: LoggedQuestionAnswer[]
  pageSnapshotMarkdown: string
}

function isSaveRunPayload(value: unknown): value is SaveRunPayload {
  if (!value || typeof value !== 'object') {
    return false
  }
  const record = value as Record<string, unknown>
  return Boolean(record.run) && Boolean(record.posting)
}

function isUpdateRunPayload(value: unknown): value is UpdateRunPayload {
  if (!value || typeof value !== 'object') {
    return false
  }
  const record = value as Record<string, unknown>
  return typeof record.runId === 'string' && Array.isArray(record.answers)
}

export function registerApplicationHistoryServer(server: Server): void {
  const storage = createChromeLocalStorage()

  server.register(HISTORY_SAVE_RUN_METHOD, async (payload: unknown) => {
    if (!isSaveRunPayload(payload)) {
      throw new Error('Invalid application history save payload')
    }
    return upsertFillRun(storage, payload)
  })

  server.register(HISTORY_UPDATE_RUN_METHOD, async (payload: unknown) => {
    if (!isUpdateRunPayload(payload)) {
      throw new Error('Invalid application history update payload')
    }
    return updateRunAnswers(storage, payload.runId, payload.answers, {
      pageSnapshotMarkdown: payload.pageSnapshotMarkdown,
    })
  })
}
