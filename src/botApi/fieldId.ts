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
  const stable =
    slugify(parts.name || '') ||
    slugify(parts.label) ||
    'field'
  return [parts.adapter, stable, parts.fieldType, String(parts.index)].join(':')
}

export function assignStableIds<T extends { label: string; section?: string; fieldType: JafFieldType; name?: string }>(
  adapter: JafAdapterName,
  fields: T[]
): Array<T & { id: string }> {
  const seen = new Map<string, number>()
  return fields.map((field) => {
    const key = [
      slugify(field.name || ''),
      slugify(field.label),
      field.fieldType,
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

export function fieldIdStableKey(id: string): string {
  const parts = id.split(':')
  if (parts.length < 3) {
    return id
  }
  // New format: adapter:stable:type:index
  // Legacy format: adapter:section:label:type:name:index
  if (parts.length === 4) {
    return `${parts[1]}:${parts[2]}:${parts[3]}`
  }
  const type = parts[parts.length - 3]
  const name = parts[parts.length - 2]
  const index = parts[parts.length - 1]
  return `${name || parts[2]}:${type}:${index}`
}
