import { prepareAiPrompt } from './prompt'
import {
  buildProviderRequest,
  missingKeyError,
  parseProviderResponse,
} from './providers'
import {
  AiCompletionRequest,
  AiCompletionResult,
  AiSettings,
  DEFAULT_AI_SETTINGS,
} from './types'
import { EMPTY_TEMPLATE_CONTEXT, TemplateContext } from '../templates/types'

export type FetchLike = (
  input: string,
  init: {
    method: string
    headers: Record<string, string>
    body: string
    signal?: AbortSignal
  }
) => Promise<{
  ok: boolean
  status: number
  json: () => Promise<unknown>
  text: () => Promise<string>
}>

export const completeAiPrompt = async (
  request: AiCompletionRequest,
  settings: AiSettings = DEFAULT_AI_SETTINGS,
  options: {
    resumeBio?: string
    templateContext?: TemplateContext
    fetchImpl?: FetchLike
    timeoutMs?: number
  } = {}
): Promise<AiCompletionResult> => {
  const keyError = missingKeyError(settings)
  if (keyError) {
    return { ok: false, error: keyError, provider: settings.provider }
  }

  const prepared = prepareAiPrompt(
    request.prompt,
    options.templateContext || EMPTY_TEMPLATE_CONTEXT,
    request.questionContext,
    options.resumeBio || '',
    settings.attachResumeBio
  )

  let httpRequest
  try {
    httpRequest = buildProviderRequest(settings, prepared.prompt)
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : String(error),
      provider: settings.provider,
    }
  }

  const timeoutMs = options.timeoutMs ?? 30000
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  const fetchImpl = options.fetchImpl || (fetch as unknown as FetchLike)

  try {
    const response = await fetchImpl(httpRequest.url, {
      method: 'POST',
      headers: httpRequest.headers,
      body: JSON.stringify(httpRequest.body),
      signal: controller.signal,
    })
    if (!response.ok) {
      const body = await response.text()
      return {
        ok: false,
        error: `AI provider error (${response.status}): ${body.slice(0, 240)}`,
        provider: settings.provider,
      }
    }
    const payload = await response.json()
    const text = parseProviderResponse(settings, payload)
    return { ok: true, text, provider: settings.provider }
  } catch (error) {
    const aborted =
      (error instanceof Error && error.name === 'AbortError') ||
      controller.signal.aborted
    return {
      ok: false,
      error: aborted
        ? `AI request timed out after ${timeoutMs}ms`
        : error instanceof Error
          ? error.message
          : String(error),
      provider: settings.provider,
    }
  } finally {
    clearTimeout(timer)
  }
}
