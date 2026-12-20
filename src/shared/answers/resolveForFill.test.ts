import { describe, expect, it } from 'vitest'
import { resolveAnswersForFill } from './resolveForFill'

const context = {
  company: 'Acme',
  role: 'Engineer',
  jobTitle: 'Engineer',
  url: 'https://example.com',
  domain: 'example.com',
  pageTitle: 'Engineer',
  fieldLabel: 'Start Date',
  now: new Date(2026, 11, 20),
}

describe('resolveAnswersForFill', () => {
  it('resolves templates and company variants for text fields', async () => {
    const resolved = await resolveAnswersForFill(
      [
        {
          id: 1,
          answer: 'Hello {{company}}',
          path: { fieldName: 'Greeting', fieldType: 'TextInput', section: '' },
          variants: [{ company: 'Acme', answer: 'Welcome to {{company}}' }],
        },
      ],
      'TextInput',
      context
    )
    expect(resolved[0].answer).toBe('Welcome to Acme')
  })

  it('resolves date templates into structured MonthDayYear parts', async () => {
    const resolved = await resolveAnswersForFill(
      [
        {
          id: 2,
          answer: '{{today + 14d}}',
          path: {
            fieldName: 'Start Date',
            fieldType: 'MonthDayYear',
            section: '',
          },
        },
      ],
      'MonthDayYear',
      context
    )
    expect(resolved[0].answer).toEqual(['1', '3', '2027'])
  })

  it('keeps legacy relative today records working', async () => {
    const resolved = await resolveAnswersForFill(
      [
        {
          id: 3,
          answer: { relative: true, value: 'today' },
          path: {
            fieldName: 'Start Date',
            fieldType: 'MonthDayYear',
            section: '',
          },
        },
      ],
      'MonthDayYear',
      context
    )
    expect(resolved[0].answer).toEqual({
      relative: false,
      value: ['12', '20', '2026'],
    })
  })

  it('drops failed AI answers so other fields can still fill', async () => {
    const resolved = await resolveAnswersForFill(
      [
        {
          id: 4,
          answer: '{{ai: Write a bio}}',
          path: { fieldName: 'Bio', fieldType: 'TextInput', section: '' },
        },
      ],
      'TextInput',
      context,
      async () => {
        throw new Error('No API key configured')
      }
    )
    expect(resolved).toHaveLength(0)
  })
})
