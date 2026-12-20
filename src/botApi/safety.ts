const FORBIDDEN_CLICK_PATTERN =
  /\b(next|continue|submit|apply now|save and continue|review(?: application)?|send application)\b/i

export function elementText(element: Element | null | undefined): string {
  if (!element) {
    return ''
  }
  const html = element as HTMLElement
  return (
    html.getAttribute('aria-label') ||
    html.getAttribute('value') ||
    html.textContent ||
    ''
  )
    .replace(/\s+/g, ' ')
    .trim()
}

function isFieldOptionControl(element: HTMLElement): boolean {
  const option = (element.getAttribute('data-option') || '').toLowerCase()
  const className = element.className.toString().toLowerCase()
  const popup = (element.getAttribute('aria-haspopup') || '').toLowerCase()
  return (
    option === 'yes' ||
    option === 'no' ||
    className.includes('yesno-option') ||
    element.getAttribute('role') === 'option' ||
    element.getAttribute('role') === 'combobox' ||
    popup === 'listbox' ||
    popup === 'menu' ||
    popup === 'true'
  )
}

export function isForbiddenNavigationControl(element: Element | null): boolean {
  if (!element) {
    return false
  }
  const html = element as HTMLElement
  if (html instanceof HTMLButtonElement && html.type === 'submit') {
    return Boolean(html.closest('form')) && !isFieldOptionControl(html)
  }
  if (html instanceof HTMLInputElement && html.type === 'submit') {
    return true
  }
  const type = (html.getAttribute('type') || '').toLowerCase()
  if (type === 'submit') {
    return true
  }
  const role = (html.getAttribute('role') || '').toLowerCase()
  const tag = html.tagName.toLowerCase()
  const clickable =
    tag === 'button' ||
    tag === 'a' ||
    type === 'button' ||
    role === 'button' ||
    html.className.toString().toLowerCase().includes('submit')
  if (!clickable) {
    return false
  }
  return FORBIDDEN_CLICK_PATTERN.test(elementText(html))
}

export function safeClick(element: HTMLElement): void {
  if (isForbiddenNavigationControl(element)) {
    throw new Error(
      `Refusing to click navigation control: ${elementText(element) || element.tagName}`
    )
  }
  const form = element.closest('form')
  const preventSubmit = (event: Event) => {
    event.preventDefault()
    event.stopPropagation()
  }
  if (form && isFieldOptionControl(element)) {
    form.addEventListener('submit', preventSubmit, true)
  }
  try {
    element.click()
  } finally {
    form?.removeEventListener('submit', preventSubmit, true)
  }
}

export function isInternalDropdownSearch(element: HTMLElement): boolean {
  const className = element.className.toString()
  const id = element.id || ''
  if (
    className.includes('iti__search-input') ||
    (id.includes('iti-') && id.includes('search-input'))
  ) {
    return true
  }
  const labelBits = [
    element.getAttribute('aria-label') || '',
    element.getAttribute('placeholder') || '',
    element.getAttribute('name') || '',
  ]
    .join(' ')
    .toLowerCase()
  const looksLikeSearch =
    element.getAttribute('type') === 'search' ||
    /\bsearch\b/.test(labelBits)
  if (!looksLikeSearch) {
    return false
  }
  return Boolean(
    element.closest(
      [
        '.iti',
        '.iti__dropdown-content',
        '.phone-input',
        '.phone-input__country',
        '.select__menu',
        '[class*="country-list"]',
        '[id*="country-listbox"]',
      ].join(',')
    )
  )
}

function honeypotText(element: HTMLElement): string {
  return [
    element.getAttribute('name') || '',
    element.id || '',
    element.getAttribute('aria-label') || '',
    element.getAttribute('placeholder') || '',
    element.getAttribute('autocomplete') || '',
    element.className.toString(),
  ]
    .join(' ')
    .toLowerCase()
}

export function isHoneypotControl(element: HTMLElement): boolean {
  const wrapped = element.closest('label')?.textContent || ''
  const text = `${honeypotText(element)} ${wrapped}`.toLowerCase()
  if (
    /\b(hp|honeypot|nickname_hpcsaf)\b/.test(text) ||
    text.includes('leave this field blank')
  ) {
    return true
  }
  const labelled = element.getAttribute('aria-label') || ''
  return /leave this field blank/i.test(labelled)
}

function isCssHidden(element: HTMLElement): boolean {
  const view = element.ownerDocument.defaultView
  if (!view?.getComputedStyle) {
    return false
  }
  try {
    const style = view.getComputedStyle(element)
    if (style.display === 'none' || style.visibility === 'hidden') {
      return true
    }
    if (style.opacity === '0' && style.pointerEvents === 'none') {
      return true
    }
  } catch {
    return false
  }
  return false
}

function isOffscreen(element: HTMLElement): boolean {
  try {
    const rect = element.getBoundingClientRect()
    if (rect.left < -5000 || rect.top < -5000) {
      return true
    }
  } catch {
    return false
  }
  return false
}

export function isHiddenControl(element: HTMLElement): boolean {
  if (element.hidden || element.getAttribute('aria-hidden') === 'true') {
    return true
  }
  if (element.closest('[hidden], [aria-hidden="true"], details:not([open])')) {
    return true
  }
  const style = element.getAttribute('style') || ''
  if (
    /display\s*:\s*none/i.test(style) ||
    /visibility\s*:\s*hidden/i.test(style) ||
    /left\s*:\s*-\d{4,}px/i.test(style) ||
    /top\s*:\s*-\d{4,}px/i.test(style)
  ) {
    return true
  }
  if (isCssHidden(element) || isOffscreen(element) || isHoneypotControl(element)) {
    return true
  }
  const type = (element.getAttribute('type') || '').toLowerCase()
  return type === 'hidden'
}
