import { normalizeLabel, normalizeText } from './text'

function labelledByText(element: HTMLElement, root: ParentNode): string {
  const labelledBy = element.getAttribute('aria-labelledby')
  if (!labelledBy) {
    return ''
  }
  return labelledBy
    .split(/\s+/)
    .map((id) => {
      const node =
        (root instanceof Document
          ? root.getElementById(id)
          : root.querySelector(`#${CSS.escape(id)}`)) ||
        document.getElementById(id)
      return normalizeText(node?.textContent)
    })
    .filter(Boolean)
    .join(' ')
}

function wrappingLabelText(element: HTMLElement): string {
  const wrapping = element.closest('label')
  if (!wrapping) {
    return ''
  }
  const clone = wrapping.cloneNode(true) as HTMLElement
  clone
    .querySelectorAll('input, textarea, select, button')
    .forEach((child) => child.remove())
  return normalizeLabel(clone.textContent)
}

function labelForText(element: HTMLElement, root: ParentNode): string {
  const id = element.getAttribute('id')
  if (!id) {
    return ''
  }
  const scope: ParentNode = root instanceof Document ? root : document
  const label = scope.querySelector(`label[for="${CSS.escape(id)}"]`)
  return normalizeLabel(label?.textContent)
}

function fieldsetLegend(element: HTMLElement): string {
  const fieldset = element.closest('fieldset')
  const legend = fieldset?.querySelector('legend')
  return normalizeLabel(legend?.textContent)
}

function nearbyLabel(element: HTMLElement): string {
  const container =
    element.closest(
      [
        '.application-question',
        '.ashby-application-form-field-entry',
        '[data-automation-id^="formField-"]',
        '.field',
        '.text-input-wrapper',
        '.select',
        'fieldset',
        'li',
        'div',
      ].join(',')
    ) || element.parentElement
  if (!container) {
    return ''
  }
  const label = container.querySelector(
    'label, legend, .application-label, .ashby-application-form-question-title, [data-automation-id="formLabel"]'
  )
  return normalizeLabel(label?.textContent)
}

export function extractLabel(
  element: HTMLElement,
  root: ParentNode = document
): string {
  const candidates = [
    labelForText(element, root),
    wrappingLabelText(element),
    normalizeLabel(element.getAttribute('aria-label')),
    labelledByText(element, root),
    fieldsetLegend(element),
    nearbyLabel(element),
    normalizeLabel(element.getAttribute('placeholder')),
    normalizeLabel(element.getAttribute('name')),
    normalizeLabel(element.getAttribute('data-qa')),
  ]
  return candidates.find((candidate) => Boolean(candidate)) || ''
}

export function extractSection(element: HTMLElement): string | undefined {
  const ashbySection = element.closest('.ashby-application-form-section-container')
  const ashbyHeader = ashbySection?.querySelector(
    '.ashby-application-form-section-header-title, h2'
  )
  if (ashbyHeader) {
    const text = normalizeLabel(ashbyHeader.textContent)
    if (text) {
      return text
    }
  }

  const leverCard = element.closest('[data-qa="additional-cards"]')
  const leverCardName = leverCard?.querySelector('[data-qa="card-name"], h4')
  if (leverCardName) {
    const text = normalizeLabel(leverCardName.textContent)
    if (text) {
      return text
    }
  }

  const eeo = element.closest('.eeo-section, [data-qa="eeo-section"]')
  if (eeo) {
    const heading = eeo.querySelector('h4, h3, h2')
    const text = normalizeLabel(heading?.textContent)
    if (text) {
      return text
    }
  }

  const fieldset = element.closest('fieldset')
  const legend = fieldset?.querySelector(':scope > legend')
  if (legend) {
    const text = normalizeLabel(legend.textContent)
    if (text) {
      return text
    }
  }

  const workdayGroup = element.closest('[data-automation-id^="formField-"]')
  if (workdayGroup) {
    const sectionHeading = workdayGroup
      .closest('fieldset, [role="group"]')
      ?.querySelector('h4, h3, legend')
    const text = normalizeLabel(sectionHeading?.textContent)
    if (text) {
      return text
    }
  }

  let current: HTMLElement | null = element
  while (current) {
    let sibling: Element | null = current.previousElementSibling
    while (sibling) {
      if (/^H[1-4]$/.test(sibling.tagName)) {
        const text = normalizeLabel(sibling.textContent)
        if (text) {
          return text
        }
      }
      sibling = sibling.previousElementSibling
    }
    current = current.parentElement
  }
  return undefined
}

export function isRequiredControl(
  element: HTMLElement,
  label: string
): boolean {
  if (
    element.hasAttribute('required') ||
    element.getAttribute('aria-required') === 'true'
  ) {
    return true
  }
  const group = element.closest(
    '.application-question, .ashby-application-form-field-entry, fieldset, .field'
  )
  if (group?.querySelector('.required, .ashby-application-form-question-title._required_f7cvd_91, [class*="_required_"]')) {
    return true
  }
  if (group?.querySelector('[required], [aria-required="true"]')) {
    return true
  }
  return /[*✱]/.test(label) || /\brequired\b/i.test(label)
}
