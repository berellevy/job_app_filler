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

export function isForbiddenNavigationControl(element: Element | null): boolean {
  if (!element) {
    return false
  }
  const html = element as HTMLElement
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
  element.click()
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

export function isHiddenControl(element: HTMLElement): boolean {
  if (element.hidden || element.getAttribute('aria-hidden') === 'true') {
    return true
  }
  if (element.closest('[hidden], [aria-hidden="true"]')) {
    return true
  }
  const style = element.getAttribute('style') || ''
  if (/display\s*:\s*none/i.test(style) || /visibility\s*:\s*hidden/i.test(style)) {
    return true
  }
  const type = (element.getAttribute('type') || '').toLowerCase()
  return type === 'hidden'
}
