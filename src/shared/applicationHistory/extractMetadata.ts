import { buildGenericPostingKey, buildPostingKey, normalizeApplicationUrl, normalizeHost, slugify } from './keys'
import type { AtsType, JobMetadata } from './types'

const UUID_RE =
  /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

function textOf(doc: Document, selectors: string[]): string {
  for (const selector of selectors) {
    const element = doc.querySelector(selector)
    const text = element?.textContent?.replace(/\s+/g, ' ').trim()
    if (text) {
      return text
    }
  }
  return ''
}

function firstMatch(value: string, pattern: RegExp): string {
  const match = value.match(pattern)
  return match?.[1] ?? ''
}

function titleFromDocument(doc: Document): string {
  return (
    textOf(doc, [
      'h1',
      '[data-automation-id="jobPostingHeader"]',
      '.app-title',
      '.posting-headline h2',
      'h2',
      '[class*="job-title"]',
      '[class*="jobTitle"]',
    ]) ||
    doc.title.replace(/\s+/g, ' ').trim()
  )
}

function locationFromDocument(doc: Document): string {
  return textOf(doc, [
    '[data-automation-id="locations"]',
    '.location',
    '.job-location',
    '[class*="location"]',
    '[itemprop="jobLocation"]',
    '.posting-categories .location',
  ])
}

