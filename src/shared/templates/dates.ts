import { DateParts } from './types'

const DATE_EXPR =
  /^(today|now)(?:\s*([+-])\s*(\d+)\s*([dwmy]))?$/i

export type DateExpression = {
  base: 'today' | 'now'
  offsetAmount: number
  offsetUnit: 'd' | 'w' | 'm' | 'y' | null
}

export const parseDateExpression = (raw: string): DateExpression | null => {
  const match = raw.trim().match(DATE_EXPR)
  if (!match) {
    return null
  }
  const base = match[1].toLowerCase() as 'today' | 'now'
  if (!match[2]) {
    return { base, offsetAmount: 0, offsetUnit: null }
  }
  const sign = match[2] === '-' ? -1 : 1
  return {
    base,
    offsetAmount: sign * Number(match[3]),
    offsetUnit: match[4].toLowerCase() as 'd' | 'w' | 'm' | 'y',
  }
}

export const addDateOffset = (
  date: Date,
  amount: number,
  unit: 'd' | 'w' | 'm' | 'y'
): Date => {
  const next = new Date(date.getTime())
  if (unit === 'd') {
    next.setDate(next.getDate() + amount)
  } else if (unit === 'w') {
    next.setDate(next.getDate() + amount * 7)
  } else if (unit === 'm') {
    next.setMonth(next.getMonth() + amount)
  } else {
    next.setFullYear(next.getFullYear() + amount)
  }
  return next
}

export const resolveDateExpression = (
  expression: DateExpression,
  now: Date = new Date()
): Date => {
  const base =
    expression.base === 'today'
      ? new Date(now.getFullYear(), now.getMonth(), now.getDate())
      : new Date(now.getTime())
  if (!expression.offsetUnit || expression.offsetAmount === 0) {
    return base
  }
  return addDateOffset(base, expression.offsetAmount, expression.offsetUnit)
}

const pad = (value: number, size: number): string =>
  String(value).padStart(size, '0')

export const formatDate = (date: Date, pattern: string): string => {
  const tokens: Record<string, string> = {
    YYYY: String(date.getFullYear()),
    YY: pad(date.getFullYear() % 100, 2),
    MM: pad(date.getMonth() + 1, 2),
    M: String(date.getMonth() + 1),
    DD: pad(date.getDate(), 2),
    D: String(date.getDate()),
    HH: pad(date.getHours(), 2),
    mm: pad(date.getMinutes(), 2),
    ss: pad(date.getSeconds(), 2),
  }
  return pattern.replace(/YYYY|YY|MM|M|DD|D|HH|mm|ss/g, (token) => tokens[token])
}

export const defaultDateFormat = (base: 'today' | 'now'): string =>
  base === 'now' ? 'YYYY-MM-DD HH:mm:ss' : 'YYYY-MM-DD'

export const toDateParts = (date: Date): DateParts => ({
  month: String(date.getMonth() + 1),
  day: String(date.getDate()),
  year: String(date.getFullYear()),
})

export const datePartsArray = (
  date: Date,
  fieldType?: string
): string[] => {
  const parts = toDateParts(date)
  if (fieldType === 'MonthYear') {
    return [parts.month, parts.year]
  }
  if (fieldType === 'Year') {
    return [parts.year]
  }
  return [parts.month, parts.day, parts.year]
}

/** Backward-compatible resolver for stored relative date value `"today"`. */
export const resolveLegacyRelativeDate = (
  relativeDateOption: string,
  now: Date = new Date()
): Date | null => {
  const parsed = parseDateExpression(relativeDateOption)
  if (!parsed) {
    return null
  }
  return resolveDateExpression(parsed, now)
}
