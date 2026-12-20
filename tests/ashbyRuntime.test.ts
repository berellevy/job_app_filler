import { beforeEach, describe, expect, it } from 'vitest'
import { createJafRuntime } from '../src/botApi/runtime'
import { mountFixture } from './helpers'

function enableAshbyYesNoState(): void {
  document
    .querySelectorAll<HTMLButtonElement>(
      '.ashby-application-form-input-yesno-option'
    )
    .forEach((button) => {
      button.addEventListener('click', () => {
        const group = button.closest('.ashby-application-form-input-yesno')
        group
          ?.querySelectorAll('.ashby-application-form-input-yesno-option')
          .forEach((option) => {
            option.setAttribute(
              'aria-pressed',
              option === button ? 'true' : 'false'
            )
          })
      })
    })
}

describe('Ashby runtime consistency', () => {
  beforeEach(() => {
    mountFixture('ashby.html')
    enableAshbyYesNoState()
  })

  it('fills Yes/No button questions through fillFields and reads currentValue', async () => {
    const api = createJafRuntime({
      hostname: 'jobs.ashbyhq.com',
      url: 'https://jobs.ashbyhq.com/merge/example/application',
      lookupAnswers: async (queries) =>
        queries.map((query) => ({ id: query.id, hasStoredAnswer: false })),
    })
    const scan = await api.scanFields()
    const office = scan.fields.find(
      (field) => field.label === 'Would you be open to being in office every day?'
    )
    const auth = scan.fields.find((field) =>
      field.label.startsWith('Are you authorized to work')
    )
    expect(office?.required).toBe(true)
    expect(auth?.required).toBe(true)

    const result = await api.fillFields({
      [office!.id]: 'Yes',
      [auth!.id]: 'No',
    })
    expect(result.failed).toEqual([])
    expect(result.filled.map((item) => item.currentValue)).toEqual(
      expect.arrayContaining(['Yes', 'No'])
    )

    const status = await api.getStatus()
    expect(
      status.fields.find((field) => field.id === office!.id)?.currentValue
    ).toBe('Yes')
    expect(
      status.remainingEmptyRequiredFields.map((field) => field.label)
    ).not.toContain('Would you be open to being in office every day?')
  })

  it('keeps scanFields, fillKnown, and getStatus counts aligned', async () => {
    const api = createJafRuntime({
      hostname: 'jobs.ashbyhq.com',
      url: 'https://jobs.ashbyhq.com/merge/example/application',
      lookupAnswers: async (queries) =>
        queries.map((query) => ({ id: query.id, hasStoredAnswer: false })),
    })
    const scan = await api.scanFields()
    const known = await api.fillKnown({ includeDynamic: false })
    const status = await api.getStatus()
    expect(scan.adapter).toBe('ashby')
    expect(scan.fields.length).toBeGreaterThan(8)
    expect(status.totalFields).toBe(scan.fields.length)
    expect(known.fields.length).toBe(scan.fields.length)
    expect(status.fields.map((field) => field.id)).toEqual(
      scan.fields.map((field) => field.id)
    )
  })
})
