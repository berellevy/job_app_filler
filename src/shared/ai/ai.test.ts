import { describe, expect, it } from 'vitest'
import { completeAiPrompt } from './complete'
import { prepareAiPrompt } from './prompt'
import {
  buildProviderRequest,
  missingKeyError,
  parseProviderResponse,
} from './providers'
import { DEFAULT_AI_SETTINGS, AiSettings } from './types'

const context = {
  company: 'Acme',
  role: 'Engineer',
  jobTitle: 'Engineer',
  url: 'https://example.com',
  domain: 'example.com',
  pageTitle: 'Engineer',
  fieldLabel: 'Why us?',
}

describe('AI prompt preparation', () => {
  it('resolves inner tokens before sending the prompt', () => {
    const prepared = prepareAiPrompt(
      'Write a short answer for {{fieldLabel}} at {{company}}.',
      context,
      { questionLabel: 'Why us?', company: 'Acme', role: 'Engineer' },
      'Built compilers.',
      true
    )
    expect(prepared.prompt).toContain('Why us?')
    expect(prepared.prompt).toContain('Acme')
    expect(prepared.prompt).toContain('Built compilers.')
    expect(prepared.prompt).not.toContain('{{company}}')
    expect(prepared.resolvedInnerTokens).toBe(true)
  })
})

describe('provider adapters', () => {
  const settings = (overrides: Partial<AiSettings>): AiSettings => ({
    ...DEFAULT_AI_SETTINGS,
    apiKey: 'sk-test',
    ...overrides,
  })

  it('builds OpenAI-compatible, Anthropic, Gemini, OpenRouter, and Ollama requests', () => {
    const openai = buildProviderRequest(settings({ provider: 'openai' }), 'Hi')
    expect(openai.url).toBe('https://api.openai.com/v1/chat/completions')
    expect(openai.headers.authorization).toBe('Bearer sk-test')

    const anthropic = buildProviderRequest(
      settings({ provider: 'anthropic', model: 'claude-3-5-haiku-latest' }),
      'Hi'
    )
    expect(anthropic.url).toBe('https://api.anthropic.com/v1/messages')
    expect(anthropic.headers['x-api-key']).toBe('sk-test')

    const gemini = buildProviderRequest(
      settings({ provider: 'gemini', model: 'gemini-2.0-flash' }),
      'Hi'
    )
    expect(gemini.url).toContain('generateContent?key=sk-test')

    const openrouter = buildProviderRequest(
      settings({ provider: 'openrouter', model: 'openai/gpt-4o-mini' }),
      'Hi'
    )
    expect(openrouter.url).toBe('https://openrouter.ai/api/v1/chat/completions')

    const ollama = buildProviderRequest(
      settings({ provider: 'ollama', apiKey: '', model: 'llama3.2' }),
      'Hi'
    )
    expect(ollama.url).toBe('http://localhost:11434/v1/chat/completions')
    expect(ollama.headers.authorization).toBeUndefined()

    const custom = buildProviderRequest(
      settings({
        provider: 'custom',
        baseUrl: 'https://llm.example/v1',
        model: 'local-model',
      }),
      'Hi'
    )
    expect(custom.url).toBe('https://llm.example/v1/chat/completions')
  })

  it('parses provider responses', () => {
    expect(
      parseProviderResponse(settings({ provider: 'openai' }), {
        choices: [{ message: { content: ' Hello ' } }],
      })
    ).toBe('Hello')
    expect(
      parseProviderResponse(settings({ provider: 'anthropic' }), {
        content: [{ text: 'Hi there' }],
      })
    ).toBe('Hi there')
    expect(
      parseProviderResponse(settings({ provider: 'gemini' }), {
        candidates: [{ content: { parts: [{ text: 'Gemini says hi' }] } }],
      })
    ).toBe('Gemini says hi')
  })
})

describe('AI fallbacks', () => {
  it('fails gracefully when no API key is configured', async () => {
    expect(missingKeyError({ ...DEFAULT_AI_SETTINGS, apiKey: '' })).toMatch(
      /No API key/
    )
    const result = await completeAiPrompt(
      { prompt: 'Hello' },
      { ...DEFAULT_AI_SETTINGS, apiKey: '' }
    )
    expect(result.ok).toBe(false)
    expect(result.error).toMatch(/No API key/)
  })

  it('returns provider errors without throwing', async () => {
    const result = await completeAiPrompt(
      { prompt: 'Hello' },
      { ...DEFAULT_AI_SETTINGS, apiKey: 'sk-test' },
      {
        fetchImpl: async () => ({
          ok: false,
          status: 401,
          json: async () => ({}),
          text: async () => 'unauthorized',
        }),
      }
    )
    expect(result.ok).toBe(false)
    expect(result.error).toMatch(/401/)
  })

  it('returns timeout errors without throwing', async () => {
    const result = await completeAiPrompt(
      { prompt: 'Hello' },
      { ...DEFAULT_AI_SETTINGS, apiKey: 'sk-test' },
      {
        timeoutMs: 10,
        fetchImpl: (_url, init) =>
          new Promise((_, reject) => {
            init.signal?.addEventListener('abort', () => {
              const error = new Error('aborted')
              error.name = 'AbortError'
              reject(error)
            })
          }),
      }
    )
    expect(result.ok).toBe(false)
    expect(result.error).toMatch(/timed out/)
  })
})
