import { Button, MenuItem, Stack, TextField } from '@mui/material'
import React, { FC, useMemo, useState } from 'react'
import { SavedAnswer } from '@src/contentScript/utils/storage/DataStoreTypes'
import { MatchInspectorTable } from '@src/shared/components/MatchInspectorTable'
import { rankAnswerMatches } from '@src/shared/matching/ranking'
import { RankedMatch } from '@src/shared/answers/types'

export const MatchInspectorPanel: FC<{
  answers: SavedAnswer[]
  onEdit: (id: number) => void
  onCreate: (query: { fieldName: string; fieldType: string; section: string }) => void
  onPick: (match: RankedMatch, queryFieldName: string) => void
}> = ({ answers, onEdit, onCreate, onPick }) => {
  const [fieldName, setFieldName] = useState('')
  const [fieldType, setFieldType] = useState('TextInput')
  const [section, setSection] = useState('')
  const [company, setCompany] = useState('')
  const [role, setRole] = useState('')

  const inspection = useMemo(() => {
    if (!fieldName.trim()) return null
    return rankAnswerMatches(answers, {
      fieldName,
      fieldType,
      section,
      company,
      role,
    })
  }, [answers, fieldName, fieldType, section, company, role])

  return (
    <Stack spacing={2}>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
        <TextField
          label="Question label"
          value={fieldName}
          onChange={(e) => setFieldName(e.target.value)}
          fullWidth
        />
        <TextField
          select
          label="Field type"
          value={fieldType}
          onChange={(e) => setFieldType(e.target.value)}
          sx={{ minWidth: 180 }}
        >
          {['TextInput', 'SimpleDropdown', 'MonthDayYear', 'MonthYear', 'Year'].map(
            (type) => (
              <MenuItem key={type} value={type}>
                {type}
              </MenuItem>
            )
          )}
        </TextField>
        <TextField
          label="Section"
          value={section}
          onChange={(e) => setSection(e.target.value)}
        />
      </Stack>
      <Stack direction={{ xs: 'column', md: 'row' }} spacing={1}>
        <TextField
          label="Company (variant context)"
          value={company}
          onChange={(e) => setCompany(e.target.value)}
        />
        <TextField
          label="Role (variant context)"
          value={role}
          onChange={(e) => setRole(e.target.value)}
        />
        <TextField
          select
          label="Pick saved question"
          value=""
          onChange={(e) => {
            const selected = answers.find((answer) => String(answer.id) === e.target.value)
            if (!selected) return
            setFieldName(selected.fieldName)
            setFieldType(selected.fieldType)
            setSection(selected.section)
          }}
          sx={{ minWidth: 220 }}
        >
          {answers.map((answer) => (
            <MenuItem key={answer.id} value={String(answer.id)}>
              {answer.fieldName}
            </MenuItem>
          ))}
        </TextField>
      </Stack>
      <Button
        variant="outlined"
        onClick={() => onCreate({ fieldName, fieldType, section })}
        disabled={!fieldName.trim()}
      >
        Create answer for this query
      </Button>
      <MatchInspectorTable
        inspection={inspection}
        onEdit={(match) => onEdit(match.id)}
        onPick={(match) => onPick(match, fieldName)}
        onCreate={() => onCreate({ fieldName, fieldType, section })}
      />
    </Stack>
  )
}
