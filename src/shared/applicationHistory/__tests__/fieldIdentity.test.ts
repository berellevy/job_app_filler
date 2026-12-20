import { describe, expect, it } from 'vitest'
import { captureFormFields } from '../captureFormFields'
import {
  buildDeterministicFieldKey,
  fieldKeyFromContainer,
  normalizeQuestionLabel,
} from '../fieldIdentity'
import { extractJobMetadata } from '../extractMetadata'
import {
  completeFillSession,
  startFillSession,
  upsertSessionAnswer,
} from '../session'
import type { PageCapture } from '../types'

describe('deterministic field identity and Q&A dedupe', () => {
  it('normalizes labels and prefers DOM id or name for field keys', () => {
    expect(normalizeQuestionLabel('First Name*')).toBe('First Name')
    expect(normalizeQuestionLabel('First Name✱  ')).toBe('First Name')
    expect(
      buildDeterministicFieldKey({
        id: 'first_name',
        name: 'job_application[first_name]',
        section: '',
        label: 'First Name*',
      })
    ).toBe('first_name')
    expect(
      buildDeterministicFieldKey({
        section: 'Contact',
        label: 'First Name*',
      })
    ).toBe('Contact::First Name')
  })

  it('collapses duplicate UUID fill events and DOM capture into one row', () => {
    document.body.innerHTML = `
      <div class="text-input-wrapper">
        <label for="first_name">First Name*</label>
        <input id="first_name" name="job_application[first_name]" value="Ada" />
      </div>
    `
    document.title = 'Product Engineer'
    const url = 'https://job-boards.greenhouse.io/pallet/jobs/5307647007'
    const capture: PageCapture = {
      metadata: extractJobMetadata(url, document),
      applicationUrl: url,
      pageTitle: document.title,
      jobDescriptionMarkdown: 'Build product systems.',
      fields: captureFormFields(document),
    }
    const session = startFillSession(capture, {
      triggerSource: 'fill',
      startedAt: '2026-12-20T15:00:00.000Z',
    })

    upsertSessionAnswer(session, {
      fieldKey: '11111111-1111-4111-8111-111111111111',
      questionLabel: 'First Name*',
      section: '',
      fieldType: 'TextInput',
      filledValue: 'Ada',
      status: 'filled',
      answerSource: 'fill',
      timestamp: '2026-12-20T15:00:01.000Z',
    })
    upsertSessionAnswer(session, {
      fieldKey: '22222222-2222-4222-8222-222222222222',
      questionLabel: 'First Name*',
      section: '',
      fieldType: 'TextInput',
      filledValue: 'Ada',
      status: 'filled',
      answerSource: 'fill',
      timestamp: '2026-12-20T15:00:02.000Z',
    })

    const container = document.querySelector('.text-input-wrapper')
    expect(container).toBeInstanceOf(HTMLElement)
    expect(
      fieldKeyFromContainer(container as HTMLElement, '', 'First Name*')
    ).toBe('first_name')

    const run = completeFillSession(session, '2026-12-20T15:00:03.000Z')
    const firstNameRows = run.answers.filter(
      (answer) => answer.questionLabel === 'First Name'
    )
    expect(firstNameRows).toHaveLength(1)
    expect(firstNameRows[0]?.fieldKey).toBe('first_name')
    expect(firstNameRows[0]?.filledValue).toBe('Ada')
    expect(firstNameRows[0]?.answerSource).toBe('fill')
    expect(run.filledCount).toBe(1)
    expect(run.totalFields).toBe(1)
  })
})
