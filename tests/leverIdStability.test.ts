import { beforeEach, describe, expect, it } from 'vitest'
import { createJafRuntime } from '../src/botApi/runtime'
import { mountFixture } from './helpers'

describe('Lever field ID stability', () => {
  beforeEach(() => {
    mountFixture('lever.html')
  })

  it('keeps IDs stable when headings, punctuation, or whitespace change', async () => {
    const api = createJafRuntime({
      hostname: 'jobs.lever.co',
      url: 'https://jobs.lever.co/blinq/example/apply',
      lookupAnswers: async (queries) =>
        queries.map((query) => ({ id: query.id, hasStoredAnswer: false })),
    })
    const first = await api.scanFields()
    const name = first.fields.find((field) => field.label === 'Full name')
    expect(name).toBeTruthy()

    const heading = document.querySelector('h4')
    if (heading) {
      heading.textContent = '  Submit your application  '
    }
    const nameLabel = document.querySelector('.application-label')
    const fullNameLabel = Array.from(document.querySelectorAll('.application-label')).find(
      (label) => (label.textContent || '').includes('Full name')
    )
    if (fullNameLabel) {
      fullNameLabel.innerHTML = 'Full name  <span class="required">✱</span>'
    }
    void nameLabel

    const second = await api.scanFields()
    const nameAgain = second.fields.find((field) => field.label === 'Full name')
    expect(nameAgain?.id).toBe(name?.id)

    const filled = await api.fillFields({
      [name!.id]: 'Berel Levy',
    })
    expect(filled.failed).toEqual([])
    expect(document.querySelector<HTMLInputElement>('input[name="name"]')?.value).toBe(
      'Berel Levy'
    )
  })
})
