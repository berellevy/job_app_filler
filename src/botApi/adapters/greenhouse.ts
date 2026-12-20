import { SiteAdapter } from './types'
import { scanGenericFields } from './generic'
import { InternalField } from '../types'
import { isInternalDropdownSearch } from '../safety'

export function scanGreenhouseFields(
  documentRef: Document = document
): InternalField[] {
  return scanGenericFields(documentRef, 'greenhouse').filter((field) => {
    if (/^search$/i.test(field.label) && field.elements.some(isInternalDropdownSearch)) {
      return false
    }
    return !field.elements.every(isInternalDropdownSearch)
  })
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
