import { describe, expect, it } from 'vitest'
import {
  JAF_FIELD_FILLED_EVENT,
  JAF_FILL_COMPLETED_EVENT,
  JAF_FILL_STARTED_EVENT,
} from '../constants'
import {
  dispatchFieldFilled,
  dispatchFillCompleted,
  dispatchFillStarted,
} from '../events'

describe('fill lifecycle CustomEvents', () => {
  it('dispatches jaf:fill-started, jaf:field-filled, and jaf:fill-completed on document', () => {
    const seen: string[] = []
    const onStarted = () => seen.push(JAF_FILL_STARTED_EVENT)
    const onField = () => seen.push(JAF_FIELD_FILLED_EVENT)
    const onCompleted = () => seen.push(JAF_FILL_COMPLETED_EVENT)
    document.addEventListener(JAF_FILL_STARTED_EVENT, onStarted)
    document.addEventListener(JAF_FIELD_FILLED_EVENT, onField)
    document.addEventListener(JAF_FILL_COMPLETED_EVENT, onCompleted)

    dispatchFillStarted({ triggerSource: 'sequential-fill' })
    dispatchFieldFilled({
      fieldKey: 'email',
      questionLabel: 'Email',
      filledValue: 'ada@example.com',
      status: 'filled',
    })
    dispatchFillCompleted({ triggerSource: 'sequential-fill' })

    expect(seen).toEqual([
      JAF_FILL_STARTED_EVENT,
      JAF_FIELD_FILLED_EVENT,
      JAF_FILL_COMPLETED_EVENT,
    ])

    document.removeEventListener(JAF_FILL_STARTED_EVENT, onStarted)
    document.removeEventListener(JAF_FIELD_FILLED_EVENT, onField)
    document.removeEventListener(JAF_FILL_COMPLETED_EVENT, onCompleted)
  })
})
