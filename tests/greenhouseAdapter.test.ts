import { beforeEach, describe, expect, it } from 'vitest'
import { scanGreenhouseFields } from '../src/botApi/adapters/greenhouse'
import { mountFixture } from './helpers'

describe('Greenhouse adapter', () => {
  beforeEach(() => {
    mountFixture('greenhouse.html')
  })

  it('keeps real country, phone, and location fields while dropping the internal country Search box', () => {
    const fields = scanGreenhouseFields(document)
    const labels = fields.map((field) => field.label)
    expect(labels).toContain('Country')
    expect(labels).toContain('Phone')
    expect(labels).toContain('Location (City)')
    expect(labels).toContain('Search jobs')
    expect(labels).not.toContain('Search')
    expect(
      fields.find((field) => field.label === 'Search jobs')?.fieldType
    ).toBeDefined()
  })
})
