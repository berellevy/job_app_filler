export type TemplateToken = {
  start: number
  end: number
  inner: string
  raw: string
}

export const findTemplateTokens = (input: string): TemplateToken[] => {
  const tokens: TemplateToken[] = []
  let i = 0
  while (i < input.length) {
    const start = input.indexOf('{{', i)
    if (start === -1) break
    let depth = 0
    let j = start
    let found = false
    while (j < input.length - 1) {
      if (input[j] === '{' && input[j + 1] === '{') {
        depth += 1
        j += 2
        continue
      }
      if (input[j] === '}' && input[j + 1] === '}') {
        depth -= 1
        j += 2
        if (depth === 0) {
          const raw = input.slice(start, j)
          tokens.push({
            start,
            end: j,
            inner: input.slice(start + 2, j - 2).trim(),
            raw,
          })
          found = true
          i = j
          break
        }
        continue
      }
      j += 1
    }
    if (!found) {
      break
    }
  }
  return tokens
}

export const isAiToken = (inner: string): boolean =>
  /^ai\s*:/i.test(inner.trim())

export const extractAiPrompt = (inner: string): string =>
  inner.replace(/^ai\s*:/i, '').trim()

export const splitPipes = (inner: string): { expression: string; pipes: string[] } => {
  const parts: string[] = []
  let current = ''
  let depth = 0
  for (let i = 0; i < inner.length; i += 1) {
    const ch = inner[i]
    if (ch === '(') depth += 1
    if (ch === ')') depth = Math.max(0, depth - 1)
    if (ch === '|' && depth === 0) {
      parts.push(current.trim())
      current = ''
      continue
    }
    current += ch
  }
  parts.push(current.trim())
  return { expression: parts[0] ?? '', pipes: parts.slice(1) }
}

export const containsTemplateSyntax = (value: unknown): boolean => {
  if (typeof value === 'string') {
    return value.includes('{{') && value.includes('}}')
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsTemplateSyntax(item))
  }
  if (value && typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).some((item) =>
      containsTemplateSyntax(item)
    )
  }
  return false
}

export const containsAiTemplate = (value: unknown): boolean => {
  if (typeof value === 'string') {
    return /\{\{\s*ai\s*:/i.test(value)
  }
  if (Array.isArray(value)) {
    return value.some((item) => containsAiTemplate(item))
  }
  if (value && typeof value === 'object') {
    return Object.values(value as Record<string, unknown>).some((item) =>
      containsAiTemplate(item)
    )
  }
  return false
}
