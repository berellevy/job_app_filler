import {
  BACKGROUND_HISTORY_SAVE_TYPE,
  BACKGROUND_HISTORY_UPDATE_TYPE,
  HISTORY_MAX_WRITES_PER_WINDOW,
  HISTORY_WRITE_WINDOW_MS,
} from '@src/shared/applicationHistory/constants'
import {
  updateRunAnswers,
  upsertFillRun,
} from '@src/shared/applicationHistory/repository'
import { sanitizeRun } from '@src/shared/applicationHistory/sanitize'
import { createChromeLocalStorage } from '@src/shared/applicationHistory/storage'
import type {
  ApplicationRunSnapshot,
  JobPostingRecord,
  LoggedQuestionAnswer,
} from '@src/shared/applicationHistory/types'

const writeTimestamps: number[] = []

function allowHistoryWrite(): boolean {
  const now = Date.now()
  while (
    writeTimestamps.length > 0 &&
    now - writeTimestamps[0] > HISTORY_WRITE_WINDOW_MS
  ) {
    writeTimestamps.shift()
  }
  if (writeTimestamps.length >= HISTORY_MAX_WRITES_PER_WINDOW) {
    return false
  }
  writeTimestamps.push(now)
  return true
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id) {
    return
  }
  if (!isRecord(message) || typeof message.type !== 'string') {
    return
  }

  if (message.type === BACKGROUND_HISTORY_SAVE_TYPE) {
    void (async () => {
      if (!allowHistoryWrite()) {
        sendResponse({ ok: false, error: 'rate-limited' })
        return
      }
      if (!isRecord(message.run) || !isRecord(message.posting)) {
        sendResponse({ ok: false, error: 'invalid-payload' })
        return
      }
      const storage = createChromeLocalStorage()
      const result = await upsertFillRun(storage, {
        run: sanitizeRun(message.run as unknown as ApplicationRunSnapshot),
        posting: message.posting as unknown as JobPostingRecord,
      })
      sendResponse({ ok: true, result })
    })()
    return true
  }

  if (message.type === BACKGROUND_HISTORY_UPDATE_TYPE) {
    void (async () => {
      if (!allowHistoryWrite()) {
        sendResponse({ ok: false, error: 'rate-limited' })
        return
      }
      if (typeof message.runId !== 'string' || !Array.isArray(message.answers)) {
        sendResponse({ ok: false, error: 'invalid-payload' })
        return
      }
      const storage = createChromeLocalStorage()
      const result = await updateRunAnswers(
        storage,
        message.runId,
        message.answers as LoggedQuestionAnswer[],
        {
          pageSnapshotMarkdown:
            typeof message.pageSnapshotMarkdown === 'string'
              ? message.pageSnapshotMarkdown
              : '',
        }
      )
      sendResponse({ ok: true, result })
    })()
    return true
  }
})
