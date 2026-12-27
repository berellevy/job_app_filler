import { AnswerRecordExtras, AnswerVariant } from '../answers/types'

export type MatchableRecord = {
  id: number
  fieldName: string
  fieldType: string
  section: string
  answer: unknown
} & AnswerRecordExtras

const normalize = (value: string | undefined | null): string =>
  (value || '').trim().toLowerCase()

export const applyVariantAnswer = (
  record: MatchableRecord,
  company?: string,
  role?: string
): unknown => {
  const variants = record.variants || []
  const companyNorm = normalize(company)
  const roleNorm = normalize(role)
  const exact = variants.find(
    (variant: AnswerVariant) =>
      variant.company &&
      variant.role &&
      normalize(variant.company) === companyNorm &&
      normalize(variant.role) === roleNorm
  )
  if (exact) return exact.answer
  const companyOnly = variants.find(
    (variant: AnswerVariant) =>
      variant.company &&
      !variant.role &&
      normalize(variant.company) === companyNorm
  )
  if (companyOnly) return companyOnly.answer
  const roleOnly = variants.find(
    (variant: AnswerVariant) =>
      variant.role && !variant.company && normalize(variant.role) === roleNorm
  )
  if (roleOnly) return roleOnly.answer
  return record.answer
}

export const reorderList = <T>(items: T[], from: number, to: number): T[] => {
  if (
    from < 0 ||
    to < 0 ||
    from >= items.length ||
    to >= items.length ||
    from === to
  ) {
    return items.slice()
  }
  const next = items.slice()
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return next
}
