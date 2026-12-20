import { answers1010 } from '@src/contentScript/utils/storage/Answers1010'
import {
  lookupFromRecords,
  metadataFromRecords,
  startIsolatedBridge,
} from './bridge/isolatedServer'
import { createJafRuntime } from './runtime'
import { AnswerLookupQuery, StoredAnswerRecord } from './types'

function currentRecords(): StoredAnswerRecord[] {
  return answers1010.getAll().map((record) => ({
    fieldName: record.fieldName,
    section: record.section,
    fieldType: record.fieldType,
    answer: record.answer,
  }))
}

async function ensureAnswersLoaded(): Promise<void> {
  if (!answers1010.loaded) {
    await answers1010.load()
  }
}

export function startBotApiIsolatedBridge(): void {
  const isolatedFill = createJafRuntime({
    lookupAnswers: async (queries: AnswerLookupQuery[]) => {
      await ensureAnswersLoaded()
      return lookupFromRecords(queries, currentRecords())
    },
  })

  startIsolatedBridge({
    ping: async () => ({ ready: answers1010.loaded }),
    matchMetadata: async (queries: AnswerLookupQuery[]) => {
      await ensureAnswersLoaded()
      return metadataFromRecords(queries, currentRecords())
    },
    fillKnown: async (options) => isolatedFill.fillKnown(options),
  })
}
