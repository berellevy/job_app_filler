import { JafAdapterName, JafFieldType } from './types'
import { slugify } from './text'

export function buildFieldId(parts: {
  adapter: JafAdapterName
  section?: string
  label: string
  fieldType: JafFieldType
  name?: string
  index: number
}): string {
  const tokens = [
    parts.adapter,
    slugify(parts.section || 'page') || 'page',
    slugify(parts.label) || 'field',
    parts.fieldType,
    slugify(parts.name || '') || 'anon',
    String(parts.index),
  ]
  return tokens.join(':')
}

export function assignStableIds<T extends { label: string; section?: string; fieldType: JafFieldType; name?: string }>(
  adapter: JafAdapterName,
  fields: T[]
): Array<T & { id: string }> {
  const seen = new Map<string, number>()
  return fields.map((field) => {
    const key = [
      field.section || '',
      field.label,
      field.fieldType,
      field.name || '',
    ].join('|')
    const index = seen.get(key) || 0
    seen.set(key, index + 1)
    return {
      ...field,
      id: buildFieldId({
        adapter,
        section: field.section,
        label: field.label,
        fieldType: field.fieldType,
        name: field.name,
        index,
      }),
    }
  })
}
