import React, { FC } from 'react'
import {
  Box,
  Button,
  Chip,
  Link,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import type { ApplicationRunSnapshot } from '@src/shared/applicationHistory/types'
import {
  downloadTextFile,
  exportRunJson,
  exportRunMarkdown,
  safeFilename,
} from '@src/shared/applicationHistory/exportHistory'
import { MarkdownBlock } from './MarkdownBlock'
import { formatHistoryTimestamp } from '@src/shared/applicationHistory/formatTime'
import { isSafeHttpUrl } from '@src/shared/applicationHistory/safeUrl'
import type { JobPostingRecord } from '@src/shared/applicationHistory/types'

export const RunDetail: FC<{
  run: ApplicationRunSnapshot
  posting?: JobPostingRecord | null
  onBack: () => void
  onDelete: () => void
  onCopied: (message: string) => void
}> = ({ run, posting, onBack, onDelete, onCopied }) => {
  const markdown = exportRunMarkdown(run, posting)
  const applicationHref = isSafeHttpUrl(run.applicationUrl)
    ? run.applicationUrl
    : undefined
  return (
    <Stack spacing={1.5}>
      <Button onClick={onBack} size="small" sx={{ alignSelf: 'flex-start' }}>
        Back to history
      </Button>
      <Typography variant="h6">{run.jobTitle || 'Untitled role'}</Typography>
      <Typography variant="body2">
        {run.companyName} · {run.atsType} · {run.externalJobId || 'no job id'}
      </Typography>
      {applicationHref ? (
        <Link href={applicationHref} target="_blank" rel="noreferrer">
          Open application
        </Link>
      ) : (
        <Typography variant="body2">{run.applicationUrl}</Typography>
      )}
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
        <Chip size="small" label={`${run.filledCount} filled`} />
        <Chip size="small" label={`${run.unmatchedCount} unmatched`} />
        <Chip size="small" label={`${run.skippedCount} skipped`} />
        <Chip size="small" label={`${run.errorCount} errors`} />
      </Stack>
      <Typography variant="caption" title={run.triggeredAt}>
        Triggered {formatHistoryTimestamp(run.triggeredAt)} via {run.triggerSource}
      </Typography>
      <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
        <Button
          size="small"
          variant="outlined"
          onClick={async () => {
            await navigator.clipboard.writeText(markdown)
            onCopied('Markdown copied.')
          }}
        >
          Copy Markdown
        </Button>
        <Button
          size="small"
          variant="outlined"
          onClick={() =>
            downloadTextFile(
              `${safeFilename(run.companyName)}-${safeFilename(run.jobTitle)}.md`,
              markdown,
              'text/markdown'
            )
          }
        >
          Export Run (.md)
        </Button>
        <Button
          size="small"
          variant="outlined"
          onClick={() =>
            downloadTextFile(
              `${safeFilename(run.companyName)}-${safeFilename(run.jobTitle)}.json`,
              exportRunJson(run, posting),
              'application/json'
            )
          }
        >
          Export Run (.json)
        </Button>
        <Button size="small" color="error" onClick={onDelete}>
          Delete run
        </Button>
      </Stack>
      <Typography variant="subtitle1">Questions & answers</Typography>
      <Box sx={{ overflow: 'auto', maxHeight: 280 }}>
        <Table size="small">
          <TableHead>
            <TableRow>
              <TableCell>Question</TableCell>
              <TableCell>Status</TableCell>
              <TableCell>Answer</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {run.answers.map((answer) => (
              <TableRow key={`${answer.fieldKey}-${answer.timestamp}`}>
                <TableCell>
                  <Typography variant="body2">{answer.questionLabel}</Typography>
                  <Typography variant="caption">
                    {answer.section || 'General'} · {answer.fieldType}
                  </Typography>
                </TableCell>
                <TableCell>{answer.status}</TableCell>
                <TableCell>{answer.filledValue || '—'}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Box>
      <Typography variant="subtitle1">Markdown snapshot</Typography>
      <MarkdownBlock markdown={markdown} />
    </Stack>
  )
}
