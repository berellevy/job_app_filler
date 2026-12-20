export type AiProviderId =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'openrouter'
  | 'ollama'
  | 'custom'

export type AiSettings = {
  provider: AiProviderId
  apiKey: string
  model: string
  baseUrl: string
  attachResumeBio: boolean
}

export type AiQuestionContext = {
  questionLabel?: string
  company?: string
  role?: string
  fieldType?: string
}

export type AiCompletionRequest = {
  prompt: string
  questionContext?: AiQuestionContext
}

export type AiCompletionResult = {
  ok: boolean
  text?: string
  error?: string
  provider: AiProviderId
}

export type ProviderHttpRequest = {
  url: string
  headers: Record<string, string>
  body: unknown
}

export const AI_SETTINGS_KEY = 'jafAiSettings'
export const RESUME_BIO_KEY = 'jafResumeBio'

export const DEFAULT_MODELS: Record<AiProviderId, string> = {
  openai: 'gpt-4o-mini',
  anthropic: 'claude-3-5-haiku-latest',
  gemini: 'gemini-2.0-flash',
  openrouter: 'openai/gpt-4o-mini',
  ollama: 'llama3.2',
  custom: 'gpt-4o-mini',
}

export const DEFAULT_BASE_URLS: Record<AiProviderId, string> = {
  openai: 'https://api.openai.com/v1',
  anthropic: 'https://api.anthropic.com/v1',
  gemini: 'https://generativelanguage.googleapis.com/v1beta',
  openrouter: 'https://openrouter.ai/api/v1',
  ollama: 'http://localhost:11434/v1',
  custom: '',
}

export const DEFAULT_AI_SETTINGS: AiSettings = {
  provider: 'openai',
  apiKey: '',
  model: DEFAULT_MODELS.openai,
  baseUrl: '',
  attachResumeBio: true,
}

export const providerRequiresApiKey = (provider: AiProviderId): boolean =>
  provider !== 'ollama'
