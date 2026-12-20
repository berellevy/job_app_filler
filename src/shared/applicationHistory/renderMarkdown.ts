import type { ApplicationRunSnapshot, LoggedQuestionAnswer } from './types'

function escapeCell(value: string): string {
  return value.replace(/\|/g, '\\|').replace(/\n/g, ' ')
}

function renderAnswersTable(answers: LoggedQuestionAnswer[]): string {
  if (answers.length === 0) {
    return '_No application questions were logged for this run._'
  }
  const header = '| Section | Question | Type | Status | Answer | Source |'
  const divider = '| --- | --- | --- | --- | --- | --- |'
  const rows = answers.map((answer) => {
    return `| ${escapeCell(answer.section || '—')} | ${escapeCell(answer.questionLabel)} | ${escapeCell(answer.fieldType)} | ${answer.status} | ${escapeCell(answer.filledValue || '—')} | ${escapeCell(answer.answerSource)} |`
  })
  return [header, divider, ...rows].join('\n')
}

export function renderRunToMarkdown(run: ApplicationRunSnapshot): string {
  const lines = [
    `# ${run.jobTitle || 'Job application'}`,
    '',
    `- **Company:** ${run.companyName || 'Unknown'}`,
    `- **ATS:** ${run.atsType}`,
    `- **Job ID:** ${run.externalJobId || '—'}`,
    `- **Application URL:** ${run.applicationUrl}`,
    `- **Page title:** ${run.pageTitle || '—'}`,
    `- **Triggered at:** ${run.triggeredAt}`,
    `- **Completed at:** ${run.completedAt || '—'}`,
    `- **Trigger:** ${run.triggerSource}`,
    `- **Run ID:** \`${run.runId}\``,
    `- **Posting key:** \`${run.postingKey}\``,
    '',
    '## Fill summary',
    '',
    `- Total fields: ${run.totalFields}`,
    `- Filled: ${run.filledCount}`,
    `- Unmatched: ${run.unmatchedCount}`,
    `- Skipped: ${run.skippedCount}`,
    `- Errors: ${run.errorCount}`,
    '',
    '## Job description',
    '',
    run.jobDescriptionMarkdown || '_No job description was captured._',
    '',
    '## Application questions & answers',
    '',
    renderAnswersTable(run.answers),
    '',
  ]
  return lines.join('\n')
}
