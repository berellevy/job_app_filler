import { AnswerRecordExtras } from '@src/shared/answers/types'

export type NewAnswer = {
  page?: string
  section: string
  fieldType: string
  fieldName: string
  answer: any
} & AnswerRecordExtras
export type SavedAnswer = NewAnswer & {
  id: number
  matchType?: string
}