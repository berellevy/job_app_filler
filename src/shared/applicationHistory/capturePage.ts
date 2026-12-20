import { captureFormFields } from './captureFormFields'
import { extractJobMetadata } from './extractMetadata'
import { extractJobDescriptionMarkdown } from './htmlToMarkdown'
import type { PageCapture } from './types'

export function capturePage(
  doc: Document = document,
  rawUrl: string = typeof location !== 'undefined' ? location.href : ''
): PageCapture {
  return {
    metadata: extractJobMetadata(rawUrl, doc),
    applicationUrl: rawUrl,
    pageTitle: doc.title,
    jobDescriptionMarkdown: extractJobDescriptionMarkdown(doc),
    fields: captureFormFields(doc),
  }
}
