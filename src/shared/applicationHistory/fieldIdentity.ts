import type { AnswerSource, LoggedQuestionAnswer } from './types'

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const SOURCE_PRIORITY: Record<AnswerSource, number> = {
  fill: 5,
  'saved-answer': 5,
  edit: 4,
  user: 4,
  stored: 3,
  unknown: 2,
  page: 1,
}

export function normalizeQuestionLabel(label: string): string {
  return label
    .replace(/[\s*✱]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

export function normalizeSection(section: string): string {
  return section.replace(/\s+/g, ' ').trim()
}

export function isUuidFieldKey(fieldKey: string): boolean {
  return UUID_RE.test(fieldKey.trim())
}

export function buildDeterministicFieldKey(input: {
  id?: string | null
  name?: string | null
  section?: string | null
  label?: string | null
}): string {
  const id = input.id?.trim()
  if (id) {
    return id
  }
  const name = input.name?.trim()
  if (name) {
    return name
  }
  const section = normalizeSection(input.section ?? '')
  const label = normalizeQuestionLabel(input.label ?? '')
  if (section && label) {
    return `${section}::${label}`
  }
  return label || section || 'field'
}

export function identityForAnswer(answer: {
  fieldKey: string
  questionLabel: string
  section?: string
}): string {
  if (answer.fieldKey && !isUuidFieldKey(answer.fieldKey)) {
    return `key:${answer.fieldKey}`
  }
  const section = normalizeSection(answer.section ?? '')
  const label = normalizeQuestionLabel(answer.questionLabel)
  return `label:${section}::${label}`
}

export function sourcePriority(source: AnswerSource): number {
  return SOURCE_PRIORITY[source] ?? 0
}

export function mergeLoggedAnswers(
  existing: LoggedQuestionAnswer,
  incoming: LoggedQuestionAnswer
): LoggedQuestionAnswer {
  const existingPriority = sourcePriority(existing.answerSource)
  const incomingPriority = sourcePriority(incoming.answerSource)
  const preferred =
    incomingPriority > existingPriority
      ? incoming
      : incomingPriority < existingPriority
        ? existing
        : incoming.timestamp >= existing.timestamp
          ? incoming
          : existing
  const fallback = preferred === incoming ? existing : incoming
  const fieldKey = !isUuidFieldKey(preferred.fieldKey)
    ? preferred.fieldKey
    : !isUuidFieldKey(fallback.fieldKey)
      ? fallback.fieldKey
      : preferred.fieldKey

  return {
    fieldKey,
    questionLabel:
      normalizeQuestionLabel(preferred.questionLabel) ||
      normalizeQuestionLabel(fallback.questionLabel),
    section: preferred.section || fallback.section,
    fieldType: preferred.fieldType || fallback.fieldType,
    filledValue: preferred.filledValue || fallback.filledValue,
    status:
      preferred.filledValue || preferred.status !== 'unmatched'
        ? preferred.status
        : fallback.status,
    answerSource: preferred.answerSource,
    timestamp: preferred.timestamp,
  }
}

export function controlFromContainer(container: HTMLElement): HTMLElement {
  if (container.matches('input, textarea, select')) {
    return container
  }
  const nested = container.querySelector('input, textarea, select')
  return nested instanceof HTMLElement ? nested : container
}

export function fieldKeyFromContainer(
  container: HTMLElement,
  section: string,
  label: string
): string {
  const control = controlFromContainer(container)
  return buildDeterministicFieldKey({
    id: control.getAttribute('id') || container.getAttribute('id'),
    name: control.getAttribute('name') || container.getAttribute('name'),
    section,
    label,
  })
}
