export const REDACTED_VALUE = '[redacted]'

const PASSWORD_LABEL_RE = /password|passcode/i
const PASSWORD_FIELD_TYPES = new Set([
  'password',
  'passwordinput',
  'password-input',
])

export function isSensitiveField(input: {
  fieldType?: string | null
  label?: string | null
  element?: Element | null
}): boolean {
  const fieldType = (input.fieldType ?? '').trim().toLowerCase()
  if (PASSWORD_FIELD_TYPES.has(fieldType) || fieldType.includes('password')) {
    return true
  }
  if (PASSWORD_LABEL_RE.test(input.label ?? '')) {
    return true
  }
  const element = input.element
  if (!element) {
    return false
  }
  const control =
    element instanceof HTMLInputElement
      ? element
      : element.querySelector('input, textarea, select')
  if (!(control instanceof HTMLElement)) {
    return false
  }
  if (control instanceof HTMLInputElement && control.type === 'password') {
    return true
  }
  const autocomplete = (control.getAttribute('autocomplete') ?? '').toLowerCase()
  return autocomplete.includes('password')
}

export function redactIfSensitive(
  fieldType: string,
  element: Element | null,
  value: string,
  label = ''
): string {
  if (!value) {
    return value
  }
  return isSensitiveField({ fieldType, element, label }) ? REDACTED_VALUE : value
}
