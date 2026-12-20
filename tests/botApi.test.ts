import { beforeEach, describe, expect, it } from 'vitest'
import { createJafRuntime } from '../src/botApi/runtime'
import { lookupStoredAnswers } from '../src/botApi/answerMatch'
import { AnswerLookupQuery, StoredAnswerRecord } from '../src/botApi/types'
import { mountFixture } from './helpers'

const records: StoredAnswerRecord[] = [
  { fieldName: 'Full name', answer: 'Katherine Johnson' },
  { fieldName: 'Email address', answer: 'kj@example.com' },
  { fieldName: 'Work authorization', answer: 'Yes' },
  { fieldName: 'Country', answer: 'Canada' },
  { fieldName: 'Account password', answer: 'local-secret' },
  { fieldName: 'Resume', answer: 'resume.pdf' },
]

function createApi() {
  return createJafRuntime({
    hostname: 'careers.example.com',
    url: 'https://careers.example.com/apply',
    lookupAnswers: async (queries: AnswerLookupQuery[]) =>
      lookupStoredAnswers(queries, records),
    isReady: () => true,
  })
}

describe('window.__jaf runtime API', () => {
  beforeEach(() => {
    mountFixture('generic.html')
  })

  it('scanFields returns deterministic public field metadata', async () => {
    const api = createApi()
    api.ready = true
    const scan = await api.scanFields()
    expect(scan.adapter).toBe('generic')
    expect(scan.fields.length).toBeGreaterThan(5)
    const name = scan.fields.find((field) => field.label === 'Full name')
    expect(name?.id).toBeTruthy()
    expect(name?.fieldId).toBe(name?.id)
    expect(name?.required).toBe(true)
    expect(name?.hasStoredAnswer).toBe(true)
    expect(name?.hasSavedAnswer).toBe(true)
    expect(name?.matchedScore).toBeGreaterThan(0.8)
    expect(name?.matchScore).toBe(name?.matchedScore)
    expect(name?.status).toBe('unfilled')

    const rescan = await api.scanFields()
    expect(rescan.fields.map((field) => field.id)).toEqual(
      scan.fields.map((field) => field.id)
    )
  })

  it('fillKnown fills stored answers and reports filled/unmatched/failed', async () => {
    const api = createApi()
    const result = await api.fillKnown({ overwrite: true })
    expect(result.filled.map((item) => item.label)).toEqual(
      expect.arrayContaining([
        'Full name',
        'Email address',
        'Work authorization',
        'Country',
        'Account password',
      ])
    )
    expect(result.unmatched.length).toBeGreaterThan(0)
    expect(result.failed).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ label: 'Resume', status: 'error' }),
      ])
    )
    expect(document.querySelector<HTMLInputElement>('#full-name')?.value).toBe(
      'Katherine Johnson'
    )
    expect(document.querySelector<HTMLInputElement>('#pwd')?.value).toBe('local-secret')
  })

  it('fillFields accepts both id maps and fieldId arrays', async () => {
    const api = createApi()
    const scan = await api.scanFields()
    const name = scan.fields.find((field) => field.label === 'Full name')
    const email = scan.fields.find((field) => field.label === 'Email address')
    expect(name && email).toBeTruthy()

    const mapResult = await api.fillFields({
      [name!.id]: 'Map Fill',
    })
    expect(mapResult.filled[0]?.currentValue).toBe('Map Fill')

    const arrayResult = await api.fillFields([
      { fieldId: email!.id, value: 'array@example.com' },
    ])
    expect(arrayResult.filled[0]?.status).toBe('filled')
    expect(document.querySelector<HTMLInputElement>('input[name="email"]')?.value).toBe(
      'array@example.com'
    )
  })

  it('getStatus reports remaining empty required fields and fill progress', async () => {
    const api = createApi()
    api.ready = true
    const before = await api.getStatus()
    expect(before.ready).toBe(true)
    expect(before.version).toBe('1.0.0')
    expect(before.remainingEmptyRequiredFields.map((field) => field.label)).toEqual(
      expect.arrayContaining(['Full name', 'Email address', 'Work authorization', 'Country'])
    )

    await api.fillKnown({ overwrite: true })
    const after = await api.getStatus()
    expect(after.filledCount).toBeGreaterThan(before.filledCount)
    expect(after.fillProgress).toBeGreaterThan(before.fillProgress)
    expect(
      after.remainingEmptyRequiredFields.map((field) => field.label)
    ).not.toContain('Full name')
  })

  it('keeps errored required fields in remainingEmptyRequiredFields', async () => {
    const api = createApi()
    const scan = await api.scanFields()
    const country = scan.fields.find((field) => field.label === 'Country')
    expect(country?.required).toBe(true)
    const result = await api.fillFields({
      [country!.id]: 'Atlantis',
    })
    expect(result.failed[0]?.status).toBe('error')
    const status = await api.getStatus()
    expect(status.fields.find((field) => field.label === 'Country')?.status).toBe(
      'error'
    )
    expect(
      status.remainingEmptyRequiredFields.map((field) => field.label)
    ).toContain('Country')
  })

  it('reports the same field count from scanFields, fillKnown, and getStatus', async () => {
    const api = createApi()
    const scan = await api.scanFields()
    const known = await api.fillKnown({ includeDynamic: false })
    const status = await api.getStatus()
    expect(scan.fields.length).toBe(status.totalFields)
    expect(known.fields.length).toBe(scan.fields.length)
    expect(status.fields.map((field) => field.id)).toEqual(
      scan.fields.map((field) => field.id)
    )
  })
})
