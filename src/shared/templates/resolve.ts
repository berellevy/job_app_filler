import { contextValue } from './context'
import {
  defaultDateFormat,
  formatDate,
  parseDateExpression,
  resolveDateExpression,
  toDateParts,
} from './dates'
import {
  evaluateMathExpression,
  formatMathResult,
  looksLikeMathExpression,
} from './math'
import {
  extractAiPrompt,
  findTemplateTokens,
  isAiToken,
  splitPipes,
} from './tokens'
import {
  DateParts,
  EMPTY_TEMPLATE_CONTEXT,
  TemplateContext,
  TemplateResolveError,
  TemplateResolveResult,
} from './types'

export type AiResolver = (prompt: string) => Promise<string>

const CONTEXT_KEYS = new Set([
  'company',
  'role',
  'jobtitle',
  'url',
  'domain',
  'pagetitle',
  'fieldlabel',
])

export const resolveExpression = (
  inner: string,
  context: TemplateContext = EMPTY_TEMPLATE_CONTEXT
): string => {
  const { expression, pipes } = splitPipes(inner)
  const now = context.now ?? new Date()
  const dateExpr = parseDateExpression(expression)
  if (dateExpr) {
    const date = resolveDateExpression(dateExpr, now)
    const pattern = pipes[0] || defaultDateFormat(dateExpr.base)
    return formatDate(date, pattern)
  }

  if (CONTEXT_KEYS.has(expression.trim().toLowerCase()) && pipes.length === 0) {
    return contextValue(context, expression) ?? ''
  }

  if (looksLikeMathExpression(expression) && pipes.length === 0) {
    return formatMathResult(evaluateMathExpression(expression))
  }

  throw new Error(`Unsupported template expression "${inner}"`)
}

export const resolveTemplateString = (
  input: string,
  context: TemplateContext = EMPTY_TEMPLATE_CONTEXT
): TemplateResolveResult => {
  const errors: TemplateResolveError[] = []
  const tokens = findTemplateTokens(input)
  if (tokens.length === 0) {
    return { output: input, errors, usedAi: false }
  }

  let output = ''
  let cursor = 0
  let usedAi = false
  for (const token of tokens) {
    output += input.slice(cursor, token.start)
    if (isAiToken(token.inner)) {
      usedAi = true
      output += token.raw
    } else {
      try {
        output += resolveExpression(token.inner, context)
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error)
        errors.push({ token: token.raw, message })
        output += token.raw
      }
    }
    cursor = token.end
  }
  output += input.slice(cursor)
  return { output, errors, usedAi }
}

export const resolveDateTemplate = (
  input: string,
  context: TemplateContext = EMPTY_TEMPLATE_CONTEXT
): { parts: DateParts; date: Date } | null => {
  const tokens = findTemplateTokens(input)
  const source =
    tokens.length === 1 && tokens[0].raw === input.trim()
      ? tokens[0].inner
      : input.trim()
  const { expression } = splitPipes(source)
  const parsed = parseDateExpression(expression)
  if (!parsed) {
    const iso = source.match(/^(\d{4})-(\d{2})-(\d{2})$/)
    if (iso) {
      const date = new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]))
      return { date, parts: toDateParts(date) }
    }
    const slash = source.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
    if (slash) {
      const date = new Date(Number(slash[3]), Number(slash[1]) - 1, Number(slash[2]))
      return { date, parts: toDateParts(date) }
    }
    if (!input.includes('{{')) {
      return null
    }
    const resolved = resolveTemplateString(input, context)
    const nested = resolveDateTemplate(resolved.output, context)
    return nested
  }
  const date = resolveDateExpression(parsed, context.now ?? new Date())
  return { date, parts: toDateParts(date) }
}

const replaceAiTokens = async (
  input: string,
  context: TemplateContext,
  resolveAi: AiResolver
): Promise<TemplateResolveResult> => {
  const tokens = findTemplateTokens(input).filter((token) => isAiToken(token.inner))
  if (tokens.length === 0) {
    return resolveTemplateString(input, context)
  }

  const errors: TemplateResolveError[] = []
  let output = ''
  let cursor = 0
  for (const token of tokens) {
    output += input.slice(cursor, token.start)
    const promptSource = extractAiPrompt(token.inner)
    const prepared = resolveTemplateString(promptSource, context)
    errors.push(...prepared.errors)
    try {
      const aiOutput = await resolveAi(prepared.output)
      output += aiOutput
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error)
      errors.push({ token: token.raw, message })
      output += token.raw
    }
    cursor = token.end
  }
  output += input.slice(cursor)
  const deterministic = resolveTemplateString(output, context)
  return {
    output: deterministic.output,
    errors: [...errors, ...deterministic.errors],
    usedAi: true,
  }
}

export const resolveTemplateStringAsync = async (
  input: string,
  context: TemplateContext = EMPTY_TEMPLATE_CONTEXT,
  resolveAi?: AiResolver
): Promise<TemplateResolveResult> => {
  if (!resolveAi) {
    return resolveTemplateString(input, context)
  }
  return replaceAiTokens(input, context, resolveAi)
}

export const resolveUnknownValue = async (
  value: unknown,
  context: TemplateContext,
  resolveAi?: AiResolver
): Promise<{ value: unknown; errors: TemplateResolveError[]; usedAi: boolean }> => {
  if (typeof value === 'string') {
    const result = await resolveTemplateStringAsync(value, context, resolveAi)
    return { value: result.output, errors: result.errors, usedAi: result.usedAi }
  }
  if (Array.isArray(value)) {
    const errors: TemplateResolveError[] = []
    let usedAi = false
    const next = []
    for (const item of value) {
      const resolved = await resolveUnknownValue(item, context, resolveAi)
      next.push(resolved.value)
      errors.push(...resolved.errors)
      usedAi = usedAi || resolved.usedAi
    }
    return { value: next, errors, usedAi }
  }
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    if (record.relative === true && typeof record.value === 'string') {
      const date = resolveDateTemplate(String(record.value), context)
      if (date) {
        return {
          value: {
            relative: false,
            value: [date.parts.month, date.parts.day, date.parts.year],
          },
          errors: [],
          usedAi: false,
        }
      }
    }
    const errors: TemplateResolveError[] = []
    let usedAi = false
    const next: Record<string, unknown> = {}
    for (const [key, item] of Object.entries(record)) {
      const resolved = await resolveUnknownValue(item, context, resolveAi)
      next[key] = resolved.value
      errors.push(...resolved.errors)
      usedAi = usedAi || resolved.usedAi
    }
    return { value: next, errors, usedAi }
  }
  return { value, errors: [], usedAi: false }
}
