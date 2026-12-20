import { SiteAdapter } from './types'
import { scanGenericFields } from './generic'
import { InternalField } from '../types'

export function scanGreenhouseFields(
  documentRef: Document = document
): InternalField[] {
  return scanGenericFields(documentRef, 'greenhouse')
}

export const greenhouseAdapter: SiteAdapter = {
  name: 'greenhouse',
  matches: (hostname) =>
    hostname.endsWith('.greenhouse.io') || hostname === 'greenhouse.io',
  scan: (documentRef = document) => scanGreenhouseFields(documentRef),
  hasMeaningfulFields: (documentRef = document) =>
    Boolean(
      documentRef.querySelector(
        '#application_form, #application, .application--container, form'
      )
    ),
}
