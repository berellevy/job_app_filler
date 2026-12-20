const REQUIRED_MARKERS = /[*✱]|required/gi

export function normalizeText(value: string | null | undefined): string {
  return (value || '').replace(/\s+/g, ' ').trim()
}

export function normalizeLabel(value: string | null | undefined): string {
  return normalizeText(value)
    .replace(REQUIRED_MARKERS, '')
    .replace(/[:：]\s*$/, '')
    .trim()
}

export function slugify(value: string): string {
  return normalizeLabel(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 72)
}

export function textsEqual(a: string, b: string): boolean {
  return normalizeLabel(a).toLowerCase() === normalizeLabel(b).toLowerCase()
}

export function textContains(haystack: string, needle: string): boolean {
  const h = normalizeLabel(haystack).toLowerCase()
  const n = normalizeLabel(needle).toLowerCase()
  return Boolean(n) && h.includes(n)
}

export function tokenize(value: string): string[] {
  return normalizeLabel(value)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length > 1)
}

export function isEmptyValue(
  value: string | string[] | boolean | null | undefined
): boolean {
  if (value === null || value === undefined) {
    return true
  }
  if (typeof value === 'boolean') {
    return value === false
  }
  if (Array.isArray(value)) {
    return value.length === 0 || value.every((item) => !normalizeText(item))
  }
  const text = normalizeText(String(value))
  if (!text) {
    return true
  }
  const lowered = text.toLowerCase()
  return (
    lowered === 'select...' ||
    lowered === 'select ...' ||
    lowered === 'select' ||
    lowered === '-'
  )
}

export function valueToString(
  value: string | string[] | boolean | number | null | undefined
): string {
  if (value === null || value === undefined) {
    return ''
  }
  if (Array.isArray(value)) {
    return value.map((item) => String(item)).join(', ')
  }
  return String(value)
}

export function valueToStringArray(
  value: string | string[] | boolean | number | null | undefined
): string[] {
  if (value === null || value === undefined) {
    return []
  }
  if (Array.isArray(value)) {
    return value.map((item) => String(item))
  }
  if (typeof value === 'boolean') {
    return [value ? 'Yes' : 'No']
  }
  return [String(value)]
}

export function coerceBoolean(value: unknown): boolean | null {
  if (typeof value === 'boolean') {
    return value
  }
  if (typeof value === 'number') {
    return value !== 0
  }
  if (typeof value !== 'string') {
    return null
  }
  const lowered = value.trim().toLowerCase()
  if (['true', 'yes', 'y', '1', 'checked', 'on'].includes(lowered)) {
    return true
  }
  if (['false', 'no', 'n', '0', 'unchecked', 'off'].includes(lowered)) {
    return false
  }
  return null
}
