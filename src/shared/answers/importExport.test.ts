import { describe, expect, it } from 'vitest'
import { buildAnswerExport, parseAnswerImport } from './importExport'

describe('answer import/export', () => {
  it('round-trips the versioned export payload', () => {
    const payload = buildAnswerExport(
      [{ id: 1, fieldName: 'Email', answer: 'a@b.c' }],
      'Bio'
    )
    const parsed = parseAnswerImport(JSON.stringify(payload))
    expect(parsed.answers).toHaveLength(1)
    expect(parsed.resumeBio).toBe('Bio')
  })

  it('accepts a raw answers1010 store dump', () => {
    const parsed = parseAnswerImport(
      JSON.stringify({
        store: [[1, { id: 1, fieldName: 'Email', answer: 'a@b.c' }]],
        autoIncrement: 2,
      })
    )
    expect(parsed.answers[0].fieldName).toBe('Email')
  })
})
