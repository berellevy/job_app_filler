import { renderRunToMarkdown } from './renderMarkdown'
import type { ApplicationHistoryStore, ApplicationRunSnapshot } from './types'

export function exportRunMarkdown(run: ApplicationRunSnapshot): string {
  return run.pageSnapshotMarkdown || renderRunToMarkdown(run)
}

export function exportRunJson(run: ApplicationRunSnapshot): string {
  return JSON.stringify(run, null, 2)
}

export function exportAllHistoryJson(store: ApplicationHistoryStore): string {
  return JSON.stringify(
    {
      exportedAt: new Date().toISOString(),
      postings: Object.values(store.postings),
      runs: Object.values(store.runs),
    },
    null,
    2
  )
}

export function downloadTextFile(
  filename: string,
  contents: string,
  mimeType: string
): void {
  const blob = new Blob([contents], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  URL.revokeObjectURL(url)
}

export function safeFilename(value: string): string {
  return value.replace(/[^a-z0-9._-]+/gi, '-').replace(/^-+|-+$/g, '') || 'run'
}
