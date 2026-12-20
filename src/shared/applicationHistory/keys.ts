import type { AtsType, JobMetadata } from './types'

const TRACKING_QUERY_PARAMS = new Set([
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'gh_src',
  'source',
  'src',
  'ref',
  'fbclid',
  'gclid',
])

export function slugify(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/['"]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function normalizeHost(host: string): string {
  return host.trim().toLowerCase().replace(/^www\./, '')
}

export function normalizeApplicationUrl(rawUrl: string): string {
  try {
    const url = new URL(rawUrl)
    url.hash = ''
    url.hostname = normalizeHost(url.hostname)
    const kept = new URLSearchParams()
    url.searchParams.forEach((value, key) => {
      if (!TRACKING_QUERY_PARAMS.has(key.toLowerCase())) {
        kept.append(key, value)
      }
    })
    const search = kept.toString()
    const path = url.pathname.replace(/\/+$/, '') || '/'
    return `${url.protocol}//${url.hostname}${path}${search ? `?${search}` : ''}`
  } catch {
    return rawUrl.trim()
  }
}

export function buildPostingKey(
  atsType: AtsType,
  companySlug: string,
  externalJobId: string,
  canonicalUrl: string
): string {
  const slug = slugify(companySlug) || 'unknown'
  const jobId = externalJobId.trim()
  if (atsType !== 'generic' && jobId) {
    return `${atsType}:${slug}:${jobId}`
  }
  return buildGenericPostingKey(canonicalUrl)
}

export function buildGenericPostingKey(canonicalUrl: string): string {
  try {
    const url = new URL(canonicalUrl)
    const host = normalizeHost(url.hostname)
    const path = url.pathname.replace(/\/+$/, '') || '/'
    return `${host}:${path}`
  } catch {
    return `generic:${slugify(canonicalUrl) || 'unknown'}`
  }
}

export function buildRunId(applicationUrl: string, triggeredAt: string): string {
  return `${normalizeApplicationUrl(applicationUrl)}::${triggeredAt}`
}

export function postingKeyFromMetadata(metadata: JobMetadata): string {
  return buildPostingKey(
    metadata.atsType,
    metadata.companySlug,
    metadata.externalJobId,
    metadata.canonicalUrl
  )
}
