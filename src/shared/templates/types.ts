export type DateParts = {
  month: string
  day: string
  year: string
}

export type TemplateContext = {
  company: string
  role: string
  jobTitle: string
  url: string
  domain: string
  pageTitle: string
  fieldLabel: string
  now?: Date
}

export type TemplateResolveError = {
  token: string
  message: string
}

export type TemplateResolveResult = {
  output: string
  errors: TemplateResolveError[]
  usedAi: boolean
}

export type DateResolveResult = {
  date: Date
  parts: DateParts
  formatted: string
}

export const EMPTY_TEMPLATE_CONTEXT: TemplateContext = {
  company: '',
  role: '',
  jobTitle: '',
  url: '',
  domain: '',
  pageTitle: '',
  fieldLabel: '',
}
