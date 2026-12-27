import {
  AiSettings,
  DEFAULT_BASE_URLS,
  ProviderHttpRequest,
  providerRequiresApiKey,
} from './types'

const trimSlash = (value: string): string => value.replace(/\/+$/, '')

export const resolveProviderBaseUrl = (settings: AiSettings): string => {
  if (settings.provider === 'custom') {
    return trimSlash(settings.baseUrl || '')
  }
  if (settings.baseUrl.trim()) {
    return trimSlash(settings.baseUrl)
  }
  return trimSlash(DEFAULT_BASE_URLS[settings.provider])
}

export const buildProviderRequest = (
  settings: AiSettings,
  prompt: string
): ProviderHttpRequest => {
  const baseUrl = resolveProviderBaseUrl(settings)
  if (!baseUrl) {
    throw new Error('Custom provider requires a base URL')
  }
  if (providerRequiresApiKey(settings.provider) && !settings.apiKey.trim()) {
    throw new Error('No API key configured')
  }

  if (settings.provider === 'anthropic') {
    return {
      url: `${baseUrl}/messages`,
      headers: {
        'content-type': 'application/json',
        'x-api-key': settings.apiKey,
        'anthropic-version': '2023-06-01',
      },
      body: {
        model: settings.model,
        max_tokens: 800,
        messages: [{ role: 'user', content: prompt }],
      },
    }
  }

  if (settings.provider === 'gemini') {
    const key = encodeURIComponent(settings.apiKey)
    return {
      url: `${baseUrl}/models/${encodeURIComponent(settings.model)}:generateContent?key=${key}`,
      headers: {
        'content-type': 'application/json',
      },
      body: {
        contents: [{ role: 'user', parts: [{ text: prompt }] }],
      },
    }
  }

  const headers: Record<string, string> = {
    'content-type': 'application/json',
  }
  if (settings.apiKey.trim()) {
    headers.authorization = `Bearer ${settings.apiKey}`
  }
  if (settings.provider === 'openrouter') {
    headers['HTTP-Referer'] = 'https://github.com/berellevy/job_app_filler'
    headers['X-Title'] = 'Job App Filler'
  }
  return {
    url: `${baseUrl}/chat/completions`,
    headers,
    body: {
      model: settings.model,
      messages: [{ role: 'user', content: prompt }],
    },
  }
}

export const parseProviderResponse = (
  settings: AiSettings,
  payload: unknown
): string => {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Empty AI provider response')
  }
  const data = payload as Record<string, unknown>
  if (settings.provider === 'anthropic') {
    const content = data.content
    if (Array.isArray(content) && content[0] && typeof content[0] === 'object') {
      const text = (content[0] as { text?: string }).text
      if (text) return text.trim()
    }
    throw new Error('Anthropic response did not include text')
  }
  if (settings.provider === 'gemini') {
    const candidates = data.candidates
    if (Array.isArray(candidates) && candidates[0] && typeof candidates[0] === 'object') {
      const parts = (
        candidates[0] as { content?: { parts?: { text?: string }[] } }
      ).content?.parts
      const text = parts?.[0]?.text
      if (text) return text.trim()
    }
    throw new Error('Gemini response did not include text')
  }
  const choices = data.choices
  if (Array.isArray(choices) && choices[0] && typeof choices[0] === 'object') {
    const message = (choices[0] as { message?: { content?: string } }).message
    if (message?.content) return message.content.trim()
  }
  throw new Error('Provider response did not include text')
}

export const missingKeyError = (settings: AiSettings): string | null => {
  if (providerRequiresApiKey(settings.provider) && !settings.apiKey.trim()) {
    return 'No API key configured. Add a local BYO AI key in Options.'
  }
  if (settings.provider === 'custom' && !settings.baseUrl.trim()) {
    return 'Custom provider requires a base URL.'
  }
  return null
}
