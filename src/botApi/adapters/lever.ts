import { assignStableIds } from '../fieldId'
import { extractSection, isRequiredControl } from '../labels'
import {
  fillCheckbox,
  fillCheckboxGroup,
  fillNativeSelect,
  fillNativeSelectMultiple,
  fillNativeText,
  fillRadioGroup,
  optionLabel,
} from '../nativeFill'
import { isHiddenControl } from '../safety'
import {
  coerceBoolean,
  normalizeLabel,
  valueToString,
  valueToStringArray,
} from '../text'
import { InternalField, JafFieldOption, JafFieldValue } from '../types'
import { queryAll, sortByDomOrder } from '../domOrder'
import { SiteAdapter } from './types'
import { scanGenericFields } from './generic'

interface DraftField {
  label: string
  section?: string
  fieldType: InternalField['fieldType']
  required: boolean
  currentValue: InternalField['currentValue']
  options?: JafFieldOption[]
  elements: HTMLElement[]
  name?: string
  fill: (value: JafFieldValue) => Promise<void>
}

function leverLabel(question: HTMLElement): string {
  const label = question.querySelector(
    '.application-label .text, .application-label, .resume-upload-label'
  )
  return normalizeLabel(label?.textContent)
}

function selectOptions(select: HTMLSelectElement): JafFieldOption[] {
  return Array.from(select.options)
    .filter((option) => {
      const label = normalizeLabel(option.label || option.text)
      return Boolean(option.value) && !/^select(\s*\.{0,3})?$/i.test(label)
    })
    .map((option) => ({
      value: option.value,
      label: normalizeLabel(option.label || option.text),
    }))
}

