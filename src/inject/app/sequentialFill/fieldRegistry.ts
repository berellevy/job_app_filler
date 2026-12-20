import { FillableField } from './types'

export type RegistrableFormField = {
  uuid: string
  element: HTMLElement
  fieldName?: string
  fieldType: string
  section?: string
  labelElement?: HTMLElement | null
  error: string | null
  fill: () => Promise<void>
  answer: () => Promise<Array<{ answer: unknown }>>
  currentValue: () => unknown
  isFilled: (current: unknown, stored: unknown[]) => boolean
}

const registeredFields = new Map<string, RegistrableFormField>()

export function registerFormField(field: RegistrableFormField): void {
  registeredFields.set(field.uuid, field)
}

export function unregisterFormField(uuid: string): void {
  registeredFields.delete(uuid)
}

export function clearFormFieldRegistry(): void {
  registeredFields.clear()
}

function normalizeKeyPart(value: string | null | undefined): string {
  return (value || '').replace(/\s+/g, ' ').trim().toLowerCase()
}

export function buildStableFieldKey(field: {
  element: HTMLElement
  fieldName?: string
  label?: string
  section?: string
}): string {
  const input = field.element.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    'input, textarea, select'
  )
  const inputId = input?.id || field.element.id || ''
  const inputName = input?.getAttribute('name') || field.element.getAttribute('name') || ''
  const label = normalizeKeyPart(field.fieldName || field.label)
  const section = normalizeKeyPart(field.section)
  return [inputId, inputName, label, section].join('|')
}

function isStyleHidden(element: HTMLElement): boolean {
  let current: HTMLElement | null = element
  while (current) {
    const style = window.getComputedStyle(current)
    if (style.display === 'none' || style.visibility === 'hidden') {
      return true
    }
    if (style.opacity === '0' && style.pointerEvents === 'none') {
      return true
    }
    current = current.parentElement
  }
  return false
}

export function isFieldVisible(element: HTMLElement): boolean {
  if (!element.isConnected) {
    return false
  }
  const rect = element.getBoundingClientRect()
  if (rect.height <= 0 || rect.width <= 0) {
    return false
  }
  return !isStyleHidden(element)
}

export function getRegisteredFormFields(): RegistrableFormField[] {
  const live: RegistrableFormField[] = []
  for (const [uuid, field] of registeredFields) {
    if (!field.element || !field.element.isConnected) {
      registeredFields.delete(uuid)
      continue
    }
    live.push(field)
  }
  return live
}

function isDisabledField(element: HTMLElement): boolean {
  if (element.hasAttribute('disabled') || element.getAttribute('aria-disabled') === 'true') {
    return true
  }
  const nested = element.querySelector<
    HTMLInputElement | HTMLButtonElement | HTMLSelectElement | HTMLTextAreaElement
  >('input, button, select, textarea')
  return Boolean(nested?.disabled)
}

export function toFillableField(field: RegistrableFormField): FillableField {
  const label = (field.fieldName || field.fieldType || 'Field').trim()
  return {
    id: field.uuid,
    element: field.element,
    label,
    section: field.section || '',
    labelElement: field.labelElement ?? null,
    stableKey: buildStableFieldKey({
      element: field.element,
      fieldName: field.fieldName,
      label,
      section: field.section,
    }),
    fill: () => field.fill(),
    getAnswerCount: async () => {
      const answers = await field.answer()
      return answers.length
    },
    isCurrentlyFilled: async () => {
      const answers = await field.answer()
      if (answers.length === 0) {
        return false
      }
      try {
        return field.isFilled(
          field.currentValue(),
          answers.map((answer) => answer.answer)
        )
      } catch {
        return false
      }
    },
    getError: () => field.error,
    getCurrentValue: () => {
      try {
        return field.currentValue()
      } catch {
        return null
      }
    },
  }
}

function fieldHasIdentity(element: HTMLElement): boolean {
  if (element.id || element.getAttribute('name')) {
    return true
  }
  const input = element.querySelector<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>(
    'input, textarea, select'
  )
  return Boolean(input?.id || input?.getAttribute('name'))
}

export function collectRegisteredFillableFields(): FillableField[] {
  const visibleFields = getRegisteredFormFields().filter(
    (field) => isFieldVisible(field.element) && !isDisabledField(field.element)
  )
  const occurrenceByKey = new Map<string, number>()

  return visibleFields.map((field) => {
    const fillable = toFillableField(field)
    const baseKey = fillable.stableKey || ''
    if (!fieldHasIdentity(field.element) && baseKey.replace(/\|/g, '').length > 0) {
      const occurrence = occurrenceByKey.get(baseKey) ?? 0
      occurrenceByKey.set(baseKey, occurrence + 1)
      fillable.stableKey = `${baseKey}|${occurrence}`
    }
    return fillable
  })
}
