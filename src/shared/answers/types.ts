export type MatchingRuleType = 'exact' | 'contains' | 'startsWith' | 'alias'

export type MatchingRule = {
  type: MatchingRuleType
  pattern: string
}

export type AnswerVariant = {
  company?: string
  role?: string
  answer: unknown
}

export type AnswerRecordExtras = {
  aliases?: string[]
  matchingRules?: MatchingRule[]
  variants?: AnswerVariant[]
}

export type RankedMatchComponents = {
  exactFieldName: number
  alias: number
  matchingRule: number
  elasticlunr: number
  fieldType: number
  section: number
  variant: number
}

export type RankedMatch = {
  id: number
  fieldName: string
  fieldType: string
  section: string
  answer: unknown
  aliases: string[]
  matchingRules: MatchingRule[]
  variants: AnswerVariant[]
  score: number
  matchType: string
  reasons: string[]
  components: RankedMatchComponents
  elasticlunrHit: boolean
  elasticlunrScore: number
  filteredOut: boolean
  filterReasons: string[]
  winning: boolean
  backup: boolean
}

export type MatchInspection = {
  query: {
    fieldName: string
    fieldType: string
    section: string
    company?: string
    role?: string
  }
  candidates: RankedMatch[]
  winner: RankedMatch | null
  backups: RankedMatch[]
  fillMatches: RankedMatch[]
}

export type AnswerExportPayload = {
  version: 1
  exportedAt: string
  answers: unknown[]
  resumeBio?: string
}
