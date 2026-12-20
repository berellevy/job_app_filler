import { contentScriptAPI } from '../services/contentScriptApi'
import {
  HISTORY_SAVE_RUN_METHOD,
  HISTORY_UPDATE_RUN_METHOD,
} from '@src/shared/applicationHistory/constants'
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
  try {
    await contentScriptAPI.send(HISTORY_SAVE_RUN_METHOD, payload, 8000)
  } catch (error) {
    console.warn('Job App Filler history save failed', error)
  }
}

export async function persistRunAnswerUpdate(
  runId: string,
  answers: LoggedQuestionAnswer[],
  pageSnapshotMarkdown: string
): Promise<void> {
  try {
    await contentScriptAPI.send(
      HISTORY_UPDATE_RUN_METHOD,
      { runId, answers, pageSnapshotMarkdown },
      8000
    )
  } catch (error) {
    console.warn('Job App Filler history update failed', error)
  }
}
