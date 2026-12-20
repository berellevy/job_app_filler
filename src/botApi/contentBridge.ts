import { answers1010 } from '@src/contentScript/utils/storage/Answers1010'
import { lookupFromRecords, startIsolatedBridge } from './bridge/isolatedServer'
import { AnswerLookupQuery, StoredAnswerRecord } from './types'

function currentRecords(): StoredAnswerRecord[] {
  return answers1010.getAll().map((record) => ({
    fieldName: record.fieldName,
    section: record.section,
    fieldType: record.fieldType,
    answer: record.answer,
  }))
}

export function startBotApiIsolatedBridge(): void {
  startIsolatedBridge({
    ping: async () => ({ ready: answers1010.loaded }),
    lookupAnswers: async (queries: AnswerLookupQuery[]) => {
      if (!answers1010.loaded) {
        await answers1010.load()
      }
      return lookupFromRecords(queries, currentRecords())
    },
  })
}
