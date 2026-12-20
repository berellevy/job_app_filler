import { contentScriptAPI } from '../services/contentScriptApi'
import {
  HISTORY_SAVE_RUN_METHOD,
  HISTORY_UPDATE_RUN_METHOD,
} from '@src/shared/applicationHistory/constants'
import { getHistoryToken } from '@src/shared/applicationHistory/historyToken'
import type {
  ApplicationRunSnapshot,
  JobPostingRecord,
  LoggedQuestionAnswer,
} from '@src/shared/applicationHistory/types'

export interface SaveRunPayload {
  run: ApplicationRunSnapshot
  posting: Omit<
    JobPostingRecord,
    'firstSeenAt' | 'lastFilledAt' | 'latestRunId' | 'runIds'
  >
}

export async function persistFillRun(payload: SaveRunPayload): Promise<void> {
  const token = getHistoryToken()
  if (!token) {
    console.warn('Job App Filler history save skipped: missing page token')
    return
  }
  try {
    await contentScriptAPI.send(
      HISTORY_SAVE_RUN_METHOD,
      { ...payload, token },
      8000
    )
  } catch (error) {
    console.warn('Job App Filler history save failed', error)
  }
}

export async function persistRunAnswerUpdate(
  runId: string,
  answers: LoggedQuestionAnswer[],
  pageSnapshotMarkdown: string
): Promise<void> {
  const token = getHistoryToken()
  if (!token) {
    console.warn('Job App Filler history update skipped: missing page token')
    return
  }
  try {
    await contentScriptAPI.send(
      HISTORY_UPDATE_RUN_METHOD,
      { runId, answers, pageSnapshotMarkdown, token },
      8000
    )
  } catch (error) {
    console.warn('Job App Filler history update failed', error)
  }
}
