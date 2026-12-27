import { describe, expect, it } from 'vitest'
import { applyVariantAnswer, rankAnswerMatches, reorderList } from './ranking'

const records = [
  {
    id: 1,
    fieldName: 'First Name',
    fieldType: 'TextInput',
    section: 'My Information',
    answer: 'Ada',
  },
  {
    id: 2,
    fieldName: 'Legal First Name',
    fieldType: 'TextInput',
    section: 'My Information',
    answer: 'Augusta',
    aliases: ['Given Name'],
  },
  {
    id: 3,
    fieldName: 'Email',
    fieldType: 'TextInput',
    section: 'My Information',
    answer: 'ada@example.com',
    matchingRules: [{ type: 'contains' as const, pattern: 'e-mail' }],
  },
  {
    id: 4,
    fieldName: 'First Name',
    fieldType: 'TextInput',
    section: 'Emergency Contact',
    answer: 'Grace',
  },
  {
    id: 5,
    fieldName: 'How did you hear about us?',
    fieldType: 'SimpleDropdown',
    section: '',
    answer: ['LinkedIn', 'Company Website'],
    variants: [
      { company: 'acme', answer: ['Acme Careers', 'LinkedIn'] },
      { role: 'intern', answer: ['Campus Event'] },
    ],
  },
]

describe('match ranking', () => {
  it('reports exact, alias, rule, and elasticlunr scores', () => {
    const inspection = rankAnswerMatches(records, {
      fieldName: 'First Name',
      fieldType: 'TextInput',
      section: 'My Information',
    })
    expect(inspection.winner?.id).toBe(1)
    expect(inspection.winner?.components.exactFieldName).toBe(10)
    expect(inspection.winner?.score).toBeGreaterThan(1)
    expect(inspection.candidates.some((c) => c.elasticlunrHit)).toBe(true)
    const otherSection = inspection.candidates.find((c) => c.id === 4)
    expect(otherSection?.filteredOut).toBe(true)
    expect(otherSection?.filterReasons).toContain('section filter')
    expect(otherSection?.components.exactFieldName).toBe(10)
  })

  it('matches aliases and matching rules', () => {
    const aliasInspection = rankAnswerMatches(records, {
      fieldName: 'Given Name',
      fieldType: 'TextInput',
      section: 'My Information',
    })
    expect(aliasInspection.winner?.id).toBe(2)
    expect(aliasInspection.winner?.matchType).toBe('alias')
    expect(aliasInspection.winner?.reasons.join(' ')).toMatch(/Alias match/)

    const ruleInspection = rankAnswerMatches(records, {
      fieldName: 'Personal e-mail address',
      fieldType: 'TextInput',
      section: 'My Information',
    })
    expect(ruleInspection.winner?.id).toBe(3)
    expect(ruleInspection.winner?.matchType).toBe('rule')
  })

  it('exposes ranked candidates even when they are not the winner', () => {
    const inspection = rankAnswerMatches(records, {
      fieldName: 'Name',
      fieldType: 'TextInput',
      section: 'My Information',
    })
    expect(inspection.candidates.length).toBe(records.length)
    const scored = inspection.candidates.filter((c) => c.elasticlunrHit)
    expect(scored.length).toBeGreaterThan(0)
    scored.forEach((candidate) => {
      expect(candidate.elasticlunrScore).toBeGreaterThan(0)
      expect(candidate.reasons.length).toBeGreaterThan(0)
    })
  })

  it('selects company and role variants and reorders backups', () => {
    const record = records[4]
    expect(applyVariantAnswer(record, 'acme', 'Engineer')).toEqual([
      'Acme Careers',
      'LinkedIn',
    ])
    expect(applyVariantAnswer(record, 'other', 'intern')).toEqual([
      'Campus Event',
    ])
    expect(applyVariantAnswer(record, 'other', 'Engineer')).toEqual([
      'LinkedIn',
      'Company Website',
    ])
    expect(reorderList(['a', 'b', 'c'], 2, 0)).toEqual(['c', 'a', 'b'])
  })
})
