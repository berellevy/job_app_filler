import { beforeEach, describe, expect, it } from 'vitest'
import { scanAshbyFields } from '../src/botApi/adapters/ashby'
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

describe('Ashby adapter', () => {
  beforeEach(() => {
    mountFixture('ashby.html')
    enableAshbyYesNoState()
  })

  it('scans Ashby React application fields including Yes/No toggles', () => {
    const fields = scanAshbyFields(document)
    const labels = fields.map((field) => field.label)
    expect(labels).toContain('Legal Name')
    expect(labels).toContain('Email')
    expect(labels).toContain('Resume')
    expect(labels).toContain('Phone Number')
    expect(labels).toContain('Where are you currently located?')
    expect(labels).toContain('When can you start a new role?')
    expect(labels).toContain(
      'Are you authorized to work in the country where the job is located?'
    )
    expect(labels).toContain('Would you be open to being in office every day?')
    expect(labels).toContain('Are you willing to relocate?')
    expect(labels).toContain('Additional Information')
    expect(labels).toContain('Veteran Status')
    expect(labels).not.toContain('Yes')
    expect(labels).not.toContain('No')
    expect(labels).not.toContain('Upload file')
    expect(
      fields
        .filter((field) => /office|sponsorship|authorized to work/i.test(field.label))
        .every((field) => !/^(yes|no)$/i.test(field.label))
    ).toBe(true)
  })

  it('uses the real Yes/No question prompt as label and fills by clicking the matching button', async () => {
    const fields = scanAshbyFields(document)
    const office = fields.find((field) =>
      /office/i.test(field.label)
    )
    const sponsorship = fields.find((field) =>
      /authorized to work|sponsorship/i.test(field.label)
    )
    expect(office?.label).toMatch(/office/i)
    expect(office?.label).not.toMatch(/^(yes|no)$/i)
    expect(office?.id).not.toMatch(/:yes:/)
    expect(sponsorship?.label).toMatch(/authorized to work|sponsorship/i)
    expect(sponsorship?.id).not.toMatch(/:yes:/)

    await office?.fill('Yes')
    await sponsorship?.fill('No')
    const rescanned = scanAshbyFields(document)
    expect(rescanned.find((field) => field.id === office?.id)?.label).toMatch(/office/i)
    expect(rescanned.find((field) => field.id === office?.id)?.currentValue).toBe('Yes')
    expect(rescanned.find((field) => field.id === sponsorship?.id)?.currentValue).toBe('No')
    expect(
      document.querySelector<HTMLButtonElement>(
        '[data-field-path="in-office"] .ashby-application-form-input-yesno-option[data-option="yes"]'
      )?.getAttribute('aria-pressed')
    ).toBe('true')
  })

  it('normalizes Ashby field types and sections', () => {
    const fields = scanAshbyFields(document)
    expect(fields.find((field) => field.label === 'Email')?.fieldType).toBe('email')
    expect(fields.find((field) => field.label === 'Phone Number')?.fieldType).toBe('tel')
    expect(
      fields.find((field) => field.label === 'Where are you currently located?')?.fieldType
    ).toBe('combobox')
    expect(
      fields.find((field) => field.label === 'When can you start a new role?')?.fieldType
    ).toBe('date')
    expect(
      fields.find((field) =>
        field.label.startsWith('Are you authorized to work')
      )?.fieldType
    ).toBe('radio')
    expect(fields.find((field) => field.label === 'Veteran Status')?.section).toBe(
      'Self-Identification of Veteran Status'
    )
    expect(fields.find((field) => field.label === 'Legal Name')?.required).toBe(true)
  })

  it('fills Ashby text, Yes/No, radio, and checkbox fields without submitting', async () => {
    const fields = scanAshbyFields(document)
    const submit = document.querySelector<HTMLButtonElement>(
      '.ashby-application-form-submit-button'
    )
    let submitClicks = 0
    submit?.addEventListener('click', () => {
      submitClicks += 1
    })

    await fields.find((field) => field.label === 'Legal Name')?.fill('Grace Hopper')
    await fields.find((field) => field.label === 'Email')?.fill('grace@example.com')
    await fields
      .find((field) => field.label.startsWith('Are you authorized to work'))
      ?.fill('Yes')
    await fields
      .find((field) => field.label === 'Would you be open to being in office every day?')
      ?.fill('No')
    await fields
      .find((field) => field.label === 'Are you willing to relocate?')
      ?.fill('Yes')
    await fields
      .find((field) => field.label === 'Veteran Status')
      ?.fill('I decline to self-identify')
    await fields
      .find((field) => field.label === 'I confirm I have read the above.')
      ?.fill(true)
    await fields
      .find((field) => field.label === 'Additional Information')
      ?.fill('Available immediately.')

    expect(document.querySelector<HTMLInputElement>('#_systemfield_name')?.value).toBe(
      'Grace Hopper'
    )
    expect(
      document.querySelector<HTMLButtonElement>(
        '[data-field-path="work-auth"] .ashby-application-form-input-yesno-option[data-option="yes"]'
      )?.getAttribute('aria-pressed')
    ).toBe('true')
    expect(
      document.querySelector<HTMLButtonElement>(
        '[data-field-path="in-office"] .ashby-application-form-input-yesno-option[data-option="no"]'
      )?.getAttribute('aria-pressed')
    ).toBe('true')
    expect(document.querySelector<HTMLInputElement>('#relocate-0')?.checked).toBe(true)
    const rescanned = scanAshbyFields(document)
    expect(
      rescanned.find((field) => field.label === 'Would you be open to being in office every day?')
        ?.currentValue
    ).toBe('No')
    expect(document.querySelector<HTMLInputElement>('#vet-2')?.checked).toBe(true)
    expect(document.querySelector<HTMLInputElement>('#ack-0')?.checked).toBe(true)
    expect(document.querySelector<HTMLTextAreaElement>('textarea[name="cover"]')?.value).toBe(
      'Available immediately.'
    )
    expect(submitClicks).toBe(0)
  })
})
