import type {
  ApplicationRunSnapshot,
  HistorySearchQuery,
  JobPostingRecord,
} from './types'

function includesInsensitive(haystack: string, needle: string): boolean {
  return haystack.toLowerCase().includes(needle)
}

function runSearchBlob(run: ApplicationRunSnapshot): string {
  const answers = run.answers
    .map(
      (answer) =>
        `${answer.questionLabel} ${answer.filledValue} ${answer.section} ${answer.fieldType}`
    )
    .join(' ')
  return [
    run.companyName,
    run.jobTitle,
    run.atsType,
    run.externalJobId,
    run.applicationUrl,
    run.pageTitle,
    run.jobDescriptionMarkdown,
    run.pageSnapshotMarkdown,
    run.postingKey,
    answers,
  ]
    .join(' ')
    .toLowerCase()
}

function postingSearchBlob(
  posting: JobPostingRecord,
  runs: ApplicationRunSnapshot[]
): string {
  return [
    posting.companyName,
    posting.companySlug,
    posting.jobTitle,
    posting.atsType,
    posting.externalJobId,
    posting.canonicalUrl,
    posting.location,
    posting.latestJobDescriptionMarkdown,
    posting.postingKey,
    ...runs.map(runSearchBlob),
  ]
    .join(' ')
    .toLowerCase()
}

export function filterRuns(
  runs: ApplicationRunSnapshot[],
  query: HistorySearchQuery,
  postings: JobPostingRecord[] = []
): ApplicationRunSnapshot[] {
  const text = query.text.trim().toLowerCase()
  return runs.filter((run) => {
    if (query.atsType !== 'all' && run.atsType !== query.atsType) {
      return false
    }
    if (!text) {
      return true
    }
    const posting = postings.find((item) => item.postingKey === run.postingKey)
    const blob = `${runSearchBlob(run)} ${posting?.latestJobDescriptionMarkdown ?? ''}`
    return includesInsensitive(blob, text)
  })
}

export function filterPostings(
  postings: JobPostingRecord[],
  runs: ApplicationRunSnapshot[],
  query: HistorySearchQuery
): JobPostingRecord[] {
  const text = query.text.trim().toLowerCase()
  return postings.filter((posting) => {
    if (query.atsType !== 'all' && posting.atsType !== query.atsType) {
      return false
    }
    if (!text) {
      return true
    }
    const postingRuns = runs.filter((run) => run.postingKey === posting.postingKey)
    return includesInsensitive(postingSearchBlob(posting, postingRuns), text)
  })
}
