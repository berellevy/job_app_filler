import { assignStableIds } from '../fieldId'
import { extractLabel, extractSection, isRequiredControl } from '../labels'
import {
  fillCheckbox,
  fillCheckboxGroup,
  fillCombobox,
  fillNativeSelect,
  fillNativeSelectMultiple,
  fillNativeText,
  fillRadioGroup,
  optionLabel,
} from '../nativeFill'
import { isHiddenControl, isInternalDropdownSearch } from '../safety'
import { normalizeLabel } from '../text'
import {
  InternalField,
  JafFieldOption,
  JafFieldType,
  JafFieldValue,
} from '../types'
import { queryAll, sortByDomOrder } from '../domOrder'
import { SiteAdapter } from './types'
import { coerceBoolean, valueToString, valueToStringArray } from '../text'

const SKIP_INPUT_TYPES = new Set([
  'hidden',
  'submit',
  'button',
  'reset',
  'image',
])

interface DraftField {
  label: string
  section?: string
  fieldType: JafFieldType
  required: boolean
  currentValue: string | string[] | boolean | null
  options?: JafFieldOption[]
  elements: HTMLElement[]
  name?: string
  fill: (value: JafFieldValue) => Promise<void>
}

function inputType(element: HTMLInputElement): JafFieldType {
  const type = (element.getAttribute('type') || 'text').toLowerCase()
  if (type === 'email') return 'email'
  if (type === 'tel' || type === 'phone') return 'tel'
  if (type === 'url') return 'url'
  if (type === 'number') return 'number'
  if (type === 'password') return 'password'
  if (type === 'date' || type === 'datetime-local' || type === 'month') return 'date'
  if (type === 'file') return 'file'
  if (type === 'checkbox') return 'checkbox'
  if (type === 'radio') return 'radio'
  if (element.getAttribute('role') === 'combobox') return 'combobox'
  return 'text'
}

