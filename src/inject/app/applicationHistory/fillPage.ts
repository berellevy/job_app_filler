import {
  dispatchFieldFilled,
  dispatchFillCompleted,
  dispatchFillStarted,
} from '@src/shared/applicationHistory/events'
import type { TriggerSource } from '@src/shared/applicationHistory/types'
import { fieldKeyFromContainer } from '@src/shared/applicationHistory/fieldIdentity'
import {
  getRegisteredFillFields,
  stringifyAndRedactFieldValue,
} from './fieldRegistry'

const NEXT_OR_SUBMIT_RE =
  /^(next|continue|save and continue|submit|submit application|apply)$/i

export function isForbiddenNavigationControl(element: Element): boolean {
  const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim()
  const aria = element.getAttribute('aria-label') ?? ''
  const value =
    element instanceof HTMLInputElement ? element.value : ''
  return (
    NEXT_OR_SUBMIT_RE.test(text) ||
    NEXT_OR_SUBMIT_RE.test(aria) ||
    NEXT_OR_SUBMIT_RE.test(value)
  )
}

export async function fillRegisteredFieldsAndLog(
  triggerSource: TriggerSource
): Promise<void> {
  dispatchFillStarted({
    triggerSource,
    applicationUrl: location.href,
    startedAt: new Date().toISOString(),
  })

  const fields = getRegisteredFillFields()
  for (const field of fields) {
    try {
      await field.fill()
      const filledValue = stringifyAndRedactFieldValue(field, field.currentValue())
      dispatchFieldFilled({
        fieldKey: fieldKeyFromContainer(
          field.element,
          field.section,
          field.fieldName || field.fieldType
        ),
        questionLabel: field.fieldName || field.fieldType,
        section: field.section,
        fieldType: field.fieldType,
        filledValue,
        status: field.error ? 'error' : filledValue ? 'filled' : 'unmatched',
        answerSource: 'fill',
        timestamp: new Date().toISOString(),
      })
    } catch (error) {
      dispatchFieldFilled({
        fieldKey: fieldKeyFromContainer(
          field.element,
          field.section,
          field.fieldName || field.fieldType
        ),
        questionLabel: field.fieldName || field.fieldType,
        section: field.section,
        fieldType: field.fieldType,
        filledValue: stringifyAndRedactFieldValue(field, field.currentValue()),
        status: 'error',
        answerSource: 'fill',
        timestamp: new Date().toISOString(),
      })
      console.warn('Job App Filler field fill failed', error)
    }
  }

  dispatchFillCompleted({
    triggerSource,
    completedAt: new Date().toISOString(),
  })
}
