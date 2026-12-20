import React, { FC, useEffect, useMemo, useState } from 'react'
import {
  Box,
  Button,
  Chip,
  FormControl,
  InputLabel,
  List,
  ListItemButton,
  ListItemText,
  MenuItem,
  Select,
  Stack,
  TextField,
  ToggleButton,
  ToggleButtonGroup,
  Typography,
} from '@mui/material'
import {
  ATS_TYPES,
  type ApplicationRunSnapshot,
  type AtsType,
  type HistoryViewMode,
  type JobPostingRecord,
} from '@src/shared/applicationHistory/types'
import { createChromeLocalStorage } from '@src/shared/applicationHistory/storage'
import {
  deletePosting,
  deleteRun,
  loadFullHistory,
} from '@src/shared/applicationHistory/repository'
import { filterPostings, filterRuns } from '@src/shared/applicationHistory/search'
import {
  downloadTextFile,
  exportAllHistoryJson,
} from '@src/shared/applicationHistory/exportHistory'
import { RunDetail } from './RunDetail'
import {
  formatHistoryTimestamp,
  pluralizeRuns,
} from '@src/shared/applicationHistory/formatTime'

export const ApplicationHistoryApp: FC<{
  compact?: boolean
  onCopied?: (message: string) => void
}> = ({ compact = false, onCopied }) => {
  const storage = useMemo(() => createChromeLocalStorage(), [])
  const [runs, setRuns] = useState<ApplicationRunSnapshot[]>([])
  const [postings, setPostings] = useState<JobPostingRecord[]>([])
  const [query, setQuery] = useState('')
  const [atsType, setAtsType] = useState<AtsType | 'all'>('all')
  const [viewMode, setViewMode] = useState<HistoryViewMode>('runs')
  const [selectedRunId, setSelectedRunId] = useState<string | null>(null)
  const [selectedPostingKey, setSelectedPostingKey] = useState<string | null>(
    null
  )

  const reload = async () => {
    const store = await loadFullHistory(storage)
    setRuns(
      Object.values(store.runs).sort((a, b) =>
        b.triggeredAt.localeCompare(a.triggeredAt)
      )
    )
    setPostings(
      Object.values(store.postings).sort((a, b) =>
        b.lastFilledAt.localeCompare(a.lastFilledAt)
      )
    )
  }

  useEffect(() => {
    void reload()
  }, [])

  const search = { text: query, atsType }
  const visibleRuns = filterRuns(runs, search, postings)
  const visiblePostings = filterPostings(postings, runs, search)
  const selectedRun = runs.find((run) => run.runId === selectedRunId) ?? null
  const selectedPosting = selectedRun
    ? postings.find((posting) => posting.postingKey === selectedRun.postingKey) ??
      null
    : null
  const postingRuns = selectedPostingKey
    ? visibleRuns.filter((run) => run.postingKey === selectedPostingKey)
    : []

  if (selectedRun) {
    return (
      <RunDetail
        run={selectedRun}
        posting={selectedPosting}
        onBack={() => setSelectedRunId(null)}
        onCopied={(message) => onCopied?.(message)}
        onDelete={async () => {
          await deleteRun(storage, selectedRun.runId)
          setSelectedRunId(null)
          await reload()
        }}
      />
    )
  }

  return (
    <Stack spacing={1.5}>
      <Stack
        direction={compact ? 'column' : 'row'}
        spacing={1}
        alignItems={compact ? 'stretch' : 'center'}
      >
        <TextField
          size="small"
          fullWidth
          label="Search history"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <FormControl size="small" sx={{ minWidth: 140 }}>
          <InputLabel id="ats-filter-label">ATS</InputLabel>
          <Select
            labelId="ats-filter-label"
            label="ATS"
            value={atsType}
            onChange={(event) =>
              setAtsType(event.target.value as AtsType | 'all')
            }
          >
            <MenuItem value="all">All ATS</MenuItem>
            {ATS_TYPES.map((type) => (
              <MenuItem key={type} value={type}>
                {type}
              </MenuItem>
            ))}
          </Select>
        </FormControl>
      </Stack>
      <ToggleButtonGroup
        exclusive
        size="small"
        value={viewMode}
        onChange={(_event, value: HistoryViewMode | null) => {
          if (value) {
            setViewMode(value)
            setSelectedPostingKey(null)
          }
        }}
      >
        <ToggleButton value="runs">All Fill Runs</ToggleButton>
        <ToggleButton value="postings">Grouped by Job</ToggleButton>
      </ToggleButtonGroup>
      <Stack direction="row" spacing={1}>
        <Button
          size="small"
          variant="outlined"
          onClick={async () => {
            const store = await loadFullHistory(storage)
            downloadTextFile(
              'jaf-application-history.json',
              exportAllHistoryJson(store),
              'application/json'
            )
          }}
        >
          Export All History (.json)
        </Button>
        {!compact && (
          <Typography variant="body2" sx={{ alignSelf: 'center' }}>
            {pluralizeRuns(visibleRuns.length)} · {visiblePostings.length}{' '}
            {visiblePostings.length === 1 ? 'posting' : 'postings'}
          </Typography>
        )}
      </Stack>

      {viewMode === 'runs' && (
        <List dense sx={{ maxHeight: compact ? 280 : 520, overflow: 'auto' }}>
          {visibleRuns.map((run) => (
            <ListItemButton
              key={run.runId}
              onClick={() => setSelectedRunId(run.runId)}
            >
              <ListItemText
                primary={`${run.companyName || 'Unknown'} — ${run.jobTitle || 'Untitled'}`}
                secondary={`${run.atsType} · ${run.filledCount}/${run.totalFields} filled · ${formatHistoryTimestamp(run.triggeredAt)}`}
                secondaryTypographyProps={{ title: run.triggeredAt }}
              />
            </ListItemButton>
          ))}
          {visibleRuns.length === 0 && (
            <Typography variant="body2">No fill runs match this search.</Typography>
          )}
        </List>
      )}

      {viewMode === 'postings' && !selectedPostingKey && (
        <List dense sx={{ maxHeight: compact ? 280 : 520, overflow: 'auto' }}>
          {visiblePostings.map((posting) => (
            <ListItemButton
              key={posting.postingKey}
              onClick={() => setSelectedPostingKey(posting.postingKey)}
            >
              <ListItemText
                primary={`${posting.companyName || posting.companySlug} — ${posting.jobTitle || 'Untitled'}`}
                secondary={`${posting.atsType} · ${posting.externalJobId} · ${pluralizeRuns(posting.runIds.length)}`}
              />
              <Chip size="small" label={`${posting.runIds.length}`} />
            </ListItemButton>
          ))}
          {visiblePostings.length === 0 && (
            <Typography variant="body2">No job postings match this search.</Typography>
          )}
        </List>
      )}

      {viewMode === 'postings' && selectedPostingKey && (
        <Box>
          <Button size="small" onClick={() => setSelectedPostingKey(null)}>
            Back to postings
          </Button>
          <Button
            size="small"
            color="error"
            onClick={async () => {
              await deletePosting(storage, selectedPostingKey)
              setSelectedPostingKey(null)
              await reload()
            }}
          >
            Delete posting
          </Button>
          <List dense>
            {postingRuns.map((run) => (
              <ListItemButton
                key={run.runId}
                onClick={() => setSelectedRunId(run.runId)}
              >
                <ListItemText
                  primary={formatHistoryTimestamp(run.triggeredAt)}
                  secondary={`${run.filledCount}/${run.totalFields} filled · ${run.triggerSource}`}
                  primaryTypographyProps={{ title: run.triggeredAt }}
                />
              </ListItemButton>
            ))}
          </List>
        </Box>
      )}
    </Stack>
  )
}
