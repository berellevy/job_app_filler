import { FillableField } from './types'

export type RegistrableFormField = {
  uuid: string
  element: HTMLElement
  fieldName?: string
  fieldType: string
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

function isVisible(element: HTMLElement): boolean {
  return element.getBoundingClientRect().height > 0
}

export function getRegisteredFormFields(): RegistrableFormField[] {
  const live: RegistrableFormField[] = []
  for (const [uuid, field] of registeredFields) {
    if (!field.element || !document.contains(field.element)) {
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
  return {
    id: field.uuid,
    element: field.element,
    label: (field.fieldName || field.fieldType || 'Field').trim(),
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

export function collectRegisteredFillableFields(): FillableField[] {
  return getRegisteredFormFields()
    .filter((field) => isVisible(field.element) && !isDisabledField(field.element))
    .map(toFillableField)
}
