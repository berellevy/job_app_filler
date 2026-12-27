import {
  Box,
  Button,
  Chip,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material'
import React, { FC } from 'react'
import { MatchInspection, RankedMatch } from '../answers/types'

const formatAnswer = (value: unknown): string => {
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value)
  } catch {
    return String(value)
  }
}

export const MatchInspectorTable: FC<{
  inspection: MatchInspection | null
  onPick?: (match: RankedMatch) => void
  onEdit?: (match: RankedMatch) => void
  onCreate?: () => void
}> = ({ inspection, onPick, onEdit, onCreate }) => {
  if (!inspection) {
    return (
      <Typography variant="body2">
        Enter a question label to inspect internal search results.
      </Typography>
    )
  }

  return (
    <Box>
      <Typography variant="subtitle2" gutterBottom>
        Winner:{' '}
        {inspection.winner
          ? `#${inspection.winner.id} ${inspection.winner.fieldName} (score ${inspection.winner.score})`
          : 'none'}
      </Typography>
      <Typography variant="body2" gutterBottom>
        Backups:{' '}
        {inspection.backups.length
          ? inspection.backups
              .map((backup) => `#${backup.id} ${backup.fieldName} (${backup.score})`)
              .join(', ')
          : 'none'}
      </Typography>
      {onCreate && (
        <Button size="small" onClick={onCreate} sx={{ mb: 1 }}>
          Create Q&A for this question
        </Button>
      )}
      <Paper variant="outlined" sx={{ overflow: 'auto', maxHeight: 360, maxWidth: '100%' }}>
        <Table size="small" stickyHeader>
          <TableHead>
            <TableRow>
              <TableCell>Score</TableCell>
              <TableCell>Match</TableCell>
              <TableCell>Question</TableCell>
              <TableCell>elasticlunr</TableCell>
              <TableCell>Reasons</TableCell>
              <TableCell>Answer</TableCell>
              <TableCell>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {inspection.candidates.map((candidate) => (
              <TableRow
                key={candidate.id}
                selected={candidate.winning}
                sx={{ opacity: candidate.filteredOut ? 0.65 : 1 }}
              >
                <TableCell>{candidate.score}</TableCell>
                <TableCell>
                  <Chip
                    size="small"
                    label={candidate.matchType}
                    color={candidate.winning ? 'primary' : 'default'}
                  />
                  {candidate.filteredOut && (
                    <Typography variant="caption" display="block">
                      filtered: {candidate.filterReasons.join(', ')}
                    </Typography>
                  )}
                </TableCell>
                <TableCell>
                  {candidate.fieldName}
                  <Typography variant="caption" display="block">
                    {candidate.section || '(no section)'} · {candidate.fieldType}
                  </Typography>
                </TableCell>
                <TableCell>
                  {candidate.elasticlunrHit
                    ? candidate.elasticlunrScore.toFixed(4)
                    : '—'}
                </TableCell>
                <TableCell>
                  {candidate.reasons.map((reason) => (
                    <Typography key={reason} variant="caption" display="block">
                      {reason}
                    </Typography>
                  ))}
                  <Typography variant="caption" display="block">
                    exact {candidate.components.exactFieldName} · alias{' '}
                    {candidate.components.alias} · rule{' '}
                    {candidate.components.matchingRule} · type{' '}
                    {candidate.components.fieldType} · section{' '}
                    {candidate.components.section}
                  </Typography>
                </TableCell>
                <TableCell>{formatAnswer(candidate.answer)}</TableCell>
                <TableCell>
                  {onPick && (
                    <Button size="small" onClick={() => onPick(candidate)}>
                      Pick
                    </Button>
                  )}
                  {onEdit && (
                    <Button size="small" onClick={() => onEdit(candidate)}>
                      Edit
                    </Button>
                  )}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Paper>
    </Box>
  )
}
