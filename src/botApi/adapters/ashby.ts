import { assignStableIds } from '../fieldId'
import { extractSection, isRequiredControl } from '../labels'
import {
  fillCheckbox,
  fillCheckboxGroup,
  fillCombobox,
  fillNativeText,
  fillRadioGroup,
  fillYesNoButtons,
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

function ashbyLabel(entry: HTMLElement): string {
  const label = entry.querySelector(
    '.ashby-application-form-question-title, label'
  )
  return normalizeLabel(label?.textContent)
}

function yesNoValue(entry: HTMLElement): string | null {
  const pressed = entry.querySelector<HTMLElement>(
    '.ashby-application-form-input-yesno-option[aria-pressed="true"], button[aria-pressed="true"]'
  )
  return pressed ? normalizeLabel(pressed.textContent) : null
}

export function scanAshbyFields(documentRef: Document = document): InternalField[] {
  const form =
    documentRef.querySelector<HTMLElement>(
      '.ashby-application-form-container, .ashby-survey-form-container, [class*="ashby-application-form"]'
    ) || documentRef.body
  const entries = queryAll<HTMLElement>(
    form,
    '.ashby-application-form-field-entry, [data-field-path]'
  )

  if (entries.length === 0) {
    return scanGenericFields(documentRef, 'ashby')
  }

  const drafts: DraftField[] = []
  const seen = new Set<HTMLElement>()

  for (const entry of entries) {
    if (seen.has(entry)) {
      continue
    }
    seen.add(entry)
    const label = ashbyLabel(entry)
    const section = extractSection(entry)
    const required =
      isRequiredControl(entry, label) ||
      Boolean(entry.querySelector('[required], [class*="_required_"]'))
    const fieldPath = entry.getAttribute('data-field-path') || undefined

    const yesNoButtons = queryAll<HTMLElement>(
      entry,
      '.ashby-application-form-input-yesno-option, .ashby-application-form-input-yesno button'
    )
    if (yesNoButtons.length >= 2) {
      drafts.push({
        label,
        section,
        fieldType: 'radio',
        required,
        currentValue: yesNoValue(entry),
        options: yesNoButtons.map((button) => ({
          value: button.getAttribute('data-option') || normalizeLabel(button.textContent),
          label: normalizeLabel(button.textContent),
        })),
        elements: yesNoButtons,
        name: fieldPath,
        fill: async (value) => fillYesNoButtons(yesNoButtons, valueToString(value)),
      })
      continue
    }

    const file = entry.querySelector<HTMLInputElement>('input[type="file"]')
    if (file) {
      drafts.push({
        label: label || 'File',
        section,
        fieldType: 'file',
        required,
        currentValue: file.files?.[0]?.name || null,
        elements: [file],
        name: file.id || fieldPath,
        fill: async () => {
          throw new Error(
            'File inputs cannot be filled programmatically from a string value'
          )
        },
      })
      continue
    }

    const radios = queryAll<HTMLInputElement>(entry, 'input[type="radio"]').filter(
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
        name: radios[0].name || fieldPath,
        fill: async (value) => fillRadioGroup(radios, valueToString(value)),
      })
      continue
    }

    const checkboxes = queryAll<HTMLInputElement>(
      entry,
      'input[type="checkbox"]'
    ).filter((input) => input.tabIndex !== -1)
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
          value: checkbox.value || optionLabel(checkbox),
          label: optionLabel(checkbox) || checkbox.value,
        })),
        elements: checkboxes,
        name: checkboxes[0].name || fieldPath,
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
        name: checkbox.name || fieldPath,
        fill: async (value) => {
          const bool = coerceBoolean(value)
          if (bool === null && typeof value === 'string') {
            await fillCheckbox(
              checkbox,
              (optionLabel(checkbox) || checkbox.name)
                .toLowerCase()
                .includes(value.toLowerCase())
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

    const combo = entry.querySelector<HTMLElement>(
      '[role="combobox"], .ashby-application-form-input-autocomplete'
    )
    if (combo) {
      drafts.push({
        label,
        section,
        fieldType: 'combobox',
        required,
        currentValue:
          combo instanceof HTMLInputElement ? combo.value || null : null,
        elements: [combo],
        name: fieldPath,
        fill: async (value) => fillCombobox(combo, valueToString(value)),
      })
      continue
    }

    const textarea = entry.querySelector<HTMLTextAreaElement>('textarea')
    if (textarea) {
      drafts.push({
        label,
        section,
        fieldType: 'textarea',
        required: required || textarea.required,
        currentValue: textarea.value || null,
        elements: [textarea],
        name: textarea.name || fieldPath,
        fill: async (value) => fillNativeText(textarea, valueToString(value)),
      })
      continue
    }

    const input = entry.querySelector<HTMLInputElement>(
      'input:not([type="hidden"]):not([type="file"]):not([type="checkbox"]):not([type="radio"])'
    )
    if (input) {
      const type = (input.getAttribute('type') || 'text').toLowerCase()
      const isDate =
        input.classList.contains('ashby-application-form-input-date') ||
        /date/i.test(input.placeholder || '')
      drafts.push({
        label,
        section,
        fieldType: isDate
          ? 'date'
          : type === 'email'
            ? 'email'
            : type === 'tel'
              ? 'tel'
              : type === 'url'
                ? 'url'
                : 'text',
        required: required || input.required,
        currentValue: input.value || null,
        elements: [input],
        name: input.name || input.id || fieldPath,
        fill: async (value) => fillNativeText(input, valueToString(value)),
      })
    }
  }

  const ordered = sortByDomOrder(drafts)
  return assignStableIds('ashby', ordered).map((draft) => ({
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

export const ashbyAdapter: SiteAdapter = {
  name: 'ashby',
  matches: (hostname) =>
    hostname === 'jobs.ashbyhq.com' || hostname.endsWith('.ashbyhq.com'),
  scan: (documentRef = document) => scanAshbyFields(documentRef),
  hasMeaningfulFields: (documentRef = document) =>
    Boolean(
      documentRef.querySelector(
        '.ashby-application-form-container, .ashby-application-form-field-entry'
      )
    ),
}