export function scanLeverFields(documentRef: Document = document): InternalField[] {
  const form =
    documentRef.querySelector<HTMLElement>('#application-form, form.application-form, .application-page form') ||
    documentRef.body
  if (!form) {
    return []
  }

  const drafts: DraftField[] = []
  const questions = queryAll<HTMLElement>(form, '.application-question')

  for (const question of questions) {
    const label = leverLabel(question)
    const section = extractSection(question)
    const required = isRequiredControl(question, label) || Boolean(question.querySelector('.required'))

    const file = question.querySelector<HTMLInputElement>('input[type="file"]')
    if (file) {
      drafts.push({
        label: label || 'Resume/CV',
        section,
        fieldType: 'file',
        required,
        currentValue: file.files?.[0]?.name || file.value || null,
        elements: [file],
        name: file.name || file.getAttribute('data-qa') || 'resume',
        fill: async () => {
          throw new Error(
            'File inputs cannot be filled programmatically from a string value'
          )
        },
      })
      continue
    }

    const radios = queryAll<HTMLInputElement>(question, 'input[type="radio"]').filter(
      (input) => !isHiddenControl(input)
    )
    if (radios.length > 0) {
      const selected = radios.find((radio) => radio.checked)
      drafts.push({
        label,
        section,
        fieldType: 'radio',
        required,
        currentValue: selected ? optionLabel(selected) || selected.value : null,
        options: radios.map((radio) => ({
          value: radio.value,
          label: optionLabel(radio) || radio.value,
        })),
        elements: radios,
        name: radios[0].name || radios[0].getAttribute('data-qa') || undefined,
        fill: async (value) => fillRadioGroup(radios, valueToString(value)),
      })
      continue
    }

    const checkboxes = queryAll<HTMLInputElement>(
      question,
      'input[type="checkbox"]'
    ).filter((input) => !isHiddenControl(input))
    if (checkboxes.length > 1) {
      const selected = checkboxes
        .filter((checkbox) => checkbox.checked)
        .map((checkbox) => optionLabel(checkbox) || checkbox.value)
      drafts.push({
        label,
        section,
        fieldType: 'checkbox',
        required,
        currentValue: selected,
        options: checkboxes.map((checkbox) => ({
          value: checkbox.value,
          label: optionLabel(checkbox) || checkbox.value,
        })),
        elements: checkboxes,
        name: checkboxes[0].name || checkboxes[0].getAttribute('data-qa') || undefined,
        fill: async (value) =>
          fillCheckboxGroup(checkboxes, valueToStringArray(value)),
      })
      continue
    }
    if (checkboxes.length === 1) {
      const checkbox = checkboxes[0]
      drafts.push({
        label: label || optionLabel(checkbox),
        section,
        fieldType: 'checkbox',
        required,
        currentValue: checkbox.checked,
        elements: [checkbox],
        name: checkbox.name || checkbox.getAttribute('data-qa') || undefined,
        fill: async (value) => {
          const bool = coerceBoolean(value)
          if (bool === null && typeof value === 'string') {
            await fillCheckbox(
              checkbox,
              optionLabel(checkbox).toLowerCase() === value.toLowerCase() ||
                checkbox.value.toLowerCase() === value.toLowerCase()
            )
            return
          }
          if (bool === null) {
            throw new Error(`Cannot coerce "${valueToString(value)}" to boolean`)
          }
          await fillCheckbox(checkbox, bool)
        },
      })
      continue
    }

    const select = question.querySelector<HTMLSelectElement>('select')
    if (select && !isHiddenControl(select)) {
      const selected = normalizeLabel(
        select.selectedOptions[0]?.label || select.selectedOptions[0]?.text
      )
      drafts.push({
        label,
        section,
        fieldType: select.multiple ? 'multiselect' : 'select',
        required: required || select.required,
        currentValue: select.multiple
          ? Array.from(select.selectedOptions).map((option) =>
              normalizeLabel(option.label || option.text)
            )
          : selected || null,
        options: selectOptions(select),
        elements: [select],
        name: select.name || select.getAttribute('data-qa') || select.id,
        fill: async (value) => {
          if (select.multiple) {
            await fillNativeSelectMultiple(select, valueToStringArray(value))
            return
          }
          await fillNativeSelect(select, valueToString(value))
        },
      })
      continue
    }

    const textarea = question.querySelector<HTMLTextAreaElement>('textarea')
    if (textarea && !isHiddenControl(textarea)) {
      drafts.push({
        label,
        section,
        fieldType: 'textarea',
        required: required || textarea.required,
        currentValue: textarea.value || null,
        elements: [textarea],
        name: textarea.name || textarea.getAttribute('data-qa') || textarea.id,
        fill: async (value) => fillNativeText(textarea, valueToString(value)),
      })
      continue
    }

    const input = question.querySelector<HTMLInputElement>(
      'input:not([type="hidden"]):not([type="file"]):not([type="radio"]):not([type="checkbox"])'
    )
    if (input && !isHiddenControl(input)) {
      const type = (input.getAttribute('type') || 'text').toLowerCase()
      drafts.push({
        label,
        section,
        fieldType:
          type === 'email' ? 'email' : type === 'tel' ? 'tel' : type === 'url' ? 'url' : 'text',
        required: required || input.required,
        currentValue: input.value || null,
        elements: [input],
        name: input.name || input.getAttribute('data-qa') || input.id,
        fill: async (value) => fillNativeText(input, valueToString(value)),
      })
    }
  }

  if (drafts.length === 0) {
    return scanGenericFields(documentRef, 'lever')
  }

  const ordered = sortByDomOrder(drafts)
  return assignStableIds('lever', ordered).map((draft) => ({
    id: draft.id,
    label: draft.label,
    section: draft.section,
    fieldType: draft.fieldType,
    required: draft.required,
    currentValue: draft.currentValue,
    options: draft.options,
    elements: draft.elements,
    fill: draft.fill,
  }))
}

export const leverAdapter: SiteAdapter = {
  name: 'lever',
  matches: (hostname) => hostname === 'jobs.lever.co' || hostname.endsWith('.lever.co'),
  scan: (documentRef = document) => scanLeverFields(documentRef),
  hasMeaningfulFields: (documentRef = document) =>
    Boolean(
      documentRef.querySelector('#application-form, .application-question, .application-page')
    ),
}
