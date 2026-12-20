import { InternalField, JafAdapterName } from '../types'

export interface SiteAdapter {
  name: JafAdapterName
  matches: (hostname: string, documentRef?: Document) => boolean
  scan: (documentRef?: Document) => InternalField[]
  hasMeaningfulFields?: (documentRef?: Document) => boolean
}
