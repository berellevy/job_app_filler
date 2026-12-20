import { capturePage } from '@src/shared/applicationHistory/capturePage'
import {
  JAF_FIELD_FILLED_EVENT,
  JAF_FIELD_SAVED_EVENT,
  JAF_FILL_COMPLETED_EVENT,
  JAF_FILL_STARTED_EVENT,
  JAF_REQUEST_FILL_PAGE_EVENT,
} from '@src/shared/applicationHistory/constants'
import {
  isFieldFilledDetail,
  isFillStartedDetail,
} from '@src/shared/applicationHistory/events'
import { renderRunToMarkdown } from '@src/shared/applicationHistory/renderMarkdown'
import {
  completeFillSession,
  postingFromCapture,
  startFillSession,
  upsertSessionAnswer,
  type ActiveFillSession,
} from '@src/shared/applicationHistory/session'
import type {
  FieldFilledDetail,
  FillCompletedDetail,
  TriggerSource,
} from '@src/shared/applicationHistory/types'
import { fillRegisteredFieldsAndLog } from './fillPage'
import { persistFillRun, persistRunAnswerUpdate } from './persistBridge'
import {
  getHistoryToken,
  tokensMatch,
} from '@src/shared/applicationHistory/historyToken'

const AUTO_COMPLETE_MS = 5000

let session: ActiveFillSession | null = null
let lastCompletedRunId: string | null = null
let autoCompleteTimer: number | null = null
let installed = false

function clearAutoComplete(): void {
  if (autoCompleteTimer !== null) {
    window.clearTimeout(autoCompleteTimer)
    autoCompleteTimer = null
  }
}

function scheduleAutoComplete(): void {
  clearAutoComplete()
  autoCompleteTimer = window.setTimeout(() => {
    void completeActiveSession()
  }, AUTO_COMPLETE_MS)
}

function ensureSession(triggerSource: TriggerSource): ActiveFillSession {
  if (session) {
    return session
  }
  session = startFillSession(capturePage(), {
    triggerSource,
    applicationUrl: location.href,
  })
  return session
}

async function completeActiveSession(
  detail: FillCompletedDetail = {}
): Promise<void> {
  if (!session) {
    return
  }
  clearAutoComplete()
  const refreshed = capturePage()
  session.capture = {
    ...session.capture,
    jobDescriptionMarkdown:
      refreshed.jobDescriptionMarkdown || session.capture.jobDescriptionMarkdown,
    fields: refreshed.fields,
    pageTitle: refreshed.pageTitle,
  }
  const run = completeFillSession(
    session,
    detail.completedAt ?? new Date().toISOString()
  )
  lastCompletedRunId = run.runId
  const posting = postingFromCapture(session.capture)
  session = null
  await persistFillRun({ run, posting })
}

function handleFillStarted(event: Event): void {
  const custom = event as CustomEvent<unknown>
  const detail = isFillStartedDetail(custom.detail)
    ? custom.detail
    : { triggerSource: 'fill' as const }
  if (session) {
    return
  }
  session = startFillSession(capturePage(), {
    ...detail,
    applicationUrl: detail.applicationUrl || location.href,
  })
}

function handleFieldEvent(event: Event, source: 'fill' | 'user'): void {
  const custom = event as CustomEvent<unknown>
  if (!isFieldFilledDetail(custom.detail)) {
    return
  }
  const active = ensureSession(source === 'user' ? 'manual' : 'fill')
  upsertSessionAnswer(active, custom.detail, source)
  if (lastCompletedRunId && !session) {
    return
  }
  scheduleAutoComplete()
}

function handleFillCompleted(event: Event): void {
  const custom = event as CustomEvent<FillCompletedDetail>
  void completeActiveSession(custom.detail ?? {})
}

function handleDomEdit(event: Event): void {
  if (!session) {
    return
  }
  const target = event.target
  if (!(target instanceof HTMLElement)) {
    return
  }
  if (target.closest('[class*="jaf-"], .jaf-widget')) {
    return
  }
  const refreshed = capturePage()
  refreshed.fields.forEach((field) => {
    const detail: FieldFilledDetail = {
      fieldKey: field.fieldKey,
      questionLabel: field.questionLabel,
      section: field.section,
      fieldType: field.fieldType,
      filledValue: field.filledValue,
      status: field.status,
      answerSource: 'edit',
      timestamp: new Date().toISOString(),
    }
    upsertSessionAnswer(session as ActiveFillSession, detail, 'edit')
  })
  scheduleAutoComplete()
}

async function persistLateAnswerUpdate(): Promise<void> {
  if (!lastCompletedRunId) {
    return
  }
  const capture = capturePage()
  const run = completeFillSession(
    startFillSession(capture, {
      triggerSource: 'manual',
      startedAt: new Date().toISOString(),
    })
  )
  await persistRunAnswerUpdate(
    lastCompletedRunId,
    run.answers,
    renderRunToMarkdown({
      ...run,
      runId: lastCompletedRunId,
    })
  )
}

export interface JafHistoryApi {
  startFill: (triggerSource?: TriggerSource) => void
  logField: (detail: FieldFilledDetail) => void
  completeFill: () => Promise<void>
  fillPage: (triggerSource?: TriggerSource) => Promise<void>
}

declare global {
  interface Window {
    __jafHistory?: JafHistoryApi
  }
}

export function installApplicationHistoryLogger(): void {
  if (installed) {
    return
  }
  installed = true

  const onStarted = (event: Event) => handleFillStarted(event)
  const onFieldFilled = (event: Event) => handleFieldEvent(event, 'fill')
  const onFieldSaved = (event: Event) => handleFieldEvent(event, 'user')
  const onCompleted = (event: Event) => handleFillCompleted(event)
  const onRequestFill = (event: Event) => {
    const custom = event as CustomEvent<{ token?: string }>
    if (!tokensMatch(getHistoryToken(), custom.detail?.token)) {
      return
    }
    void fillRegisteredFieldsAndLog('fill')
  }

  const listen = (eventName: string, handler: (event: Event) => void) => {
    document.addEventListener(eventName, handler)
    window.addEventListener(eventName, (event) => {
      if (event.target === window) {
        handler(event)
      }
    })
  }

  listen(JAF_FILL_STARTED_EVENT, onStarted)
  listen(JAF_FIELD_FILLED_EVENT, onFieldFilled)
  listen(JAF_FIELD_SAVED_EVENT, onFieldSaved)
  listen(JAF_FILL_COMPLETED_EVENT, onCompleted)
  document.addEventListener(JAF_REQUEST_FILL_PAGE_EVENT, onRequestFill)

  document.addEventListener('change', handleDomEdit, true)
  document.addEventListener('input', handleDomEdit, true)

  const api: JafHistoryApi = {
    startFill(triggerSource = 'bot-api') {
      handleFillStarted(
        new CustomEvent(JAF_FILL_STARTED_EVENT, {
          detail: { triggerSource, applicationUrl: location.href },
        })
      )
    },
    logField(detail: FieldFilledDetail) {
      handleFieldEvent(
        new CustomEvent(JAF_FIELD_FILLED_EVENT, { detail }),
        detail.answerSource === 'user' ? 'user' : 'fill'
      )
    },
    async completeFill() {
      await completeActiveSession()
    },
    async fillPage(triggerSource = 'fill') {
      await fillRegisteredFieldsAndLog(triggerSource)
    },
  }
  Object.freeze(api)
  Object.defineProperty(window, '__jafHistory', {
    value: api,
    enumerable: false,
    configurable: false,
    writable: false,
  })
}

export async function updateLastRunFromPage(): Promise<void> {
  await persistLateAnswerUpdate()
}
