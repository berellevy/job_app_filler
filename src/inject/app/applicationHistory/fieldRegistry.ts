import { redactIfSensitive } from '@src/shared/applicationHistory/redact'

export interface RegisteredFillField {
  uuid: string
  element: HTMLElement
  fieldType: string
  fieldName: string
  section: string
  error: string | null
  currentValue: () => unknown
  fill: () => Promise<void>
}

const fields = new Map<string, RegisteredFillField>()

export function registerFillField(field: RegisteredFillField): void {
  fields.set(field.uuid, field)
}

export function unregisterFillField(uuid: string): void {
  fields.delete(uuid)
}

export function getRegisteredFillFields(): RegisteredFillField[] {
  return Array.from(fields.values())
}

export function stringifyFieldValue(value: unknown): string {
  if (value === null || value === undefined) {
    return ''
  }
  if (typeof value === 'string') {
    return value
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  if (Array.isArray(value)) {
    return value.map((item) => stringifyFieldValue(item)).filter(Boolean).join(', ')
  }
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value)
    } catch {
      return ''
    }
  }
  return ''
}

export function stringifyAndRedactFieldValue(
  field: Pick<RegisteredFillField, 'fieldType' | 'fieldName' | 'element'>,
  value: unknown
): string {
  return redactIfSensitive(
    field.fieldType,
    field.element,
    stringifyFieldValue(value),
    field.fieldName
  )
}