export function titleCaseCompanyName(value: string): string {
  const trimmed = value.trim()
  if (!trimmed) {
    return ''
  }
  if (trimmed !== trimmed.toLowerCase() && /[A-Z]/.test(trimmed)) {
    return trimmed
  }
  return trimmed
    .split(/[-_\s]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ')
}

export function stripRedundantCompanyPrefix(
  jobTitle: string,
  companyName: string
): string {
  const title = jobTitle.trim()
  const company = companyName.trim()
  if (!title || !company) {
    return title
  }
  const prefix = new RegExp(
    `^${company.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*[-:|]\\s*`,
    'i'
  )
  return title.replace(prefix, '').trim() || title
}

function companyFromDocument(doc: Document, fallback: string): string {
  const fromDom = textOf(doc, [
    '[data-automation-id="company"]',
    '.company-name',
    '[class*="company-name"]',
    'meta[property="og:site_name"]',
  ])
  return titleCaseCompanyName(fromDom || fallback)
}

function detectAtsType(url: URL): AtsType {
  const host = normalizeHost(url.hostname)
  if (host.endsWith('greenhouse.io')) {
    return 'greenhouse'
  }
  if (host.endsWith('lever.co')) {
    return 'lever'
  }
  if (host.endsWith('ashbyhq.com')) {
    return 'ashby'
  }
  if (host.endsWith('myworkdayjobs.com') || host.endsWith('myworkdaysite.com')) {
    return 'workday'
  }
  if (host.endsWith('smartrecruiters.com')) {
    return 'smartrecruiters'
  }
  if (host.endsWith('rippling.com')) {
    return 'rippling'
  }
  return 'generic'
}

function greenhouseMeta(url: URL, doc: Document): Pick<JobMetadata, 'companySlug' | 'externalJobId' | 'companyName'> {
  const host = normalizeHost(url.hostname)
  const parts = url.pathname.split('/').filter(Boolean)
  let companySlug = ''
  let externalJobId = url.searchParams.get('gh_jid') ?? url.searchParams.get('token') ?? ''

  if (parts[0] === 'embed') {
    companySlug = url.searchParams.get('for') ?? ''
    externalJobId =
      url.searchParams.get('token') ??
      url.searchParams.get('gh_jid') ??
      externalJobId
  } else if (host.startsWith('job-boards.') || host.startsWith('boards.')) {
    companySlug = parts[0] ?? ''
    const jobsIndex = parts.indexOf('jobs')
    if (jobsIndex >= 0 && parts[jobsIndex + 1]) {
      externalJobId = parts[jobsIndex + 1]
    }
  }

  if (!externalJobId) {
    externalJobId = firstMatch(url.pathname, /\/jobs\/(\d+)/)
  }
  if (!companySlug) {
    companySlug = parts[0] && parts[0] !== 'embed' ? parts[0] : ''
  }

  const companyName = companyFromDocument(doc, companySlug)
  return { companySlug: slugify(companySlug), externalJobId, companyName }
}

function leverMeta(url: URL, doc: Document): Pick<JobMetadata, 'companySlug' | 'externalJobId' | 'companyName'> {
  const parts = url.pathname.split('/').filter(Boolean)
  const companySlug = slugify(parts[0] ?? '')
  const uuidPart = parts.find((part) => UUID_RE.test(part)) ?? ''
  const externalJobId = uuidPart || parts[1] || ''
  return {
    companySlug,
    externalJobId,
    companyName: companyFromDocument(doc, companySlug),
  }
}

function ashbyMeta(url: URL, doc: Document): Pick<JobMetadata, 'companySlug' | 'externalJobId' | 'companyName'> {
  const parts = url.pathname.split('/').filter(Boolean)
  const companySlug = slugify(parts[0] ?? '')
  const uuidPart = parts.find((part) => UUID_RE.test(part)) ?? ''
  const externalJobId = uuidPart || parts[1] || ''
  return {
    companySlug,
    externalJobId,
    companyName: companyFromDocument(doc, companySlug),
  }
}

function stripWorkdayApplySegments(path: string): string {
  return path.replace(
    /\/(?:apply|applyManually|autofillWithResume)\/?$/i,
    ''
  )
}

function workdayMeta(url: URL, doc: Document): Pick<JobMetadata, 'companySlug' | 'externalJobId' | 'companyName'> {
  const host = normalizeHost(url.hostname)
  const parts = url.pathname.split('/').filter(Boolean)
  const recruitingIndex = parts.findIndex(
    (part) => part.toLowerCase() === 'recruiting'
  )
  const companySlug = slugify(
    host.endsWith('myworkdaysite.com') && recruitingIndex >= 0
      ? parts[recruitingIndex + 1] ?? ''
      : host.split('.')[0] ?? ''
  )
  const path = stripWorkdayApplySegments(decodeURIComponent(url.pathname))
  const lastSegment = path.split('/').filter(Boolean).pop() ?? ''
  const jobIdFromPath =
    firstMatch(lastSegment, /_((?:JR)?[A-Za-z]?\d[\w-]*)$/i) ||
    firstMatch(path, /_((?:JR)?[A-Za-z]?\d[\w-]*)$/i) ||
    firstMatch(path, /\/job\/[^/]+\/([^/?#]+)$/) ||
    firstMatch(path, /\/([A-Z]{1,4}\d[\w-]*)$/)
  const externalJobId = (jobIdFromPath || lastSegment).toLowerCase()
  return {
    companySlug,
    externalJobId,
    companyName: companyFromDocument(doc, companySlug),
  }
}

function smartRecruitersMeta(url: URL, doc: Document): Pick<JobMetadata, 'companySlug' | 'externalJobId' | 'companyName'> {
  const parts = url.pathname.split('/').filter(Boolean)
  const companySlug = slugify(parts[0] ?? '')
  const jobPart = parts[1] ?? ''
  const externalJobId = firstMatch(jobPart, /^(\d+)/) || jobPart
  return {
    companySlug,
    externalJobId,
    companyName: companyFromDocument(doc, companySlug),
  }
}

function ripplingMeta(url: URL, doc: Document): Pick<JobMetadata, 'companySlug' | 'externalJobId' | 'companyName'> {
  const parts = url.pathname.split('/').filter(Boolean)
  const jobsIndex = parts.indexOf('jobs')
  const companySlug = slugify(
    jobsIndex > 0 ? parts[jobsIndex - 1] : parts[0] ?? ''
  )
  const externalJobId =
    (jobsIndex >= 0 ? parts[jobsIndex + 1] : parts[parts.length - 1]) ?? ''
  return {
    companySlug,
    externalJobId,
    companyName: companyFromDocument(doc, companySlug),
  }
}

function genericMeta(url: URL, doc: Document): Pick<JobMetadata, 'companySlug' | 'externalJobId' | 'companyName'> {
  const host = normalizeHost(url.hostname)
  const companySlug = slugify(host.split('.')[0] ?? host)
  const path = url.pathname.replace(/\/+$/, '') || '/'
  return {
    companySlug,
    externalJobId: path,
    companyName: companyFromDocument(doc, host),
  }
}

function canonicalUrlFor(atsType: AtsType, url: URL, metadata: { companySlug: string; externalJobId: string }): string {
  if (atsType === 'greenhouse' && metadata.companySlug && metadata.externalJobId) {
    const host = normalizeHost(url.hostname).includes('job-boards.')
      ? 'job-boards.greenhouse.io'
      : normalizeHost(url.hostname).includes('eu.greenhouse')
        ? 'boards.eu.greenhouse.io'
        : 'boards.greenhouse.io'
    return `https://${host}/${metadata.companySlug}/jobs/${metadata.externalJobId}`
  }
  if (atsType === 'lever' && metadata.companySlug && metadata.externalJobId) {
    return `https://jobs.lever.co/${metadata.companySlug}/${metadata.externalJobId}`
  }
  if (atsType === 'ashby' && metadata.companySlug && metadata.externalJobId) {
    return `https://jobs.ashbyhq.com/${metadata.companySlug}/${metadata.externalJobId}`
  }
  return normalizeApplicationUrl(url.toString())
}

export function extractJobMetadata(
  rawUrl: string,
  doc: Document
): JobMetadata {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    url = new URL('https://invalid.example/')
  }

  const atsType = detectAtsType(url)
  const extracted =
    atsType === 'greenhouse'
      ? greenhouseMeta(url, doc)
      : atsType === 'lever'
        ? leverMeta(url, doc)
        : atsType === 'ashby'
          ? ashbyMeta(url, doc)
          : atsType === 'workday'
            ? workdayMeta(url, doc)
            : atsType === 'smartrecruiters'
              ? smartRecruitersMeta(url, doc)
              : atsType === 'rippling'
                ? ripplingMeta(url, doc)
                : genericMeta(url, doc)

  const canonicalUrl = canonicalUrlFor(atsType, url, extracted)
  const postingKey =
    atsType === 'generic'
      ? buildGenericPostingKey(canonicalUrl)
      : buildPostingKey(
          atsType,
          extracted.companySlug,
          extracted.externalJobId,
          canonicalUrl
        )

  const companyName = titleCaseCompanyName(
    extracted.companyName || extracted.companySlug
  )
  const rawTitle = titleFromDocument(doc)
  const jobTitle =
    atsType === 'lever'
      ? stripRedundantCompanyPrefix(rawTitle, companyName)
      : rawTitle

  return {
    atsType,
    companyName,
    companySlug: extracted.companySlug,
    externalJobId: extracted.externalJobId,
    jobTitle,
    location: locationFromDocument(doc),
    canonicalUrl,
    postingKey,
  }
}
