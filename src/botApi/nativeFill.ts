import { sleep } from '@src/shared/utils/async'
import { safeClick } from './safety'
import { normalizeLabel, textsEqual, textContains } from './text'

type NativeValueElement = HTMLInputElement | HTMLTextAreaElement

interface ReactLikeProps {
  onChange?: (event: {
    target: EventTarget | null
    currentTarget: EventTarget | null
  }) => void
  onBlur?: (event: {
    target: EventTarget | null
    currentTarget: EventTarget | null
  }) => void
}

function getReactProps(element: HTMLElement): ReactLikeProps | undefined {
  const record = element as unknown as Record<string, unknown>
  for (const key of Object.keys(record)) {
    if (key.startsWith('__reactProps')) {
      return record[key] as ReactLikeProps
    }
  }
  return undefined
}

function setNativeValue(element: NativeValueElement, value: string): void {
  const prototype =
    element instanceof HTMLTextAreaElement
      ? HTMLTextAreaElement.prototype
      : HTMLInputElement.prototype
  const descriptor = Object.getOwnPropertyDescriptor(prototype, 'value')
  if (descriptor?.set) {
    descriptor.set.call(element, value)
  } else {
    element.value = value
  }
}

function dispatchInputEvents(element: HTMLElement): void {
  element.dispatchEvent(new Event('input', { bubbles: true }))
  element.dispatchEvent(new Event('change', { bubbles: true }))
  element.dispatchEvent(new Event('blur', { bubbles: true }))
  const reactProps = getReactProps(element)
  const eventData = { target: element, currentTarget: element }
  reactProps?.onChange?.(eventData)
  reactProps?.onBlur?.(eventData)
}

export async function fillNativeText(
  element: NativeValueElement,
  value: string
): Promise<void> {
  element.focus()
  setNativeValue(element, value)
  dispatchInputEvents(element)
}

export async function fillNativeSelect(
  element: HTMLSelectElement,
  value: string
): Promise<void> {
  const options = Array.from(element.options)
  const match =
    options.find((option) => textsEqual(option.value, value)) ||
    options.find((option) => textsEqual(option.label || option.text, value)) ||
    options.find((option) => textContains(option.label || option.text, value)) ||
    options.find((option) => textContains(value, option.label || option.text))
  if (!match) {
    throw new Error(`No matching select option for "${value}"`)
  }
  const descriptor = Object.getOwnPropertyDescriptor(
    HTMLSelectElement.prototype,
    'value'
  )
  if (descriptor?.set) {
    descriptor.set.call(element, match.value)
  } else {
    element.value = match.value
  }
  match.selected = true
  dispatchInputEvents(element)
}

export async function fillNativeSelectMultiple(
  element: HTMLSelectElement,
  values: string[]
): Promise<void> {
  const options = Array.from(element.options)
  let matched = 0
  for (const option of options) {
    const selected = values.some(
      (value) =>
        textsEqual(option.value, value) ||
        textsEqual(option.label || option.text, value)
    )
    option.selected = selected
    if (selected) {
      matched += 1
    }
  }
  if (matched === 0) {
    throw new Error(`No matching multi-select options for "${values.join(', ')}"`)
  }
  dispatchInputEvents(element)
}

export function optionLabel(input: HTMLInputElement): string {
  const wrapping = input.closest('label')
  if (wrapping) {
    const clone = wrapping.cloneNode(true) as HTMLElement
    clone.querySelectorAll('input').forEach((child) => child.remove())
    const text = normalizeLabel(clone.textContent)
    if (text) {
      return text
    }
  }
  if (input.id) {
    const label = document.querySelector(`label[for="${CSS.escape(input.id)}"]`)
    const text = normalizeLabel(label?.textContent)
    if (text) {
      return text
    }
  }
  return normalizeLabel(input.value) || normalizeLabel(input.getAttribute('aria-label'))
}

function yesNoAlias(value: string): string {
  const lowered = normalizeLabel(value).toLowerCase()
  if (['true', 'yes', 'y', '1'].includes(lowered)) {
    return 'yes'
  }
  if (['false', 'no', 'n', '0'].includes(lowered)) {
    return 'no'
  }
  return lowered
}

export async function fillRadioGroup(
  radios: HTMLInputElement[],
  value: string
): Promise<void> {
  const wanted = yesNoAlias(value)
  const match = radios.find((radio) => {
    const label = optionLabel(radio)
    return (
      textsEqual(radio.value, value) ||
      textsEqual(label, value) ||
      yesNoAlias(radio.value) === wanted ||
      yesNoAlias(label) === wanted
    )
  })
  if (!match) {
    throw new Error(`No matching radio option for "${value}"`)
  }
  if (!match.checked) {
    safeClick(match)
  }
  match.checked = true
  dispatchInputEvents(match)
}

export async function fillCheckbox(
  checkbox: HTMLInputElement,
  checked: boolean
): Promise<void> {
  if (checkbox.checked !== checked) {
    safeClick(checkbox)
  }
  checkbox.checked = checked
  dispatchInputEvents(checkbox)
}

