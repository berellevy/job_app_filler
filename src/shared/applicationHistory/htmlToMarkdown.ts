import { escapeHtmlText, isSafeMarkdownHref } from './safeUrl'

const SKIP_TAGS = new Set([
  'SCRIPT',
  'STYLE',
  'NOSCRIPT',
  'SVG',
  'CANVAS',
  'IFRAME',
  'OBJECT',
  'EMBED',
  'TEMPLATE',
  'LINK',
  'META',
  'HEAD',
  'FORM',
])

const CHROME_TAGS = new Set(['NAV', 'FOOTER', 'ASIDE'])

function classNameOf(element: Element): string {
  if (typeof element.className === 'string') {
    return element.className
  }
  return element.getAttribute('class') ?? ''
}

export function isJafUiElement(element: Element): boolean {
  const className = classNameOf(element)
  if (/(^|\s)jaf-/i.test(className) || className.includes('jaf-widget')) {
    return true
  }
  if (element.hasAttribute('job-app-filler')) {
    return false
  }
  const id = element.id ?? ''
  return /(^|-)jaf-/i.test(id)
}

function isHiddenElement(element: Element): boolean {
  if (element.hasAttribute('hidden')) {
    return true
  }
  if (element.getAttribute('aria-hidden') === 'true') {
    return true
  }
  const style = element.getAttribute('style') ?? ''
  return /display\s*:\s*none/i.test(style) || /visibility\s*:\s*hidden/i.test(style)
}

export function isConsentBannerElement(element: Element): boolean {
  if (element.classList.contains('cc-window') || element.classList.contains('cc-banner')) {
    return true
  }
  const className = classNameOf(element).toLowerCase()
  const id = (element.id ?? '').toLowerCase()
  const aria = (element.getAttribute('aria-label') ?? '').toLowerCase()
  if (className.includes('cookie') || id.includes('cookie') || aria.includes('cookie')) {
    return true
  }
  if (
    className.includes('privacy-notice') ||
    className.includes('privacy_notice') ||
    className.includes('consent-banner') ||
    id.includes('privacy-notice') ||
    aria.includes('privacy notice')
  ) {
    return true
  }
  const text = (element.textContent ?? '').replace(/\s+/g, ' ').trim().toLowerCase()
  return text.includes('dismiss privacy notice') && text.length < 80
}

function shouldSkipElement(element: Element): boolean {
  if (SKIP_TAGS.has(element.tagName)) {
    return true
  }
  if (CHROME_TAGS.has(element.tagName)) {
    return true
  }
  if (isJafUiElement(element)) {
    return true
  }
  if (isConsentBannerElement(element)) {
    return true
  }
  if (isHiddenElement(element)) {
    return true
  }
  const role = element.getAttribute('role')
  return role === 'navigation' || role === 'banner' || role === 'contentinfo'
}

function collapseWhitespace(value: string): string {
  return value.replace(/\s+/g, ' ')
}

