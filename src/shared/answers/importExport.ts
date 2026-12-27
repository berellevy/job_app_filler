import { AnswerExportPayload } from './types'

export const buildAnswerExport = (
  answers: unknown[],
  resumeBio?: string
): AnswerExportPayload => ({
  version: 1,
  exportedAt: new Date().toISOString(),
  answers,
  resumeBio,
})

export const parseAnswerImport = (
  raw: string
): { answers: Record<string, unknown>[]; resumeBio?: string } => {
  const parsed = JSON.parse(raw) as unknown
  if (Array.isArray(parsed)) {
    return { answers: parsed as Record<string, unknown>[] }
  }
  if (parsed && typeof parsed === 'object') {
    const payload = parsed as {
      answers?: unknown
      resumeBio?: unknown
      store?: unknown
    }
    if (Array.isArray(payload.answers)) {
      return {
        answers: payload.answers as Record<string, unknown>[],
        resumeBio:
          typeof payload.resumeBio === 'string' ? payload.resumeBio : undefined,
      }
    }
    if (Array.isArray(payload.store)) {
      const answers = payload.store
        .map((entry) => (Array.isArray(entry) ? entry[1] : entry))
        .filter((entry) => entry && typeof entry === 'object') as Record<
        string,
        unknown
      >[]
      return { answers }
    }
  }
  throw new Error('Unrecognized answers JSON format')
}
