import { applyVariantAnswer, MatchableRecord } from '../matching/variants'
import {
  containsAiTemplate,
  datePartsArray,
  resolveDateTemplate,
  resolveUnknownValue,
} from '../templates'
import { TemplateContext } from '../templates/types'
import { AiResolver } from '../templates/resolve'

const DATE_FIELD_TYPES = new Set(['MonthDayYear', 'MonthYear', 'Year'])

const asRecord = (answer: {
  answer: unknown
  path?: { fieldName?: string; fieldType?: string; section?: string } | null
  aliases?: string[]
  matchingRules?: MatchableRecord['matchingRules']
  variants?: MatchableRecord['variants']
  id?: number
}): MatchableRecord => ({
  id: answer.id ?? 0,
  fieldName: answer.path?.fieldName || '',
  fieldType: answer.path?.fieldType || '',
  section: answer.path?.section || '',
  answer: answer.answer,
  aliases: answer.aliases,
  matchingRules: answer.matchingRules,
  variants: answer.variants,
})

const coerceDateAnswer = (
  value: unknown,
  fieldType: string,
  context: TemplateContext
): unknown => {
  if (!DATE_FIELD_TYPES.has(fieldType)) {
    return value
  }
  if (typeof value === 'string') {
    const resolved = resolveDateTemplate(value, context)
    if (!resolved) return value
    const parts = datePartsArray(resolved.date, fieldType)
    if (fieldType === 'Year') return parts[0]
    return parts
  }
  if (
    value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    (value as { relative?: boolean }).relative === true
  ) {
    const relativeValue = String((value as { value?: unknown }).value ?? '')
    const resolved = resolveDateTemplate(relativeValue, context)
    if (!resolved) return value
    return {
      relative: false,
      value: datePartsArray(resolved.date, 'MonthDayYear'),
    }
  }
  return value
}

export type FillAnswer = {
  answer: unknown
  path: { fieldName: string; fieldType: string; section: string; page?: string } | null
  matchType?: string
  id?: number
  aliases?: string[]
  matchingRules?: MatchableRecord['matchingRules']
  variants?: MatchableRecord['variants']
  resolveError?: string
}

export const resolveAnswersForFill = async (
  answers: FillAnswer[],
  fieldType: string,
  context: TemplateContext,
  resolveAi?: AiResolver
): Promise<FillAnswer[]> => {
  const resolved: FillAnswer[] = []
  for (const answer of answers) {
    const variantValue = applyVariantAnswer(
      asRecord(answer),
      context.company,
      context.role
    )
    try {
      const result = await resolveUnknownValue(
        variantValue,
        { ...context, fieldLabel: context.fieldLabel || answer.path?.fieldName || '' },
        resolveAi
      )
      const coerced = coerceDateAnswer(result.value, fieldType, context)
      const aiFailed = containsAiTemplate(variantValue) && result.errors.length > 0
      if (aiFailed) {
        resolved.push({
          ...answer,
          answer: coerced,
          resolveError: result.errors.map((error) => error.message).join('; '),
        })
        continue
      }
      resolved.push({
        ...answer,
        answer: coerced,
        resolveError: result.errors.length
          ? result.errors.map((error) => error.message).join('; ')
          : undefined,
      })
    } catch (error) {
      resolved.push({
        ...answer,
        resolveError: error instanceof Error ? error.message : String(error),
      })
    }
  }
  return resolved.filter((answer) => {
    if (!answer.resolveError) return true
    return !containsAiTemplate(answer.answer)
  })
}
