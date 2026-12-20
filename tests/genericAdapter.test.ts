import { beforeEach, describe, expect, it } from 'vitest'
import { genericAdapter, scanGenericFields } from '../src/botApi/adapters/generic'
import { mountFixture } from './helpers'

describe('Generic form fallback adapter', () => {
  beforeEach(() => {
    mountFixture('generic.html')
  })

  it('discovers standard HTML controls with robust labels', () => {
    const fields = scanGenericFields(document)
    const byLabel = Object.fromEntries(fields.map((field) => [field.label, field]))
    expect(byLabel['Full name']?.fieldType).toBe('text')
    expect(byLabel['Email address']?.fieldType).toBe('email')
    expect(byLabel['Phone']?.fieldType).toBe('tel')
    expect(byLabel['Portfolio']?.fieldType).toBe('url')
    expect(byLabel['Years of experience']?.fieldType).toBe('number')
    expect(byLabel['Summary']?.fieldType).toBe('textarea')
    expect(byLabel['Work authorization']?.fieldType).toBe('radio')
    expect(byLabel['Skills']?.fieldType).toBe('checkbox')
    expect(byLabel['Country']?.fieldType).toBe('select')
    expect(byLabel['Start date']?.fieldType).toBe('date')
    expect(byLabel['Account password']?.fieldType).toBe('password')
    expect(byLabel['Resume']?.fieldType).toBe('file')
    expect(byLabel['Office']?.fieldType).toBe('combobox')
  })

  it('does not treat a non-form page as a meaningful application form', () => {
    document.body.innerHTML = '<main><h1>About us</h1><p>No application here.</p></main>'
    expect(genericAdapter.hasMeaningfulFields?.(document)).toBe(false)
    expect(scanGenericFields(document)).toHaveLength(0)
  })

  it('fills generic controls and never clicks Continue or Submit', async () => {
    const fields = scanGenericFields(document)
    let navClicks = 0
    document.querySelectorAll('button').forEach((button) => {
      button.addEventListener('click', () => {
        navClicks += 1
      })
    })

    await fields.find((field) => field.label === 'Full name')?.fill('Alan Turing')
    await fields.find((field) => field.label === 'Email address')?.fill('alan@example.com')
    await fields.find((field) => field.label === 'Work authorization')?.fill('Yes')
    await fields.find((field) => field.label === 'Skills')?.fill(['TypeScript', 'React'])
    await fields.find((field) => field.label === 'Country')?.fill('Canada')
    await fields.find((field) => field.label === 'Account password')?.fill('secret-value')
    await fields.find((field) => field.label === 'I agree to the terms')?.fill(true)
    await fields.find((field) => field.label === 'Office')?.fill('Remote')

    expect(document.querySelector<HTMLInputElement>('#full-name')?.value).toBe('Alan Turing')
    expect(document.querySelector<HTMLInputElement>('input[name="email"]')?.value).toBe(
      'alan@example.com'
    )
    expect(
      document.querySelector<HTMLInputElement>('input[name="auth"][value="yes"]')?.checked
    ).toBe(true)
    expect(
      document.querySelector<HTMLInputElement>('input[name="skills"][value="ts"]')?.checked
    ).toBe(true)
    expect(document.querySelector<HTMLSelectElement>('#country')?.value).toBe('ca')
    expect(document.querySelector<HTMLInputElement>('#pwd')?.value).toBe('secret-value')
    expect(document.querySelector<HTMLInputElement>('#agree')?.checked).toBe(true)
    expect(navClicks).toBe(0)
  })
})
