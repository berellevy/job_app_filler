export * from './types'
export * from './dates'
export * from './math'
export * from './tokens'
export * from './context'
export * from './resolve'

export const TEMPLATE_CHIPS: { label: string; insert: string }[] = [
  { label: 'today', insert: '{{today}}' },
  { label: 'today + 14d', insert: '{{today + 14d}}' },
  { label: 'today - 7d', insert: '{{today - 7d}}' },
  { label: 'today + 2w', insert: '{{today + 2w}}' },
  { label: 'today + 1m', insert: '{{today + 1m}}' },
  { label: 'today + 1y', insert: '{{today + 1y}}' },
  { label: 'now', insert: '{{now}}' },
  { label: 'YYYY-MM-DD', insert: '{{today | YYYY-MM-DD}}' },
  { label: 'MM/DD/YYYY', insert: '{{today | MM/DD/YYYY}}' },
  { label: 'company', insert: '{{company}}' },
  { label: 'role', insert: '{{role}}' },
  { label: 'url', insert: '{{url}}' },
  { label: 'domain', insert: '{{domain}}' },
  { label: 'pageTitle', insert: '{{pageTitle}}' },
  { label: 'fieldLabel', insert: '{{fieldLabel}}' },
  { label: 'math', insert: '{{150000 * 1.1}}' },
  { label: 'round', insert: '{{round(145000 * 1.15)}}' },
  { label: 'ai', insert: '{{ai: Write a concise answer for {{fieldLabel}} at {{company}}.}}' },
]
