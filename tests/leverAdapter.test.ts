import { beforeEach, describe, expect, it } from 'vitest'
import { scanLeverFields } from '../src/botApi/adapters/lever'
import { mountFixture } from './helpers'

describe('Lever adapter', () => {
  beforeEach(() => {
    mountFixture('lever.html')
  })

  it('scans Lever application fields in DOM order', () => {
    const fields = scanLeverFields(document)
    const labels = fields.map((field) => field.label)
    expect(labels[0]).toBe('Resume/CV')
    expect(labels).toContain('Full name')
    expect(labels).toContain('Email')
    expect(labels).toContain('Phone')
    expect(labels).toContain('Current company')
    expect(labels).toContain('LinkedIn URL')
    expect(labels).toContain('Pronouns')
    expect(labels).toContain('Are you legally authorized to work in the United States?')
    expect(labels).toContain('Are you willing to relocate if needed?')
    expect(labels).toContain('Gender')
  })

  it('normalizes Lever field types, required flags, and options', () => {
    const fields = scanLeverFields(document)
    const email = fields.find((field) => field.label === 'Email')
    const pronouns = fields.find((field) => field.label === 'Pronouns')
    const auth = fields.find((field) =>
      field.label.startsWith('Are you legally authorized')
    )
    const relocate = fields.find((field) =>
      field.label.startsWith('Are you willing to relocate')
    )
    const gender = fields.find((field) => field.label === 'Gender')

    expect(email?.fieldType).toBe('email')
    expect(email?.required).toBe(true)
    expect(pronouns?.fieldType).toBe('checkbox')
    expect(pronouns?.options?.map((option) => option.label)).toEqual([
      'He/him',
      'She/her',
      'They/them',
    ])
    expect(auth?.fieldType).toBe('select')
    expect(auth?.section).toBe('Work Eligibility')
    expect(auth?.options?.map((option) => option.value)).toEqual(['Yes', 'No'])
    expect(relocate?.fieldType).toBe('radio')
    expect(gender?.section).toMatch(/Equal Employment Opportunity/)
  })

  it('fills Lever text, select, radio, and checkbox fields without clicking submit', async () => {
    const fields = scanLeverFields(document)
    const submit = document.querySelector<HTMLButtonElement>('button[type="submit"]')
    let submitClicks = 0
    submit?.addEventListener('click', () => {
      submitClicks += 1
    })

    await fields.find((field) => field.label === 'Full name')?.fill('Ada Lovelace')
    await fields.find((field) => field.label === 'Email')?.fill('ada@example.com')
    await fields
      .find((field) => field.label.startsWith('Are you legally authorized'))
      ?.fill('Yes')
    await fields
      .find((field) => field.label.startsWith('Are you willing to relocate'))
      ?.fill('No')
    await fields.find((field) => field.label === 'Pronouns')?.fill(['They/them'])
    await fields.find((field) => field.label === 'Gender')?.fill('Decline to self-identify')

    expect(document.querySelector<HTMLInputElement>('input[name="name"]')?.value).toBe(
      'Ada Lovelace'
    )
    expect(document.querySelector<HTMLInputElement>('input[name="email"]')?.value).toBe(
      'ada@example.com'
    )
    expect(
      document.querySelector<HTMLSelectElement>('select[name="cards[auth][field0]"]')?.value
    ).toBe('Yes')
    expect(
      document.querySelector<HTMLInputElement>('input[name="cards[relocate][field0]"][value="No"]')
        ?.checked
    ).toBe(true)
    expect(
      document.querySelector<HTMLInputElement>('input[name="pronouns"][value="They/them"]')
        ?.checked
    ).toBe(true)
    expect(document.querySelector<HTMLSelectElement>('select[name="eeo[gender]"]')?.value).toBe(
      'Decline to self-identify'
    )
    expect(submitClicks).toBe(0)
  })
})
