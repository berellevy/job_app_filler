import { EMPTY_TEMPLATE_CONTEXT, TemplateContext } from './types'

const textOf = (value: string | null | undefined): string =>
  (value || '').replace(/\s+/g, ' ').trim()

const metaContent = (doc: Document, selectors: string[]): string => {
  for (const selector of selectors) {
    const el = doc.querySelector(selector)
    const content =
      el?.getAttribute('content') ||
      el?.getAttribute('value') ||
      el?.textContent
    if (textOf(content)) {
      return textOf(content)
    }
  }
  return ''
}

const firstText = (doc: Document, selectors: string[]): string => {
  for (const selector of selectors) {
    const el = doc.querySelector(selector)
    if (textOf(el?.textContent)) {
      return textOf(el?.textContent)
    }
  }
  return ''
}

const companyFromHost = (hostname: string): string => {
  const host = hostname.toLowerCase()
  const workday = host.match(/^([a-z0-9-]+)\.(wd\d+\.)?myworkday(jobs|site)\.com$/)
  if (workday) {
    return workday[1].replace(/-/g, ' ')
  }
  return ''
}

const titleCaseSlug = (slug: string): string =>
  slug
    .replace(/-/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase())

const companyFromPath = (hostname: string, pathname: string): string => {
  const host = hostname.toLowerCase()
  if (host.includes('greenhouse.io')) {
    const slug = pathname.split('/').filter(Boolean)[0]
    if (slug && !['embed', 'v1', 'jobs'].includes(slug)) {
      return titleCaseSlug(slug)
    }
  }
  if (host.includes('lever.co') || host.includes('ashbyhq.com')) {
    const slug = pathname.split('/').filter(Boolean)[0]
    if (slug) {
      return titleCaseSlug(slug)
    }
  }
  return ''
}

export const extractPageContext = (
  doc: Document | null | undefined,
  fieldLabel = '',
  locationLike?: { href: string; hostname: string; pathname: string }
): TemplateContext => {
  if (!doc) {
    return { ...EMPTY_TEMPLATE_CONTEXT, fieldLabel }
  }
  const loc = locationLike || {
    href: doc.location?.href || '',
    hostname: doc.location?.hostname || '',
    pathname: doc.location?.pathname || '',
  }
  const pageTitle = textOf(doc.title)
  const company =
    metaContent(doc, [
      'meta[property="og:site_name"]',
      'meta[name="company"]',
      'meta[name="author"]',
    ]) ||
    firstText(doc, [
      '[data-company]',
      '.company-name',
      '.posting-headline .company',
    ]) ||
    companyFromHost(loc.hostname) ||
    companyFromPath(loc.hostname, loc.pathname)

  const role =
    firstText(doc, [
      'h1',
      '[data-automation-id="jobPostingHeader"]',
      '.job-title',
      '.posting-headline h2',
      '.app-title',
    ]) ||
    metaContent(doc, ['meta[property="og:title"]']) ||
    pageTitle

  return {
    company,
    role,
    jobTitle: role,
    url: loc.href,
    domain: loc.hostname,
    pageTitle,
    fieldLabel,
  }
}

export const contextValue = (
  context: TemplateContext,
  key: string
): string | null => {
  const normalized = key.trim().toLowerCase()
  const map: Record<string, string> = {
    company: context.company,
    role: context.role || context.jobTitle,
    jobtitle: context.jobTitle || context.role,
    url: context.url,
    domain: context.domain,
    pagetitle: context.pageTitle,
    fieldlabel: context.fieldLabel,
  }
  return normalized in map ? map[normalized] : null
}
