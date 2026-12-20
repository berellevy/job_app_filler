import { renderRunToMarkdown } from './renderMarkdown'
import type { ApplicationRunSnapshot, JobPostingRecord } from './types'

export function hashJobDescription(markdown: string): string {
  let hash = 2166136261
  for (let index = 0; index < markdown.length; index += 1) {
    hash ^= markdown.charCodeAt(index)
    hash = Math.imul(hash, 16777619)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export function resolveRunJobDescription(
  run: ApplicationRunSnapshot,
  posting?: JobPostingRecord | null
): string {
  return (
    run.jobDescriptionMarkdown ||
    posting?.latestJobDescriptionMarkdown ||
    ''
  )
}

export function composeRunSnapshotMarkdown(
  run: ApplicationRunSnapshot,
  posting?: JobPostingRecord | null
): string {
  if (run.pageSnapshotMarkdown) {
    return run.pageSnapshotMarkdown
  }
  return renderRunToMarkdown({
    ...run,
    jobDescriptionMarkdown: resolveRunJobDescription(run, posting),
  })
}

export function hydrateRunForView(
  run: ApplicationRunSnapshot,
  posting?: JobPostingRecord | null
): ApplicationRunSnapshot {
  const jobDescriptionMarkdown = resolveRunJobDescription(run, posting)
  const hydrated = {
    ...run,
    jobDescriptionMarkdown,
  }
  return {
    ...hydrated,
    pageSnapshotMarkdown: composeRunSnapshotMarkdown(hydrated, posting),
  }
}

export function stripRunStoredMarkdown(
  run: ApplicationRunSnapshot
): ApplicationRunSnapshot {
  return {
    ...run,
    jobDescriptionMarkdown: '',
    pageSnapshotMarkdown: '',
  }
}
