import {
  JAF_FIELD_FILLED_EVENT,
  JAF_FIELD_SAVED_EVENT,
  JAF_FILL_COMPLETED_EVENT,
  JAF_FILL_STARTED_EVENT,
} from './constants'
import type {
  FieldFilledDetail,
  FillCompletedDetail,
  FillStartedDetail,
} from './types'

function dispatchOnPage<T>(eventName: string, detail: T): void {
  const event = new CustomEvent<T>(eventName, {
    detail,
    bubbles: true,
    composed: true,
  })
  document.dispatchEvent(event)
}

export function dispatchFillStarted(detail: FillStartedDetail): void {
  dispatchOnPage(JAF_FILL_STARTED_EVENT, detail)
}

export function dispatchFieldFilled(detail: FieldFilledDetail): void {
  dispatchOnPage(JAF_FIELD_FILLED_EVENT, detail)
}

export function dispatchFillCompleted(detail: FillCompletedDetail = {}): void {
  dispatchOnPage(JAF_FILL_COMPLETED_EVENT, detail)
}

export function dispatchFieldSaved(detail: FieldFilledDetail): void {
  dispatchOnPage(JAF_FIELD_SAVED_EVENT, detail)
}

export function isFillStartedDetail(value: unknown): value is FillStartedDetail {
  if (!value || typeof value !== 'object') {
    return false
  }
  const record = value as Record<string, unknown>
  return typeof record.triggerSource === 'string'
}

export function isFieldFilledDetail(value: unknown): value is FieldFilledDetail {
  if (!value || typeof value !== 'object') {
    return false
  }
  const record = value as Record<string, unknown>
  return (
    typeof record.fieldKey === 'string' &&
    typeof record.questionLabel === 'string' &&
    typeof record.filledValue === 'string' &&
    typeof record.status === 'string'
  )
}
