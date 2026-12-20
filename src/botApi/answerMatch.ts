import {
  AnswerLookupHit,
  AnswerLookupQuery,
  JafFieldValue,
  StoredAnswerRecord,
} from './types'
import { normalizeLabel, tokenize } from './text'

function scoreLabels(query: string, candidate: string): number {
  const left = normalizeLabel(query).toLowerCase()
  const right = normalizeLabel(candidate).toLowerCase()
  if (!left || !right) {
    return 0
  }
  if (left === right) {
    return 1
  }
  if (left.startsWith(right) || right.startsWith(left)) {
    return 0.86
  }
  if (left.includes(right) || right.includes(left)) {
    return 0.74
  }
  const queryTokens = new Set(tokenize(left))
  const candidateTokens = tokenize(right)
  if (queryTokens.size === 0 || candidateTokens.length === 0) {
    return 0
  }
  const overlap = candidateTokens.filter((token) => queryTokens.has(token)).length
  const ratio = overlap / Math.max(queryTokens.size, candidateTokens.length)
  return ratio >= 0.5 ? Number((0.5 + ratio / 2).toFixed(3)) : 0
}

export function normalizeStoredAnswer(answer: unknown): JafFieldValue {
  if (answer === null || answer === undefined) {
    return null
  }
  if (typeof answer === 'boolean' || typeof answer === 'number') {
    return answer
  }
  if (typeof answer === 'string') {
    return answer
  }
  if (Array.isArray(answer)) {
    if (answer.length === 0) {
      return []
    }
    if (answer.every((item) => typeof item === 'string' || typeof item === 'number')) {
      return answer.map((item) => String(item))
    }
    if (
      answer.every(
        (item) =>
          Array.isArray(item) &&
          (typeof item[0] === 'string' || typeof item[0] === 'number')
      )
    ) {
      return answer.map((item) => String((item as [string | number])[0]))
    }
    return answer.map((item) => String(item))
  }
  return String(answer)
}

export function lookupStoredAnswers(
  queries: AnswerLookupQuery[],
  records: StoredAnswerRecord[]
): AnswerLookupHit[] {
  return queries.map((query) => {
    let best: { record: StoredAnswerRecord; score: number } | null = null
    for (const record of records) {
      let score = scoreLabels(query.label, record.fieldName)
      if (
        score > 0 &&
        query.section &&
        record.section &&
        normalizeLabel(query.section).toLowerCase() ===
          normalizeLabel(record.section).toLowerCase()
      ) {
        score = Math.min(1, score + 0.05)
      }
      if (!best || score > best.score) {
        best = { record, score }
      }
    }
    if (!best || best.score < 0.5) {
      return { id: query.id, hasStoredAnswer: false }
    }
    return {
      id: query.id,
      hasStoredAnswer: true,
      matchedScore: best.score,
      answer: normalizeStoredAnswer(best.record.answer),
    }
  })
}