export async function fillCheckboxGroup(
  checkboxes: HTMLInputElement[],
  values: string[]
): Promise<void> {
  let matched = 0
  for (const checkbox of checkboxes) {
    const label = optionLabel(checkbox)
    const shouldCheck = values.some(
      (value) => textsEqual(checkbox.value, value) || textsEqual(label, value)
    )
    if (checkbox.checked !== shouldCheck) {
      safeClick(checkbox)
    }
    checkbox.checked = shouldCheck
    dispatchInputEvents(checkbox)
    if (shouldCheck) {
      matched += 1
    }
  }
  if (matched === 0) {
    throw new Error(`No matching checkbox options for "${values.join(', ')}"`)
  }
}

export async function fillYesNoButtons(
  buttons: HTMLElement[],
  value: string
): Promise<void> {
  const wanted = yesNoAlias(value)
  const match = buttons.find((button) => {
    const option = button.getAttribute('data-option') || ''
    const text = button.textContent || ''
    return (
      textsEqual(option, value) ||
      textsEqual(text, value) ||
      yesNoAlias(option) === wanted ||
      yesNoAlias(text) === wanted
    )
  })
  if (!match) {
    throw new Error(`No matching Yes/No option for "${value}"`)
  }
  safeClick(match)
  await sleep(30)
  if (!yesNoSelectionMatches(buttons, match)) {
    throw new Error(
      `Yes/No selection did not change to "${normalizeLabel(match.textContent) || value}"`
    )
  }
}

function yesNoSelectionMatches(
  buttons: HTMLElement[],
  expected: HTMLElement
): boolean {
  const selected = buttons.find((button) => {
    const className = button.className.toString().toLowerCase()
    return (
      button.getAttribute('aria-pressed') === 'true' ||
      button.getAttribute('aria-checked') === 'true' ||
      className.includes('selected') ||
      className.includes('active')
    )
  })
  if (selected === expected) {
    return true
  }
  const hidden = expected
    .closest('.ashby-application-form-input-yesno, [data-field-path]')
    ?.querySelector<HTMLInputElement>(
      'input[type="checkbox"][tabindex="-1"], input[type="radio"][tabindex="-1"]'
    )
  if (!hidden) {
    return false
  }
  const wanted = (expected.getAttribute('data-option') || expected.textContent || '')
    .trim()
    .toLowerCase()
  if (wanted === 'yes' || wanted === 'true') {
    return hidden.checked
  }
  if (wanted === 'no' || wanted === 'false') {
    return !hidden.checked && Boolean(selected === expected || hidden.dataset.jafNo === '1')
  }
  return hidden.checked
}

function visibleOptions(root: ParentNode): HTMLElement[] {
  return Array.from(
    root.querySelectorAll<HTMLElement>(
      '[role="option"], [role="listbox"] li, [data-automation-id="promptOption"], .select__option'
    )
  )
}

export async function fillCombobox(
  input: HTMLElement,
  value: string
): Promise<void> {
  const trigger =
    input.matches('input, textarea, button, [role="combobox"]')
      ? input
      : input.querySelector<HTMLElement>(
          'input, button, [role="combobox"], [aria-haspopup="listbox"]'
        )
  if (!trigger) {
    throw new Error('Combobox trigger not found')
  }

  if (trigger instanceof HTMLInputElement || trigger instanceof HTMLTextAreaElement) {
    await fillNativeText(trigger, value)
  } else {
    safeClick(trigger)
  }

  await sleep(40)

  const listId =
    trigger.getAttribute('aria-controls') || trigger.getAttribute('aria-owns')
  const listRoot: ParentNode = listId
    ? document.getElementById(listId) || document
    : document
  const options = visibleOptions(listRoot)
  const match = options.find((option) => {
    const text = normalizeLabel(option.textContent)
    return textsEqual(text, value) || textContains(text, value)
  })
  if (match) {
    safeClick(match)
    return
  }

  if (trigger instanceof HTMLInputElement && trigger.value) {
    return
  }
  throw new Error(`No matching combobox option for "${value}"`)
}

export async function fillWorkdayDropdown(
  container: HTMLElement,
  value: string
): Promise<void> {
  const button = container.querySelector<HTMLElement>(
    'button[aria-haspopup="listbox"], [aria-haspopup="listbox"]'
  )
  if (!button) {
    throw new Error('Workday dropdown button not found')
  }
  if (button.getAttribute('aria-expanded') !== 'true') {
    safeClick(button)
  }
  await sleep(40)
  const listId = button.getAttribute('aria-controls')
  const list = listId ? document.getElementById(listId) : document
  const options = Array.from(
    (list || document).querySelectorAll<HTMLElement>(
      '[role="option"], li, [data-automation-id="promptOption"]'
    )
  )
  const match = options.find((option) =>
    textsEqual(option.textContent || '', value) ||
    textContains(option.textContent || '', value)
  )
  if (!match) {
    throw new Error(`No matching Workday dropdown option for "${value}"`)
  }
  safeClick(match)
}
