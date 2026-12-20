import { assignStableIds } from '../fieldId'
import { extractSection } from '../labels'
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

function ashbyRoots(documentRef: Document): HTMLElement[] {
  const roots = queryAll<HTMLElement>(
    documentRef,
    '.ashby-application-form-container, .ashby-survey-form-container'
  ).filter(
    (root) =>
      !root.classList.contains('ashby-application-form-autofill-uploader') &&
      !root.closest('.ashby-application-form-autofill-uploader')
  )
  return roots
}

function isOptionOnlyLabel(value: string): boolean {
  return /^(yes|no)$/i.test(normalizeLabel(value))
}

function ashbyLabel(entry: HTMLElement): string {
  const labelledBy = entry.getAttribute('aria-labelledby')
  const labelledByText = labelledBy
    ? labelledBy
        .split(/\s+/)
        .map((id) => normalizeLabel(document.getElementById(id)?.textContent))
        .filter(Boolean)
        .join(' ')
    : ''
  const candidates = [
    normalizeLabel(
      entry.querySelector(
        '.ashby-application-form-question-title, label.ashby-application-form-question-title'
      )?.textContent
    ),
    labelledByText,
    normalizeLabel(
      entry
        .closest('[data-field-path], .ashby-application-form-field-entry')
        ?.querySelector('.ashby-application-form-question-title')?.textContent
    ),
    normalizeLabel(
      entry.parentElement?.querySelector(
        ':scope > .ashby-application-form-question-title, :scope > label'
      )?.textContent
    ),
  ]
  const question = candidates.find(
    (candidate) => candidate && !isOptionOnlyLabel(candidate)
  )
  if (question) {
    return question
  }
  for (const label of Array.from(entry.querySelectorAll('label'))) {
    const text = normalizeLabel(label.textContent)
    if (
      text &&
      !isOptionOnlyLabel(text) &&
      !label.classList.contains('ashby-application-form-input-radio-group-option-label') &&
      !label.classList.contains('ashby-application-form-input-checkbox-group-option-label')
    ) {
      return text
    }
  }
  return ''
}

function ashbyRequired(entry: HTMLElement, label: string): boolean {
  const title = entry.querySelector('.ashby-application-form-question-title, label')
  if (title?.className.toString().includes('_required_')) {
    return true
  }
  if (entry.querySelector('[required], [aria-required="true"]')) {
    return true
  }
  return /[*✱]/.test(label)
}

function yesNoButtons(entry: HTMLElement): HTMLElement[] {
  const explicit = queryAll<HTMLElement>(
    entry,
    [
      '.ashby-application-form-input-yesno-option',
      '.ashby-application-form-input-yesno button',
      'button[data-option="yes"]',
      'button[data-option="no"]',
    ].join(',')
  )
  if (explicit.length >= 2) {
    return explicit
  }
  const textButtons = queryAll<HTMLElement>(entry, 'button').filter((button) => {
    const text = normalizeLabel(button.textContent).toLowerCase()
    return text === 'yes' || text === 'no'
  })
  return textButtons.length >= 2 ? textButtons : []
}

function yesNoValue(buttons: HTMLElement[]): string | null {
  const pressed = buttons.find((button) => {
    const pressedAttr = button.getAttribute('aria-pressed')
    const checkedAttr = button.getAttribute('aria-checked')
    const className = button.className.toString().toLowerCase()
    return (
      pressedAttr === 'true' ||
      checkedAttr === 'true' ||
      className.includes('selected') ||
      className.includes('active')
    )
  })
  return pressed ? normalizeLabel(pressed.textContent) : null
}

function collectEntries(roots: HTMLElement[]): HTMLElement[] {
  const entries: HTMLElement[] = []
  const seen = new Set<HTMLElement>()
  for (const root of roots) {
    const candidates = queryAll<HTMLElement>(
      root,
      '[data-field-path], .ashby-application-form-field-entry'
    )
    for (const entry of candidates) {
      if (seen.has(entry)) {
        continue
      }
      const ancestorEntry = entry.parentElement?.closest(
        '[data-field-path], .ashby-application-form-field-entry'
      )
      if (ancestorEntry && roots.some((rootEl) => rootEl.contains(ancestorEntry))) {
        continue
      }
      seen.add(entry)
      entries.push(entry)
    }
  }
  return entries
}

function radioOptionLabel(radio: HTMLInputElement): string {
  return optionLabel(radio) || normalizeLabel(radio.value) || radio.id
}

export function scanAshbyFields(documentRef: Document = document): InternalField[] {
  const roots = ashbyRoots(documentRef)
  if (roots.length === 0) {
    return scanGenericFields(documentRef, 'ashby')
  }

  const entries = collectEntries(roots)
  if (entries.length === 0) {
    return scanGenericFields(documentRef, 'ashby')
  }

  const drafts: DraftField[] = []

  for (const entry of entries) {
    const label = ashbyLabel(entry)
    const section = extractSection(entry)
    const required = ashbyRequired(entry, label)
    const fieldPath = entry.getAttribute('data-field-path') || undefined

    const buttons = yesNoButtons(entry)
    if (buttons.length >= 2) {
      drafts.push({
        label,
        section,
        fieldType: 'radio',
        required,
        currentValue: yesNoValue(buttons),
        options: buttons.map((button) => ({
          value: button.getAttribute('data-option') || normalizeLabel(button.textContent),
          label: normalizeLabel(button.textContent),
        })),
        elements: buttons,
        name: fieldPath,
        fill: async (value) => fillYesNoButtons(buttons, valueToString(value)),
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
        currentValue: selected ? radioOptionLabel(selected) : null,
        options: radios.map((radio) => ({
          value: radio.value || radioOptionLabel(radio),
          label: radioOptionLabel(radio),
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
    ).filter((input) => input.tabIndex !== -1 && !isHiddenControl(input))
    if (checkboxes.length > 1) {
      const selected = checkboxes
        .filter((checkbox) => checkbox.checked)
        .map((checkbox) => optionLabel(checkbox) || checkbox.name || checkbox.value)
      drafts.push({
        label,
        section,
        fieldType: 'checkbox',
        required,
        currentValue: selected,
        options: checkboxes.map((checkbox) => ({
          value: checkbox.value || checkbox.name || optionLabel(checkbox),
          label: optionLabel(checkbox) || checkbox.name || checkbox.value,
        })),
        elements: checkboxes,
        name: fieldPath || checkboxes[0].name,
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
      const phoneLike = /phone|tel/i.test(`${label} ${input.name} ${input.id}`)
      drafts.push({
        label,
        section,
        fieldType: isDate
          ? 'date'
          : type === 'email'
            ? 'email'
            : type === 'tel' || phoneLike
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
        '.ashby-application-form-container, .ashby-application-form-field-entry, [data-field-path]'
      )
    ),
}