function escapeMarkdown(value: string): string {
  return value.replace(/([\\`*_{}[\]()#+\-.!])/g, '\\$1')
}

function convertChildren(node: Node, listDepth: number): string {
  let output = ''
  node.childNodes.forEach((child) => {
    output += convertNode(child, listDepth)
  })
  return output
}

function convertList(element: Element, ordered: boolean, listDepth: number): string {
  const items: string[] = []
  let index = 1
  element.childNodes.forEach((child) => {
    if (!(child instanceof Element) || child.tagName !== 'LI') {
      return
    }
    if (shouldSkipElement(child)) {
      return
    }
    const marker = ordered ? `${index}. ` : '- '
    const body = convertChildren(child, listDepth + 1).trim()
    const indent = '  '.repeat(listDepth)
    items.push(`${indent}${marker}${body}`)
    index += 1
  })
  return items.length > 0 ? `\n${items.join('\n')}\n` : ''
}

function convertNode(node: Node, listDepth: number): string {
  if (node.nodeType === Node.TEXT_NODE) {
    return escapeHtmlText(collapseWhitespace(node.textContent ?? ''))
  }
  if (!(node instanceof Element) || shouldSkipElement(node)) {
    return ''
  }

  const tag = node.tagName
  if (tag === 'BR') {
    return '\n'
  }
  if (tag === 'HR') {
    return '\n\n---\n\n'
  }
  if (/^H[1-6]$/.test(tag)) {
    const level = Number(tag.slice(1))
    const text = convertChildren(node, listDepth).trim()
    return text ? `\n\n${'#'.repeat(level)} ${text}\n\n` : ''
  }
  if (tag === 'P' || tag === 'DIV' || tag === 'SECTION' || tag === 'ARTICLE') {
    const text = convertChildren(node, listDepth).trim()
    return text ? `\n\n${text}\n\n` : ''
  }
  if (tag === 'UL') {
    return convertList(node, false, listDepth)
  }
  if (tag === 'OL') {
    return convertList(node, true, listDepth)
  }
  if (tag === 'LI') {
    return convertChildren(node, listDepth)
  }
  if (tag === 'STRONG' || tag === 'B') {
    const text = convertChildren(node, listDepth).trim()
    return text ? `**${text}**` : ''
  }
  if (tag === 'EM' || tag === 'I') {
    const text = convertChildren(node, listDepth).trim()
    return text ? `*${text}*` : ''
  }
  if (tag === 'CODE') {
    const text = (node.textContent ?? '').trim()
    return text ? `\`${text}\`` : ''
  }
  if (tag === 'PRE') {
    const text = (node.textContent ?? '').replace(/\n+$/, '')
    return text ? `\n\n\`\`\`\n${text}\n\`\`\`\n\n` : ''
  }
  if (tag === 'BLOCKQUOTE') {
    const text = convertChildren(node, listDepth).trim()
    if (!text) {
      return ''
    }
    const quoted = text
      .split('\n')
      .map((line) => `> ${line}`)
      .join('\n')
    return `\n\n${quoted}\n\n`
  }
  if (tag === 'A') {
    const text = convertChildren(node, listDepth).trim() || (node.textContent ?? '').trim()
    const href = node.getAttribute('href') ?? ''
    if (!text) {
      return ''
    }
    if (!isSafeMarkdownHref(href)) {
      return text
    }
    return `[${text}](${href})`
  }
  if (tag === 'TABLE') {
    return convertTable(node)
  }
  if (tag === 'IMG') {
    const alt = node.getAttribute('alt') ?? ''
    return alt ? escapeMarkdown(alt) : ''
  }
  return convertChildren(node, listDepth)
}

function convertTable(table: Element): string {
  const rows: string[][] = []
  table.querySelectorAll('tr').forEach((row) => {
    if (shouldSkipElement(row)) {
      return
    }
    const cells: string[] = []
    row.querySelectorAll('th,td').forEach((cell) => {
      cells.push(convertChildren(cell, 0).trim().replace(/\|/g, '\\|'))
    })
    if (cells.length > 0) {
      rows.push(cells)
    }
  })
  if (rows.length === 0) {
    return ''
  }
  const width = Math.max(...rows.map((row) => row.length))
  const normalized = rows.map((row) => {
    const next = [...row]
    while (next.length < width) {
      next.push('')
    }
    return next
  })
  const header = normalized[0]
  const divider = header.map(() => '---')
  const body = normalized.slice(1)
  const lines = [
    `| ${header.join(' | ')} |`,
    `| ${divider.join(' | ')} |`,
    ...body.map((row) => `| ${row.join(' | ')} |`),
  ]
  return `\n\n${lines.join('\n')}\n\n`
}

export function htmlToMarkdown(root: ParentNode | string): string {
  const container =
    typeof root === 'string' ? parseHtmlFragment(root) : root
  const markdown = convertChildren(container as Node, 0)
  return markdown
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

function parseHtmlFragment(html: string): HTMLElement {
  const template = document.createElement('div')
  template.innerHTML = html
  return template
}

const JOB_DESCRIPTION_SELECTORS = [
  '[data-automation-id="jobPostingDescription"]',
  '#content',
  '#job_description',
  '.job__description',
  '.job-description',
  '[class*="job-description"]',
  '[class*="jobDescription"]',
  '[data-qa="job-description"]',
  '.posting-page .section-wrapper',
  '.posting-categories + div',
  '[itemprop="description"]',
  '.job-sections',
  'article',
  'main',
  '[role="main"]',
]

export function findJobDescriptionElement(doc: Document): Element | null {
  for (const selector of JOB_DESCRIPTION_SELECTORS) {
    const match = doc.querySelector(selector)
    if (match && !isJafUiElement(match) && (match.textContent ?? '').trim().length > 40) {
      return match
    }
  }
  return doc.body
}

export function extractJobDescriptionMarkdown(doc: Document): string {
  const region = findJobDescriptionElement(doc)
  if (!region) {
    return ''
  }
  const clone = region.cloneNode(true)
  if (!(clone instanceof Element)) {
    return htmlToMarkdown(region)
  }
  clone.querySelectorAll('script,style,noscript,nav,footer,aside,form').forEach((node) => {
    node.remove()
  })
  clone.querySelectorAll('[class*="jaf-"], .jaf-widget').forEach((node) => {
    node.remove()
  })
  clone
    .querySelectorAll(
      '.cc-window, .cc-banner, [class*="cookie"], [id*="cookie"], [aria-label*="cookie" i], [class*="privacy-notice"], [id*="privacy-notice"]'
    )
    .forEach((node) => {
      node.remove()
    })
  return htmlToMarkdown(clone)
}
