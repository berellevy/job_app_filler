import { AnswerVariant, MatchingRule } from './types'

export type EditableRecord = {
  id?: number
  section: string
  fieldType: string
  fieldName: string
  answer: unknown
  aliases: string[]
  matchingRules: MatchingRule[]
  variants: AnswerVariant[]
}

export const emptyRecord = (): EditableRecord => ({
  section: '',
  fieldType: 'TextInput',
  fieldName: '',
  answer: '',
  aliases: [],
  matchingRules: [],
  variants: [],
})

export const answerToEditorText = (answer: unknown): string => {
  if (typeof answer === 'string') return answer
  if (Array.isArray(answer) && answer.every((item) => typeof item === 'string')) {
    return (answer as string[]).join('\n')
  }
  return JSON.stringify(answer, null, 2)
}

export const editorTextToAnswer = (
  text: string,
  fieldType: string
): unknown => {
  const trimmed = text.trim()
  if (fieldType === 'SimpleDropdown' || fieldType === 'Dropdown') {
    return text
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
  }
  if (
    (trimmed.startsWith('[') && trimmed.endsWith(']')) ||
    (trimmed.startsWith('{') && trimmed.endsWith('}'))
  ) {
    try {
      return JSON.parse(trimmed)
    } catch {
      return text
    }
  }
  return text
}

export const parseCsvList = (value: string): string[] =>
  value
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
