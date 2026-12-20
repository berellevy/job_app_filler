import type { Server } from '@src/shared/utils/crossContextCommunication/server'
import {
  BACKGROUND_HISTORY_SAVE_TYPE,
  BACKGROUND_HISTORY_UPDATE_TYPE,
  HISTORY_SAVE_RUN_METHOD,
  HISTORY_UPDATE_RUN_METHOD,
} from '@src/shared/applicationHistory/constants'
import { tokensMatch } from '@src/shared/applicationHistory/historyToken'
import { sanitizePosting, sanitizeRun } from '@src/shared/applicationHistory/sanitize'
import type {
  ApplicationRunSnapshot,
  JobPostingRecord,
  LoggedQuestionAnswer,
} from '@src/shared/applicationHistory/types'

interface SaveRunPayload {
  token: string
  run: ApplicationRunSnapshot
  posting: Omit<
    JobPostingRecord,
    'firstSeenAt' | 'lastFilledAt' | 'latestRunId' | 'runIds'
  >
}

interface UpdateRunPayload {
  token: string
  runId: string
  answers: LoggedQuestionAnswer[]
  pageSnapshotMarkdown: string
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

function isSaveRunPayload(value: unknown): value is SaveRunPayload {
  if (!isRecord(value)) {
    return false
  }
  return (
    typeof value.token === 'string' &&
    isRecord(value.run) &&
    isRecord(value.posting)
  )
}

function isUpdateRunPayload(value: unknown): value is UpdateRunPayload {
  if (!isRecord(value)) {
    return false
  }
  return (
    typeof value.token === 'string' &&
    typeof value.runId === 'string' &&
    Array.isArray(value.answers)
  )
}

export function registerApplicationHistoryServer(
  server: Server,
  expectedToken: string
): void {
  server.register(HISTORY_SAVE_RUN_METHOD, async (payload: unknown) => {
    if (!isSaveRunPayload(payload) || !tokensMatch(expectedToken, payload.token)) {
      throw new Error('Invalid application history save payload')
    }
    const run = sanitizeRun(payload.run)
    const posting = sanitizePosting({
      ...payload.posting,
      firstSeenAt: '',
      lastFilledAt: '',
      latestRunId: '',
      runIds: [],
      jdHash: payload.posting.jdHash ?? '',
    })
    return chrome.runtime.sendMessage({
      type: BACKGROUND_HISTORY_SAVE_TYPE,
      run,
      posting,
    })
  })

  server.register(HISTORY_UPDATE_RUN_METHOD, async (payload: unknown) => {
    if (
      !isUpdateRunPayload(payload) ||
      !tokensMatch(expectedToken, payload.token)
    ) {
      throw new Error('Invalid application history update payload')
    }
    return chrome.runtime.sendMessage({
      type: BACKGROUND_HISTORY_UPDATE_TYPE,
      runId: payload.runId,
      answers: payload.answers,
      pageSnapshotMarkdown: payload.pageSnapshotMarkdown,
    })
  })
}
