import {
  AI_SETTINGS_KEY,
  AiSettings,
  DEFAULT_AI_SETTINGS,
  DEFAULT_MODELS,
  RESUME_BIO_KEY,
} from './types'

const canUseChromeStorage = (): boolean =>
  typeof chrome !== 'undefined' && Boolean(chrome.storage?.local)

export const loadAiSettings = async (): Promise<AiSettings> => {
  if (!canUseChromeStorage()) {
    return { ...DEFAULT_AI_SETTINGS }
  }
  const result = await chrome.storage.local.get(AI_SETTINGS_KEY)
  const stored = result[AI_SETTINGS_KEY] as Partial<AiSettings> | undefined
  const provider = stored?.provider || DEFAULT_AI_SETTINGS.provider
  return {
    ...DEFAULT_AI_SETTINGS,
    ...stored,
    provider,
    model: stored?.model || DEFAULT_MODELS[provider],
    apiKey: stored?.apiKey || '',
    baseUrl: stored?.baseUrl || '',
    attachResumeBio:
      stored?.attachResumeBio ?? DEFAULT_AI_SETTINGS.attachResumeBio,
  }
}

export const saveAiSettings = async (settings: AiSettings): Promise<void> => {
  if (!canUseChromeStorage()) return
  await chrome.storage.local.set({ [AI_SETTINGS_KEY]: settings })
}

export const loadResumeBio = async (): Promise<string> => {
  if (!canUseChromeStorage()) return ''
  const result = await chrome.storage.local.get(RESUME_BIO_KEY)
  return typeof result[RESUME_BIO_KEY] === 'string' ? result[RESUME_BIO_KEY] : ''
}

export const saveResumeBio = async (resumeBio: string): Promise<void> => {
  if (!canUseChromeStorage()) return
  await chrome.storage.local.set({ [RESUME_BIO_KEY]: resumeBio })
}
