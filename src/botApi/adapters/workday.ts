import { assignStableIds } from '../fieldId'
import { extractLabel, extractSection, isRequiredControl } from '../labels'
import {
  fillCheckbox,
  fillCheckboxGroup,
  fillCombobox,
  fillNativeText,
  fillRadioGroup,
  fillWorkdayDropdown,
  optionLabel,
} from '../nativeFill'
import { isHiddenControl } from '../safety'
import { coerceBoolean, normalizeLabel, valueToString, valueToStringArray } from '../text'
import { InternalField, JafFieldValue } from '../types'
import { queryAll, sortByDomOrder } from '../domOrder'
import { SiteAdapter } from './types'
import { scanGenericFields } from './generic'

interface DraftField {
  label: string
  section?: string
  fieldType: InternalField['fieldType']
  required: boolean
  currentValue: InternalField['currentValue']
  options?: InternalField['options']
  elements: HTMLElement[]
  name?: string
  fill: (value: JafFieldValue) => Promise<void>
}

export function scanWorkdayFields(
  documentRef: Document = document
): InternalField[] {
  if (documentRef.querySelector('[data-automation-id="jobSearch"]')) {
    return []
  }
  const containers = queryAll<HTMLElement>(
    documentRef,
    '[data-automation-id^="formField-"]'
  )
  if (containers.length === 0) {
    return scanGenericFields(documentRef, 'workday')
  }

  const drafts: DraftField[] = []
  for (const container of containers) {
    const label =
      normalizeLabel(
        container.querySelector('label, legend, [data-automation-id="formLabel"]')
          ?.textContent
      ) || extractLabel(container, documentRef)
    const section = extractSection(container)
    const required = isRequiredControl(container, label)

    const dropdown = container.querySelector<HTMLElement>(
      'button[aria-haspopup="listbox"]'
    )
    if (dropdown) {
      drafts.push({
        label,
        section,
        fieldType: 'combobox',
        required,
        currentValue: normalizeLabel(dropdown.textContent) || null,
        elements: [container],
        name: container.getAttribute('data-automation-id') || undefined,
        fill: async (value) => fillWorkdayDropdown(container, valueToString(value)),
      })
      continue
    }

    const searchable = container.querySelector<HTMLElement>(
      '[data-automation-id="multiSelectContainer"], input[aria-autocomplete="list"], [role="combobox"]'
    )
    if (searchable && !container.querySelector('button[aria-haspopup="listbox"]')) {
      const selectedItem = container.querySelector(
        '[data-automation-id="selectedItemList"] li, [data-automation-id="promptOption"]'
      )
      drafts.push({
        label,
        section,
        fieldType: 'combobox',
        required,
        currentValue:
          normalizeLabel(selectedItem?.textContent) ||
          (searchable instanceof HTMLInputElement ? searchable.value || null : null),
        elements: [container],
        name: container.getAttribute('data-automation-id') || undefined,
        fill: async (value) => fillCombobox(searchable, valueToString(value)),
      })
      continue
    }

    const radios = queryAll<HTMLInputElement>(
      container,
      'input[type="radio"]'
    ).filter((input) => !isHiddenControl(input))
    if (radios.length > 0) {
      const selected = radios.find(
        (radio) => radio.checked || radio.getAttribute('aria-checked') === 'true'
      )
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
        name: radios[0].name,
        fill: async (value) => fillRadioGroup(radios, valueToString(value)),
      })
      continue
    }

    const checkboxes = queryAll<HTMLInputElement>(
      container,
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
        name: checkboxes[0].name,
        fill: async (value) =>
          fillCheckboxGroup(checkboxes, valueToStringArray(value)),
      })
      continue
    }
    if (checkboxes.length === 1) {
      const checkbox = checkboxes[0]
      drafts.push({
        label,
        section,
        fieldType: 'checkbox',
        required,
        currentValue: checkbox.checked,
        elements: [checkbox],
        name: checkbox.name,
        fill: async (value) => {
          const bool = coerceBoolean(value)
          await fillCheckbox(checkbox, bool === null ? Boolean(value) : bool)
        },
      })
      continue
    }

    const textarea = container.querySelector<HTMLTextAreaElement>('textarea')
    if (textarea) {
      drafts.push({
        label,
        section,
        fieldType: 'textarea',
        required,
        currentValue: textarea.value || null,
        elements: [textarea],
        name: textarea.name,
        fill: async (value) => fillNativeText(textarea, valueToString(value)),
      })
      continue
    }

    const file = container.querySelector<HTMLInputElement>('input[type="file"]')
    if (file) {
      drafts.push({
        label,
        section,
        fieldType: 'file',
        required,
        currentValue: file.files?.[0]?.name || null,
        elements: [file],
        name: file.name,
        fill: async () => {
          throw new Error(
            'File inputs cannot be filled programmatically from a string value'
          )
        },
      })
      continue
    }

    const input = container.querySelector<HTMLInputElement>(
      'input:not([type="hidden"]):not([type="radio"]):not([type="checkbox"]):not([type="file"])'
    )
    if (input) {
      const type = (input.getAttribute('type') || 'text').toLowerCase()
      drafts.push({
        label,
        section,
        fieldType: type === 'password' ? 'password' : type === 'email' ? 'email' : 'text',
        required,
        currentValue: input.value || null,
        elements: [input],
        name: input.name || input.id,
        fill: async (value) => fillNativeText(input, valueToString(value)),
      })
    }
  }

  const ordered = sortByDomOrder(drafts)
  return assignStableIds('workday', ordered).map((draft) => ({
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

export const workdayAdapter: SiteAdapter = {
  name: 'workday',
  matches: (hostname) =>
    hostname.endsWith('.myworkdayjobs.com') ||
    hostname.endsWith('.myworkdaysite.com') ||
    hostname === 'myworkdayjobs.com' ||
    hostname === 'myworkdaysite.com',
  scan: (documentRef = document) => scanWorkdayFields(documentRef),
}
