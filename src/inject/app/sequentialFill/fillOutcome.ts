import { FieldFillStatus, FillableField } from './types'

export type FillOutcome = {
  status: Extract<FieldFillStatus, 'filled' | 'unmatched' | 'error'>
  reason?: string
}

function hasPresentValue(value: unknown): boolean {
  if (value == null) {
    return false
  }
  if (typeof value === 'string') {
    return value.trim().length > 0
  }
  if (typeof value === 'boolean' || typeof value === 'number') {
    return true
  }
  if (Array.isArray(value)) {
    return value.some((entry) => hasPresentValue(entry))
  }
  return true
}

/**
 * Classify a field after a direct fill attempt.
 * Matched fields are always filled in place; nothing is flagged for review.
 */
export async function classifyFillOutcome(
  field: FillableField
): Promise<FillOutcome> {
  const fieldError = field.getError()
  if (fieldError) {
    return { status: 'error', reason: fieldError }
  }

  let answerCount = 0
  try {
    answerCount = await field.getAnswerCount()
  } catch (error) {
    return {
      status: 'error',
      reason: error instanceof Error ? error.message : 'Answer lookup failed',
    }
  }

  if (answerCount === 0) {
    return { status: 'unmatched', reason: 'No saved answer' }
  }

  try {
    if (await field.isCurrentlyFilled()) {
      return { status: 'filled' }
    }
  } catch {
    // Fall through to current-value inspection.
  }

  if (field.getCurrentValue && hasPresentValue(field.getCurrentValue())) {
    return { status: 'filled' }
  }

  return { status: 'unmatched', reason: 'No matching answer' }
}
