import { DataStore } from '@src/contentScript/utils/storage/DataStore'
import { SavedAnswer } from '@src/contentScript/utils/storage/DataStoreTypes'
import { parseAnswerImport } from '@src/shared/answers/importExport'
import { loadResumeBio, saveResumeBio } from '@src/shared/ai/storage'

const STORE_NAME = 'answers1010'

export const loadAnswerStore = async (): Promise<DataStore> => {
  const store = new DataStore(STORE_NAME)
  await store.load()
  return store
}

export const replaceAllAnswers = async (
  records: Record<string, unknown>[]
): Promise<SavedAnswer[]> => {
  const store = await loadAnswerStore()
  for (const existing of store.getAll()) {
    store.delete(existing.id)
  }
  const saved: SavedAnswer[] = []
  for (const record of records) {
    const { id, matchType, ...rest } = record as SavedAnswer
    saved.push(
      store.add(
        {
          section: String(rest.section || ''),
          fieldType: String(rest.fieldType || 'TextInput'),
          fieldName: String(rest.fieldName || ''),
          answer: rest.answer,
          aliases: rest.aliases,
          matchingRules: rest.matchingRules,
          variants: rest.variants,
        },
        typeof id === 'number' ? id : null
      )
    )
  }
  return store.getAll()
}

export const importAnswersJson = async (raw: string): Promise<SavedAnswer[]> => {
  const parsed = parseAnswerImport(raw)
  if (parsed.resumeBio !== undefined) {
    await saveResumeBio(parsed.resumeBio)
  }
  return replaceAllAnswers(parsed.answers)
}

export { loadResumeBio, saveResumeBio }