function currentInputValue(
  element: HTMLInputElement | HTMLTextAreaElement
): string | null {
  if (element instanceof HTMLInputElement && element.type === 'file') {
    return element.files?.[0]?.name || element.value || null
  }
  return element.value || null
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

function groupKey(input: HTMLInputElement): string {
  return input.name || input.getAttribute('data-qa') || extractLabel(input)
}

function groupLabel(first: HTMLInputElement, documentRef: Document): string {
  const fieldset = first.closest('fieldset')
  const legend = fieldset?.querySelector('legend')
  const legendText = (legend?.textContent || '').replace(/\s+/g, ' ').trim()
  if (legendText) {
    return legendText.replace(/[*✱]/g, '').trim()
  }
  const labelled = extractLabel(first, documentRef)
  const option = (first.value || '').trim()
  if (labelled && labelled !== option) {
    return labelled
  }
  return first.name || labelled || 'Choice'
}

export function scanGenericFields(
  documentRef: Document = document,
  adapterName: SiteAdapter['name'] = 'generic'
): InternalField[] {
  const drafts: DraftField[] = []
  const claimed = new Set<HTMLElement>()
  const forms = applicationForms(documentRef)
  if (adapterName === 'generic' && forms.length === 0) {
    return []
  }
  const roots: ParentNode[] =
    adapterName === 'generic' ? forms : [documentRef]
  const queryScoped = <T extends Element>(selector: string): T[] =>
    roots.flatMap((root) => queryAll<T>(root, selector))
  const allowed = (element: HTMLElement): boolean =>
    !isHiddenControl(element) &&
    (adapterName !== 'generic' || !isExcludedGenericControl(element))

  const radios = queryScoped<HTMLInputElement>(
    'input[type="radio"]'
  ).filter((input) => allowed(input))
  const radioGroups = new Map<string, HTMLInputElement[]>()
  for (const radio of radios) {
    const key = groupKey(radio)
    const group = radioGroups.get(key) || []
    group.push(radio)
    radioGroups.set(key, group)
  }
  for (const group of radioGroups.values()) {
    group.forEach((radio) => claimed.add(radio))
    const first = group[0]
    const label = groupLabel(first, documentRef)
    const selected = group.find((radio) => radio.checked)
    drafts.push({
      label,
      section: extractSection(first),
      fieldType: 'radio',
      required: group.some((radio) => isRequiredControl(radio, label)),
      currentValue: selected ? optionLabel(selected) || selected.value : null,
      options: group.map((radio) => ({
        value: radio.value,
        label: optionLabel(radio) || radio.value,
      })),
      elements: group,
      name: first.name,
      fill: async (value) => fillRadioGroup(group, valueToString(value)),
    })
  }

  const checkboxes = queryScoped<HTMLInputElement>(
    'input[type="checkbox"]'
  ).filter((input) => allowed(input) && input.tabIndex !== -1)
  const checkboxGroups = new Map<string, HTMLInputElement[]>()
  for (const checkbox of checkboxes) {
    const key = checkbox.name && checkbox.name.length > 0 ? checkbox.name : ''
    if (!key) {
      continue
    }
    const group = checkboxGroups.get(key) || []
    group.push(checkbox)
    checkboxGroups.set(key, group)
  }
  for (const group of checkboxGroups.values()) {
    if (group.length < 2) {
      continue
    }
    group.forEach((checkbox) => claimed.add(checkbox))
    const first = group[0]
    const label = groupLabel(first, documentRef)
    const selected = group
      .filter((checkbox) => checkbox.checked)
      .map((checkbox) => optionLabel(checkbox) || checkbox.value)
    drafts.push({
      label,
      section: extractSection(first),
      fieldType: 'checkbox',
      required: group.some((checkbox) => isRequiredControl(checkbox, label)),
      currentValue: selected,
      options: group.map((checkbox) => ({
        value: checkbox.value,
        label: optionLabel(checkbox) || checkbox.value,
      })),
      elements: group,
      name: first.name,
      fill: async (value) =>
        fillCheckboxGroup(group, valueToStringArray(value)),
    })
  }

  for (const checkbox of checkboxes) {
    if (claimed.has(checkbox)) {
      continue
    }
    claimed.add(checkbox)
    const label = extractLabel(checkbox, documentRef) || checkbox.name || 'Checkbox'
    drafts.push({
      label,
      section: extractSection(checkbox),
      fieldType: 'checkbox',
      required: isRequiredControl(checkbox, label),
      currentValue: checkbox.checked,
      elements: [checkbox],
      name: checkbox.name,
      fill: async (value) => {
        const bool = coerceBoolean(value)
        if (bool === null) {
          throw new Error(`Cannot coerce "${valueToString(value)}" to boolean`)
        }
        await fillCheckbox(checkbox, bool)
      },
    })
  }

  for (const select of queryScoped<HTMLSelectElement>('select')) {
    if (!allowed(select) || claimed.has(select)) {
      continue
    }
    claimed.add(select)
    const label = extractLabel(select, documentRef) || select.name || 'Select'
    const selected = Array.from(select.selectedOptions).map((option) =>
      normalizeLabel(option.label || option.text)
    )
    drafts.push({
      label,
      section: extractSection(select),
      fieldType: select.multiple ? 'multiselect' : 'select',
      required: isRequiredControl(select, label),
      currentValue: select.multiple ? selected : selected[0] || null,
      options: selectOptions(select),
      elements: [select],
      name: select.name,
      fill: async (value) => {
        if (select.multiple) {
          await fillNativeSelectMultiple(select, valueToStringArray(value))
        } else {
          await fillNativeSelect(select, valueToString(value))
        }
      },
    })
  }

  for (const textarea of queryScoped<HTMLTextAreaElement>('textarea')) {
    if (!allowed(textarea) || claimed.has(textarea)) {
      continue
    }
    claimed.add(textarea)
    const label = extractLabel(textarea, documentRef) || textarea.name || 'Textarea'
    drafts.push({
      label,
      section: extractSection(textarea),
      fieldType: 'textarea',
      required: isRequiredControl(textarea, label),
      currentValue: currentInputValue(textarea),
      elements: [textarea],
      name: textarea.name,
      fill: async (value) => fillNativeText(textarea, valueToString(value)),
    })
  }

  for (const input of queryScoped<HTMLInputElement>('input')) {
    const type = (input.getAttribute('type') || 'text').toLowerCase()
    if (
      SKIP_INPUT_TYPES.has(type) ||
      !allowed(input) ||
      isInternalDropdownSearch(input) ||
      claimed.has(input) ||
      type === 'radio' ||
      type === 'checkbox'
    ) {
      continue
    }
    claimed.add(input)
    const fieldType = inputType(input)
    const label = extractLabel(input, documentRef) || input.name || 'Input'
    drafts.push({
      label,
      section: extractSection(input),
      fieldType,
      required: isRequiredControl(input, label),
      currentValue: currentInputValue(input) as string | boolean | null,
      elements: [input],
      name: input.name,
      fill: async (value) => {
        if (fieldType === 'file') {
          throw new Error(
            'File inputs cannot be filled programmatically from a string value'
          )
        }
        if (fieldType === 'combobox') {
          await fillCombobox(input, valueToString(value))
          return
        }
        await fillNativeText(input, valueToString(value))
      },
    })
  }

  for (const combo of roots.flatMap((root) =>
    queryAll<HTMLElement>(root, '[role="combobox"], [aria-haspopup="listbox"]')
  )) {
    if (
      claimed.has(combo) ||
      !allowed(combo) ||
      isInternalDropdownSearch(combo)
    ) {
      continue
    }
    if (combo.closest('select')) {
      continue
    }
    claimed.add(combo)
    const label = extractLabel(combo, documentRef) || 'Combobox'
    const current =
      combo instanceof HTMLInputElement
        ? combo.value || null
        : normalizeLabel(combo.textContent) || null
    drafts.push({
      label,
      section: extractSection(combo),
      fieldType: 'combobox',
      required: isRequiredControl(combo, label),
      currentValue: current,
      elements: [combo],
      name: combo.getAttribute('name') || undefined,
      fill: async (value) => fillCombobox(combo, valueToString(value)),
    })
  }

  const ordered = sortByDomOrder(drafts)
  if (adapterName === 'generic' && ordered.length < 3) {
    return []
  }
  return assignStableIds(adapterName, ordered).map((draft) => ({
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

const APPLICATION_HINT =
  /\b(name|email|phone|resume|cv|cover.?letter|linkedin|portfolio|application|apply)\b/i

function isExcludedGenericControl(element: HTMLElement): boolean {
  if (
    element.closest(
      'nav, header, footer, [role="search"], [role="navigation"], [role="banner"], [role="contentinfo"]'
    )
  ) {
    return true
  }
  const type = (element.getAttribute('type') || '').toLowerCase()
  if (type === 'search') {
    return true
  }
  const haystack = [
    element.getAttribute('name') || '',
    element.id || '',
    element.getAttribute('placeholder') || '',
    element.getAttribute('aria-label') || '',
    element.className.toString(),
  ]
    .join(' ')
    .toLowerCase()
  return /\b(newsletter|subscribe|cookie|consent|login|signin|sign-in|password-reset)\b/.test(
    haystack
  )
}

function isApplicationForm(form: HTMLFormElement): boolean {
  const context = `${form.id} ${form.className} ${form.getAttribute('action') || ''} ${form.getAttribute('aria-label') || ''}`
  if (/\b(apply|application|job)\b/i.test(context)) {
    return true
  }
  if (form.querySelector('input[type="file"]')) {
    return true
  }
  const labels = Array.from(form.querySelectorAll('label, legend, input, textarea, select'))
    .map((node) =>
      [
        node.getAttribute('name') || '',
        node.getAttribute('aria-label') || '',
        node.textContent || '',
      ].join(' ')
    )
    .join(' ')
  return APPLICATION_HINT.test(labels)
}

function applicationForms(documentRef: Document): HTMLFormElement[] {
  return Array.from(documentRef.querySelectorAll('form')).filter(isApplicationForm)
}

export function hasMeaningfulGenericFields(
  documentRef: Document = document
): boolean {
  return scanGenericFields(documentRef).length >= 3
}

export const genericAdapter: SiteAdapter = {
  name: 'generic',
  matches: () => true,
  scan: (documentRef = document) => scanGenericFields(documentRef, 'generic'),
  hasMeaningfulFields: hasMeaningfulGenericFields,
}
