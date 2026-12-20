import elasticlunr from 'elasticlunr'
import {
  AnswerRecordExtras,
  AnswerVariant,
  MatchInspection,
  MatchingRule,
  RankedMatch,
  RankedMatchComponents,
} from '../answers/types'

export type MatchableRecord = {
  id: number
  fieldName: string
  fieldType: string
  section: string
  answer: unknown
} & AnswerRecordExtras

export type MatchQuery = {
  fieldName: string
  fieldType: string
  section: string
  company?: string
  role?: string
}

const normalize = (value: string | undefined | null): string =>
  (value || '').trim().toLowerCase()

const emptyComponents = (): RankedMatchComponents => ({
  exactFieldName: 0,
  alias: 0,
  matchingRule: 0,
  elasticlunr: 0,
  fieldType: 0,
  section: 0,
  variant: 0,
})

const ruleMatches = (rule: MatchingRule, fieldName: string): boolean => {
  const haystack = normalize(fieldName)
  const needle = normalize(rule.pattern)
  if (!needle) return false
  if (rule.type === 'exact' || rule.type === 'alias') {
    return haystack === needle
  }
  if (rule.type === 'startsWith') {
    return haystack.startsWith(needle)
  }
  return haystack.includes(needle)
}

const variantScore = (
  variants: AnswerVariant[] | undefined,
  company?: string,
  role?: string
): { score: number; reason?: string } => {
  if (!variants?.length) {
    return { score: 0 }
  }
  const companyNorm = normalize(company)
  const roleNorm = normalize(role)
  const hit = variants.find((variant) => {
    const companyOk = !variant.company || normalize(variant.company) === companyNorm
    const roleOk = !variant.role || normalize(variant.role) === roleNorm
    return Boolean((variant.company || variant.role) && companyOk && roleOk)
  })
  if (!hit) {
    return { score: 0 }
  }
  return {
    score: 0.05,
    reason: `Company/role variant matched (${hit.company || 'any company'} / ${hit.role || 'any role'})`,
  }
}

const buildIndex = (records: MatchableRecord[]) => {
  const index = elasticlunr<{ fieldName: string; id: number }>()
    .addField('fieldName')
    .addField('id')
  records.forEach((record) => {
    const aliasText = (record.aliases || []).join(' ')
    index.addDoc({
      id: record.id,
      fieldName: `${record.fieldName} ${aliasText}`.trim(),
    })
  })
  return index
}

