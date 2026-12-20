import {
  buildDeterministicFieldKey,
  normalizeQuestionLabel,
} from './fieldIdentity'
import { isJafUiElement } from './htmlToMarkdown'
import { redactIfSensitive } from './redact'
import type { AnswerStatus, CapturedFormField } from './types'

const SKIP_INPUT_TYPES = new Set([
  'hidden',
  'submit',
  'button',
  'reset',
  'image',
])

function isInsideJafUi(element: Element): boolean {
  let current: Element | null = element
  while (current) {
    if (isJafUiElement(current)) {
      return true
    }
    current = current.parentElement
  }
  return false
}

function visibleEnough(element: HTMLElement): boolean {
  if (element.hasAttribute('hidden') || element.getAttribute('aria-hidden') === 'true') {
    return false
  }
  const style = element.getAttribute('style') ?? ''
  if (/display\s*:\s*none/i.test(style) || /visibility\s*:\s*hidden/i.test(style)) {
    return false
  }
  return true
}

function visibleLabelText(root: Element): string {
  const clone = root.cloneNode(true)
  if (!(clone instanceof Element)) {
    return root.textContent?.replace(/\s+/g, ' ').trim() ?? ''
  }
  clone
    .querySelectorAll(
      'input, textarea, select, option, .iti__search-input, [class*="helper"], [class*="status"]'
    )
    .forEach((node) => node.remove())
  return clone.textContent?.replace(/\s+/g, ' ').trim() ?? ''
}

function isPhonePickerControl(element: HTMLElement): boolean {
  if (element.classList.contains('iti__search-input')) {
    return true
  }
  if (
    element instanceof HTMLInputElement &&
    element.type === 'search' &&
    element.closest('.iti, .phone-input, fieldset.phone-input, [class*="phone"]')
  ) {
    return true
  }
  return false
}

function isHiddenLegend(legend: Element): boolean {
  const className = legend.getAttribute('class') ?? ''
  return (
    /\b(visually-hidden|sr-only|hidden)\b/i.test(className) ||
    legend.getAttribute('aria-hidden') === 'true'
  )
}

function labelForControl(element: HTMLElement, doc: Document): string {
  const aria = element.getAttribute('aria-label')?.trim()
  if (aria) {
    return aria
  }
  const labelledBy = element.getAttribute('aria-labelledby')
  if (labelledBy) {
    const labelled = labelledBy
      .split(/\s+/)
      .map((id) => {
        const node = doc.getElementById(id)
        return node ? visibleLabelText(node) : ''
      })
      .filter(Boolean)
      .join(' ')
    if (labelled) {
      return labelled
    }
  }
  const id = element.getAttribute('id')
  if (id) {
    const label = doc.querySelector(`label[for="${cssEscape(id)}"]`)
    const text = label ? visibleLabelText(label) : ''
    if (text) {
      return text
    }
  }
  const wrappingLabel = element.closest('label')
  const wrappingText = wrappingLabel ? visibleLabelText(wrappingLabel) : ''
  if (wrappingText) {
    return normalizeQuestionLabel(wrappingText)
  }
  const leverLabel = element
    .closest('.application-question, .application-field, li, .posting-field')
    ?.querySelector('.application-label')
  const leverText = leverLabel ? visibleLabelText(leverLabel) : ''
  if (leverText) {
    return leverText
  }
  const placeholder = element.getAttribute('placeholder')?.trim()
  if (placeholder) {
    return placeholder
  }
  const name = element.getAttribute('name')?.trim()
  if (name) {
    return name
  }
  return element.tagName.toLowerCase()
}

function cssEscape(value: string): string {
  if (typeof CSS !== 'undefined' && typeof CSS.escape === 'function') {
    return CSS.escape(value)
  }
  return value.replace(/"/g, '\\"')
}

function sectionForControl(element: HTMLElement): string {
  const sectionHost = element.closest('[jaf-section]')
  const marked = sectionHost?.getAttribute('jaf-section')?.trim()
  if (marked) {
    return marked
  }
  const fieldset = element.closest('fieldset')
  if (fieldset && !fieldset.classList.contains('phone-input')) {
    const legend = Array.from(fieldset.querySelectorAll('legend')).find(
      (node) => !isHiddenLegend(node)
    )
    const legendText = legend ? visibleLabelText(legend) : ''
    if (legendText) {
      return legendText
    }
  }
  const group = element.closest('[role="group"]')
  const groupLabel = group?.getAttribute('aria-label')?.trim()
  return groupLabel ?? ''
}

function fieldKeyFor(element: HTMLElement, label: string, section: string): string {
  return buildDeterministicFieldKey({
    id: element.getAttribute('id'),
    name:
      element.getAttribute('name') ||
      element.getAttribute('data-qa') ||
      element.getAttribute('data-automation-id'),
    section,
    label,
  })
}

function valueForControl(element: HTMLElement): string {
  if (element instanceof HTMLInputElement) {
    if (element.type === 'checkbox') {
      return element.checked ? element.value || 'checked' : ''
    }
    if (element.type === 'radio') {
      return element.checked ? element.value : ''
    }
    if (element.type === 'file') {
      return Array.from(element.files ?? [])
        .map((file) => file.name)
        .join(', ')
    }
    return element.value
  }
  if (element instanceof HTMLTextAreaElement) {
    return element.value
  }
  if (element instanceof HTMLSelectElement) {
    return Array.from(element.selectedOptions)
      .map((option) => option.text || option.value)
      .join(', ')
  }
  return element.textContent?.trim() ?? ''
}

function fieldTypeFor(element: HTMLElement): string {
  if (element instanceof HTMLInputElement) {
    return element.type || 'text'
  }
  if (element instanceof HTMLTextAreaElement) {
    return 'textarea'
  }
  if (element instanceof HTMLSelectElement) {
    return element.multiple ? 'select-multiple' : 'select'
  }
  return element.getAttribute('role') || element.tagName.toLowerCase()
}

function statusFor(element: HTMLElement, value: string): AnswerStatus {
  if (
    (element instanceof HTMLInputElement ||
      element instanceof HTMLTextAreaElement ||
      element instanceof HTMLSelectElement) &&
    element.disabled
  ) {
    return 'skipped'
  }
  return value.trim() ? 'filled' : 'unmatched'
}

function collectRadioGroups(doc: Document, seen: Set<string>): CapturedFormField[] {
  const fields: CapturedFormField[] = []
  const radios = Array.from(doc.querySelectorAll('input[type="radio"]'))
  const groups = new Map<string, HTMLInputElement[]>()
  radios.forEach((node) => {
    if (!(node instanceof HTMLInputElement) || isInsideJafUi(node) || !visibleEnough(node)) {
      return
    }
    const key = node.name || node.id || labelForControl(node, doc)
    const list = groups.get(key) ?? []
    list.push(node)
    groups.set(key, list)
  })
  groups.forEach((group, key) => {
    if (seen.has(`radio:${key}`)) {
      return
    }
    seen.add(`radio:${key}`)
    const selected = group.find((input) => input.checked)
    const label = normalizeQuestionLabel(labelForControl(group[0], doc))
    const section = sectionForControl(group[0])
    const value = selected ? selected.value : ''
    fields.push({
      fieldKey: buildDeterministicFieldKey({
        id: group[0].id,
        name: key,
        section,
        label,
      }),
      questionLabel: label,
      section,
      fieldType: 'radio',
      filledValue: value,
      status: statusFor(group[0], value),
    })
  })
  return fields
}

export function captureFormFields(doc: Document): CapturedFormField[] {
  const fields: CapturedFormField[] = []
  const seen = new Set<string>()
  fields.push(...collectRadioGroups(doc, seen))

  const controls = Array.from(
    doc.querySelectorAll('input, textarea, select')
  )
  controls.forEach((node) => {
    if (!(node instanceof HTMLElement) || isInsideJafUi(node) || !visibleEnough(node)) {
      return
    }
    if (isPhonePickerControl(node)) {
      return
    }
    if (node instanceof HTMLInputElement) {
      if (SKIP_INPUT_TYPES.has(node.type) || node.type === 'radio') {
        return
      }
    }
    const label = normalizeQuestionLabel(labelForControl(node, doc))
    const section = sectionForControl(node)
    const key = fieldKeyFor(node, label, section)
    if (seen.has(key)) {
      return
    }
    seen.add(key)
    const fieldType = fieldTypeFor(node)
    const value = redactIfSensitive(fieldType, node, valueForControl(node), label)
    fields.push({
      fieldKey: key,
      questionLabel: label,
      section,
      fieldType,
      filledValue: value,
      status: statusFor(node, value === '[redacted]' ? 'filled' : value),
    })
  })
  return fields
}