export const rankAnswerMatches = (
  records: MatchableRecord[],
  query: MatchQuery
): MatchInspection => {
  const index = buildIndex(records)
  const tsHits = index.search(query.fieldName || '', {})
  const tsById = new Map<number, number>()
  tsHits.forEach((hit) => {
    tsById.set(Number(hit.ref), hit.score)
  })

  const candidates: RankedMatch[] = records.map((record) => {
    const components = emptyComponents()
    const reasons: string[] = []
    const aliases = record.aliases || []
    const matchingRules = record.matchingRules || []
    const variants = record.variants || []
    const queryName = normalize(query.fieldName)
    const recordName = normalize(record.fieldName)

    if (queryName && queryName === recordName) {
      components.exactFieldName = 10
      reasons.push('Exact question text match')
    }

    const aliasHit = aliases.find((alias) => normalize(alias) === queryName)
    if (aliasHit) {
      components.alias = 9
      reasons.push(`Alias match: "${aliasHit}"`)
    }

    const matchedRule = matchingRules.find((rule) =>
      ruleMatches(rule, query.fieldName)
    )
    if (matchedRule) {
      components.matchingRule =
        matchedRule.type === 'exact' || matchedRule.type === 'alias' ? 8 : 7
      reasons.push(
        `Matching rule ${matchedRule.type} "${matchedRule.pattern}"`
      )
    }

    const elasticlunrScore = tsById.get(record.id) || 0
    if (elasticlunrScore > 0) {
      components.elasticlunr = elasticlunrScore
      reasons.push(`elasticlunr similarity score ${elasticlunrScore.toFixed(4)}`)
    }

    if (normalize(record.fieldType) === normalize(query.fieldType)) {
      components.fieldType = 0.2
      reasons.push(`Field type match: ${record.fieldType}`)
    } else {
      reasons.push(
        `Field type differs: stored ${record.fieldType || '(none)'} vs query ${query.fieldType || '(none)'}`
      )
    }

    if (normalize(record.section) === normalize(query.section)) {
      components.section = 0.2
      reasons.push(`Section match: ${record.section || '(blank)'}`)
    } else {
      reasons.push(
        `Section differs: stored ${record.section || '(blank)'} vs query ${query.section || '(blank)'}`
      )
    }

    const variant = variantScore(variants, query.company, query.role)
    components.variant = variant.score
    if (variant.reason) {
      reasons.push(variant.reason)
    }

    const textScore = Math.max(
      components.exactFieldName,
      components.alias,
      components.matchingRule,
      components.elasticlunr
    )
    const score = Number(
      (textScore + components.fieldType + components.section + components.variant).toFixed(4)
    )

    const filterReasons: string[] = []
    if (normalize(record.fieldType) !== normalize(query.fieldType)) {
      filterReasons.push('fieldType filter')
    }
    if (normalize(record.section) !== normalize(query.section)) {
      filterReasons.push('section filter')
    }
    if (textScore <= 0) {
      filterReasons.push('no text/alias/rule/elasticlunr hit')
    }

    let matchType = 'none'
    if (components.exactFieldName) matchType = 'exact'
    else if (components.alias) matchType = 'alias'
    else if (components.matchingRule) matchType = 'rule'
    else if (components.elasticlunr) matchType = `Similar: ${elasticlunrScore}`

    return {
      id: record.id,
      fieldName: record.fieldName,
      fieldType: record.fieldType,
      section: record.section,
      answer: record.answer,
      aliases,
      matchingRules,
      variants,
      score,
      matchType,
      reasons,
      components,
      elasticlunrHit: elasticlunrScore > 0,
      elasticlunrScore,
      filteredOut: filterReasons.length > 0,
      filterReasons,
      winning: false,
      backup: false,
    }
  })

  candidates.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score
    return a.id - b.id
  })

  const fillMatches = candidates
    .filter((candidate) => !candidate.filteredOut)
    .slice(0, 10)
    .map((candidate, index) => ({
      ...candidate,
      winning: index === 0,
      backup: index > 0,
    }))

  const fillIds = new Set(fillMatches.map((match) => match.id))
  const ranked = candidates.map((candidate) => {
    const fill = fillMatches.find((match) => match.id === candidate.id)
    return fill
      ? fill
      : {
          ...candidate,
          winning: false,
          backup: false,
          filteredOut: candidate.filteredOut || !fillIds.has(candidate.id),
        }
  })

  return {
    query,
    candidates: ranked,
    winner: fillMatches[0] || null,
    backups: fillMatches.slice(1),
    fillMatches,
  }
}

export const applyVariantAnswer = (
  record: MatchableRecord,
  company?: string,
  role?: string
): unknown => {
  const variants = record.variants || []
  const companyNorm = normalize(company)
  const roleNorm = normalize(role)
  const exact = variants.find(
    (variant) =>
      variant.company &&
      variant.role &&
      normalize(variant.company) === companyNorm &&
      normalize(variant.role) === roleNorm
  )
  if (exact) return exact.answer
  const companyOnly = variants.find(
    (variant) =>
      variant.company &&
      !variant.role &&
      normalize(variant.company) === companyNorm
  )
  if (companyOnly) return companyOnly.answer
  const roleOnly = variants.find(
    (variant) =>
      variant.role && !variant.company && normalize(variant.role) === roleNorm
  )
  if (roleOnly) return roleOnly.answer
  return record.answer
}

export const reorderList = <T>(items: T[], from: number, to: number): T[] => {
  if (
    from < 0 ||
    to < 0 ||
    from >= items.length ||
    to >= items.length ||
    from === to
  ) {
    return items.slice()
  }
  const next = items.slice()
  const [moved] = next.splice(from, 1)
  next.splice(to, 0, moved)
  return next
}
